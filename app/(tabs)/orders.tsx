import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, TextInput, Alert, RefreshControl,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { Star, ChevronDown, ChevronUp, FileText, MessageCircle } from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/theme/ThemeContext';
import { supabase } from '../../src/lib/supabase';
import { logger } from '../../src/lib/logger';
import { callAction } from '../../src/lib/rpc';
import { Radius } from '../../src/lib/theme';
import { BackHeader } from '../../src/components/BackHeader';
import { Order, Negotiation, ORDER_STATUS_CONFIG } from '../../src/lib/database.types';
import { actorFor, availableActions, canNegotiate, canReview, sellerNet, offerImpact, OrderAction } from '../../src/lib/orders';

import { tr, locale } from '../../src/i18n/tr';
type Tab = 'purchases' | 'sales';

interface OrderRow extends Order {
  counterpart?: { id: string; display_name: string } | null;
}

const euros = (cents: number) => (cents / 100).toLocaleString(locale(), { style: 'currency', currency: 'EUR' });
const orderTitle = (o: Order) => o.items?.[0]?.title ?? tr('Commande');

export default function OrdersScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [tab, setTab] = useState<Tab>('purchases');
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const column = tab === 'purchases' ? 'merchant_id' : 'influencer_id';
      const { data, error } = await supabase.from('orders').select('*').eq(column, user.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      const rows = (data ?? []) as OrderRow[];
      const otherIds = [...new Set(rows.map((o) => (tab === 'purchases' ? o.influencer_id : o.merchant_id)))];
      if (otherIds.length) {
        const { data: people } = await supabase.from('profiles').select('id, display_name').in('id', otherIds);
        const byId = new Map((people ?? []).map((p) => [p.id, p]));
        rows.forEach((o) => { o.counterpart = byId.get(tab === 'purchases' ? o.influencer_id : o.merchant_id) ?? null; });
      }
      setOrders(rows);
    } catch (err) {
      logger.captureError('orders_load', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, tab]);

  useEffect(() => { setLoading(true); load(); }, [load]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Mes commandes')} />

      <View style={styles.tabs}>
        {([['purchases', tr('Achats')], ['sales', tr('Ventes')]] as const).map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.tabBtn, { backgroundColor: theme.surface, borderColor: theme.border },
              tab === key && { backgroundColor: theme.accent, borderColor: theme.accent }]}
            onPress={() => { setTab(key); setOpenId(null); }}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === key }}
          >
            <Text style={[styles.tabText, { color: theme.textSecondary }, tab === key && { color: theme.buttonText }]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} /> : (
        <FlatList
          data={orders}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 100 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
          renderItem={({ item }) => (
            <OrderCard
              order={item}
              userId={user!.id}
              open={openId === item.id}
              onToggle={() => setOpenId(openId === item.id ? null : item.id)}
              onChanged={load}
            />
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
                {tab === 'purchases' ? tr('Aucun achat') : tr('Aucune vente')}
              </Text>
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                {tab === 'purchases'
                  ? tr('Ajoutez un service au panier depuis Explore pour passer votre première commande.')
                  : tr('Les commandes de vos annonces apparaîtront ici.')}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

// ─── Order card ───────────────────────────────────────────────────────────────

function OrderCard({ order, userId, open, onToggle, onChanged }: {
  order: OrderRow; userId: string; open: boolean; onToggle: () => void; onChanged: () => void;
}) {
  const { theme } = useTheme();
  const actor = actorFor(order, userId)!;
  const status = ORDER_STATUS_CONFIG[order.status];
  const [busy, setBusy] = useState(false);

  const run = (action: OrderAction) => {
    const go = async () => {
      setBusy(true);
      const result = await callAction('update_order_status', { p_order_id: order.id, p_status: action.to });
      setBusy(false);
      if (!result.ok) { Alert.alert(tr('Action impossible'), result.message); return; }
      onChanged();
    };
    if (!action.confirm) { go(); return; }
    Alert.alert(tr(action.label), tr(action.confirm), [
      { text: tr('Retour'), style: 'cancel' },
      { text: tr(action.label), style: action.tone === 'danger' ? 'destructive' : 'default', onPress: go },
    ]);
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <TouchableOpacity onPress={onToggle} activeOpacity={0.8} style={styles.cardHead} accessibilityRole="button">
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]} numberOfLines={1}>{orderTitle(order)}</Text>
          <Text style={[styles.cardMeta, { color: theme.textSecondary }]} numberOfLines={1}>
            {actor === 'buyer' ? tr('Vendeur') : tr('Acheteur')} : {order.counterpart?.display_name ?? '—'} · {new Date(order.created_at).toLocaleDateString(locale())}
          </Text>
        </View>
        <View style={styles.cardRight}>
          <Text style={[styles.price, { color: theme.textPrimary }]}>{euros(order.total_price)}</Text>
          <View style={[styles.chip, { backgroundColor: status.bg }]}>
            <Text style={[styles.chipText, { color: status.color }]}>{status.label}</Text>
          </View>
        </View>
        {open ? <ChevronUp size={18} color={theme.textMuted} /> : <ChevronDown size={18} color={theme.textMuted} />}
      </TouchableOpacity>

      {open && (
        <View style={[styles.details, { borderTopColor: theme.border }]}>
          <StatusHint order={order} actor={actor} />

          {actor === 'buyer' && order.buyer_fee_amount > 0 && (
            <View style={styles.moneyRow}>
              <Text style={[styles.moneyLabel, { color: theme.textSecondary }]}>
                {tr('Frais de service (')}{(order.buyer_fee_rate * 100).toLocaleString(locale())} %)
              </Text>
              <Text style={[styles.moneyValue, { color: theme.textSecondary }]}>+{euros(order.buyer_fee_amount)}</Text>
            </View>
          )}
          {actor === 'buyer' && order.buyer_fee_amount > 0 && (
            <View style={styles.moneyRow}>
              <Text style={[styles.moneyLabel, { color: theme.textPrimary }]}>{tr('Vous avez payé')}</Text>
              <Text style={[styles.moneyValue, { color: theme.textPrimary }]}>{euros(order.total_price + order.buyer_fee_amount)}</Text>
            </View>
          )}
          {actor === 'seller' && (
            <View style={styles.moneyRow}>
              <Text style={[styles.moneyLabel, { color: theme.textSecondary }]}>
                {tr('Frais de service (')}{(order.commission_rate * 100).toLocaleString(locale())} %)
              </Text>
              <Text style={[styles.moneyValue, { color: theme.textSecondary }]}>−{euros(order.commission_amount)}</Text>
            </View>
          )}
          {actor === 'seller' && (
            <View style={styles.moneyRow}>
              <Text style={[styles.moneyLabel, { color: theme.textPrimary }]}>{tr('Vous recevrez')}</Text>
              <Text style={[styles.moneyValue, { color: theme.success }]}>{euros(sellerNet(order.total_price, order.commission_amount))}</Text>
            </View>
          )}
          {!!order.message && (
            <Text style={[styles.note, { color: theme.textSecondary, backgroundColor: theme.surfaceSecondary }]}>« {order.message} »</Text>
          )}

          <View style={styles.actions}>
            {availableActions(actor, order.status).map((a) => (
              <TouchableOpacity
                key={a.to}
                disabled={busy}
                onPress={() => run(a)}
                style={[styles.actionBtn,
                  a.tone === 'primary' && { backgroundColor: theme.accent, borderColor: theme.accent },
                  a.tone === 'secondary' && { borderColor: theme.border },
                  a.tone === 'danger' && { borderColor: theme.danger },
                  busy && { opacity: 0.5 }]}
              >
                <Text style={[styles.actionText,
                  { color: a.tone === 'primary' ? theme.buttonText : a.tone === 'danger' ? theme.danger : theme.textPrimary }]}>
                  {tr(a.label)}
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              onPress={() => router.push('/messages')}
              style={[styles.actionBtn, { borderColor: theme.border, flexDirection: 'row', gap: 6 }]}
            >
              <MessageCircle size={15} color={theme.textPrimary} />
              <Text style={[styles.actionText, { color: theme.textPrimary }]}>{tr('Message')}</Text>
            </TouchableOpacity>
            {order.status === 'completed' && (
              <TouchableOpacity
                onPress={() => router.push('/invoices')}
                style={[styles.actionBtn, { borderColor: theme.border, flexDirection: 'row', gap: 6 }]}
              >
                <FileText size={15} color={theme.textPrimary} />
                <Text style={[styles.actionText, { color: theme.textPrimary }]}>{tr('Facture')}</Text>
              </TouchableOpacity>
            )}
          </View>

          {canNegotiate(order.status) && <NegotiationPanel order={order} userId={userId} onChanged={onChanged} />}
          {canReview(order.status) && <ReviewForm order={order} userId={userId} />}
        </View>
      )}
    </View>
  );
}

function StatusHint({ order, actor }: { order: Order; actor: 'buyer' | 'seller' }) {
  const { theme } = useTheme();
  const hints: Partial<Record<Order['status'], Record<'buyer' | 'seller', string>>> = {
    pending: {
      buyer: tr('Payé et conservé en séquestre. Le vendeur doit accepter ; vous pouvez encore annuler et être remboursé.'),
      seller: tr('Acceptez ou refusez la commande. Vous pouvez aussi proposer un autre prix.'),
    },
    accepted: { buyer: tr('Le vendeur prépare votre commande.'), seller: tr('Réalisez la prestation puis marquez-la comme livrée.') },
    in_progress: { buyer: tr('Prestation en cours.'), seller: tr('Marquez la commande comme livrée une fois terminée.') },
    delivered: {
      buyer: tr('Vérifiez la livraison : la valider libère le paiement au vendeur.'),
      seller: tr('En attente de validation par l\'acheteur.'),
    },
    completed: { buyer: tr('Commande terminée.'), seller: tr('Paiement libéré sur votre portefeuille.') },
    cancelled: { buyer: tr('Commande annulée, vous avez été remboursé du prix et de la moitié des frais de service.'), seller: tr('Commande annulée.') },
  };
  const text = hints[order.status]?.[actor];
  return text ? <Text style={[styles.hint, { color: theme.textSecondary }]}>{text}</Text> : null;
}

// ─── Negotiation ──────────────────────────────────────────────────────────────

function NegotiationPanel({ order, userId, onChanged }: { order: Order; userId: string; onChanged: () => void }) {
  const { theme } = useTheme();
  const [items, setItems] = useState<Negotiation[]>([]);
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from('negotiations').select('*').eq('order_id', order.id).order('created_at', { ascending: true });
    setItems((data ?? []) as Negotiation[]);
  }, [order.id]);
  useEffect(() => { load(); }, [load]);

  const last = items[items.length - 1];
  const pendingOffer = last && (last.type === 'offer' || last.type === 'counter_offer') ? last : null;

  const propose = async () => {
    const cents = Math.round(parseFloat(price.replace(',', '.')) * 100);
    if (!Number.isFinite(cents) || cents < 100) { Alert.alert(tr('Prix invalide'), tr('Saisissez un prix d’au moins 1 €.')); return; }
    setBusy(true);
    const result = await callAction('propose_order_price', { p_order_id: order.id, p_price: cents, p_message: '' });
    setBusy(false);
    if (!result.ok) { Alert.alert(tr('Proposition refusée'), result.message); return; }
    setPrice('');
    load();
  };

  const respond = async (accept: boolean) => {
    if (!pendingOffer) return;
    setBusy(true);
    const result = await callAction('respond_order_offer', { p_negotiation_id: pendingOffer.id, p_accept: accept });
    setBusy(false);
    if (!result.ok) { Alert.alert(tr('Action impossible'), result.message); return; }
    load();
    onChanged();
  };

  // Accepting moves money at once: say how much before doing it
  const confirmAccept = () => {
    if (!pendingOffer) return;
    const price = pendingOffer.proposed_price ?? 0;
    const impact = offerImpact(order, price);
    let message: string;
    if (order.merchant_id !== userId) {
      message = tr('Vous recevrez {0} au lieu de {1}, commission déduite.', {
        0: euros(impact.sellerNet), 1: euros(sellerNet(order.total_price, order.commission_amount)),
      });
    } else if (impact.buyerDebit > 0) {
      message = tr('{0} seront débités de votre portefeuille (frais de service compris).', { 0: euros(impact.buyerDebit) });
    } else if (impact.buyerDebit < 0) {
      message = tr('{0} vous seront remboursés sur votre portefeuille (frais de service compris).', { 0: euros(-impact.buyerDebit) });
    } else {
      message = tr('Le montant payé ne change pas.');
    }
    Alert.alert(tr('Accepter le prix de {0} ?', { 0: euros(price) }), message, [
      { text: tr('Annuler'), style: 'cancel' },
      { text: tr('Accepter'), onPress: () => respond(true) },
    ]);
  };

  const LABEL: Record<Negotiation['type'], string> = {
    offer: tr('Proposition'), counter_offer: tr('Contre-proposition'), accept: tr('Acceptée'), decline: tr('Refusée'), message: tr('Message'),
  };

  return (
    <View style={[styles.subPanel, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
      <Text style={[styles.subTitle, { color: theme.textPrimary }]}>{tr('Négocier le prix')}</Text>
      {items.map((n) => (
        <Text key={n.id} style={[styles.negLine, { color: theme.textSecondary }]}>
          {n.sender_id === userId ? tr('Vous') : tr('L\'autre partie')} · {LABEL[n.type]}
          {n.proposed_price != null ? ` · ${euros(n.proposed_price)}` : ''}
        </Text>
      ))}
      {pendingOffer && pendingOffer.sender_id !== userId && (
        <View style={styles.actions}>
          <TouchableOpacity disabled={busy} onPress={confirmAccept} style={[styles.actionBtn, { backgroundColor: theme.accent, borderColor: theme.accent }]}>
            <Text style={[styles.actionText, { color: theme.buttonText }]}>{tr('Accepter ')}{euros(pendingOffer.proposed_price ?? 0)}</Text>
          </TouchableOpacity>
          <TouchableOpacity disabled={busy} onPress={() => respond(false)} style={[styles.actionBtn, { borderColor: theme.danger }]}>
            <Text style={[styles.actionText, { color: theme.danger }]}>{tr('Refuser')}</Text>
          </TouchableOpacity>
        </View>
      )}
      <View style={styles.inputRow}>
        <TextInput
          value={price}
          onChangeText={setPrice}
          placeholder={tr('Nouveau prix (actuel : {0})', { 0: euros(order.total_price) })}
          placeholderTextColor={theme.textMuted}
          keyboardType="decimal-pad"
          style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
        />
        <TouchableOpacity disabled={busy || !price} onPress={propose} style={[styles.actionBtn, { borderColor: theme.accent }, (busy || !price) && { opacity: 0.5 }]}>
          <Text style={[styles.actionText, { color: theme.accent }]}>{tr('Proposer')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─── Review ───────────────────────────────────────────────────────────────────

function ReviewForm({ order, userId }: { order: Order; userId: string }) {
  const { theme } = useTheme();
  const [done, setDone] = useState<boolean | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from('reviews').select('id').eq('order_id', order.id).eq('reviewer_id', userId).limit(1)
      .then(({ data }) => setDone((data ?? []).length > 0));
  }, [order.id, userId]);

  if (done === null) return null;
  if (done) return <Text style={[styles.hint, { color: theme.success }]}>{tr('Merci, votre avis a été publié.')}</Text>;

  const submit = async () => {
    setBusy(true);
    const result = await callAction('submit_review', { p_order_id: order.id, p_rating: rating, p_comment: comment.trim() });
    setBusy(false);
    if (!result.ok) { Alert.alert(tr('Avis non publié'), result.message); return; }
    setDone(true);
  };

  return (
    <View style={[styles.subPanel, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
      <Text style={[styles.subTitle, { color: theme.textPrimary }]}>{tr('Laisser un avis')}</Text>
      <View style={styles.stars} accessibilityRole="adjustable" accessibilityLabel={tr('Note : {0} sur 5', { 0: rating })}>
        {[1, 2, 3, 4, 5].map((n) => (
          <TouchableOpacity key={n} onPress={() => setRating(n)} accessibilityLabel={tr('{0} étoile{1}', { 0: n, 1: n > 1 ? 's' : '' })}>
            <Star size={26} color={theme.gold} fill={n <= rating ? theme.gold : 'transparent'} />
          </TouchableOpacity>
        ))}
      </View>
      <TextInput
        value={comment}
        onChangeText={setComment}
        placeholder={tr('Votre retour sur la collaboration (facultatif)')}
        placeholderTextColor={theme.textMuted}
        multiline
        maxLength={1000}
        style={[styles.input, styles.textarea, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
      />
      <TouchableOpacity
        disabled={busy || rating === 0}
        onPress={submit}
        style={[styles.actionBtn, { backgroundColor: theme.accent, borderColor: theme.accent, alignSelf: 'flex-start' }, (busy || rating === 0) && { opacity: 0.5 }]}
      >
        <Text style={[styles.actionText, { color: theme.buttonText }]}>{tr('Publier l\'avis')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: Radius.full, borderWidth: 1, alignItems: 'center' },
  tabText: { fontSize: 14, fontWeight: '600' },
  card: { borderWidth: 1, borderRadius: Radius.md, overflow: 'hidden' },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  cardMeta: { fontSize: 12, marginTop: 2 },
  cardRight: { alignItems: 'flex-end', gap: 4 },
  price: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  chip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: Radius.full },
  chipText: { fontSize: 11, fontWeight: '700' },
  details: { borderTopWidth: 1, padding: 14, gap: 10 },
  hint: { fontSize: 13, lineHeight: 19 },
  moneyRow: { flexDirection: 'row', justifyContent: 'space-between' },
  moneyLabel: { fontSize: 13 },
  moneyValue: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  note: { fontSize: 13, padding: 10, borderRadius: Radius.sm, fontStyle: 'italic' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionBtn: { borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: 14, paddingVertical: 9, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 13, fontWeight: '700' },
  subPanel: { borderWidth: 1, borderRadius: Radius.sm, padding: 12, gap: 8 },
  subTitle: { fontSize: 14, fontWeight: '700' },
  negLine: { fontSize: 12 },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { flex: 1, borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 },
  textarea: { minHeight: 70, textAlignVertical: 'top', flex: 0 },
  stars: { flexDirection: 'row', gap: 6 },
  empty: { alignItems: 'center', padding: 40, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptyText: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
});
