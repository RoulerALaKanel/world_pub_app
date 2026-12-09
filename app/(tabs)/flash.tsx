import { useState, useEffect } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Modal, TextInput, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { FlashOffer, FLASH_OFFER_TYPES, FlashOfferType, NICHES_INFLUENCER } from '../../src/lib/database.types';
import { Radius } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';
import { callAction } from '../../src/lib/rpc';
import { router } from 'expo-router';

import { useBlockedIds } from '../../src/lib/safety';
import { tr } from '../../src/i18n/tr';
import { shortEuros, decimalAmount } from '../../src/lib/money';
import { buyerTotal, computeBuyerFee } from '../../src/lib/commission';
function timeLeft(validUntil: string) {
  const diff = new Date(validUntil).getTime() - Date.now();
  if (diff <= 0) return tr('Expiré');
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  if (h >= 24) return `${Math.floor(h / 24)}j ${h % 24}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

const EMPTY = { type: 'service' as FlashOfferType, title: '', description: '', original_price: '', flash_price: '', delivery_days: '3', niche: '', valid_hours: '24' };

export default function FlashScreen() {
  const blockedIds = useBlockedIds();
  const { user } = useAuth();
  const { theme } = useTheme();
  const [offers, setOffers] = useState<FlashOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<'all' | 'mine'>('all');

  useEffect(() => {
    if (!user) return; load();
    const timer = setInterval(() => setOffers(prev => [...prev]), 60000);
    return () => clearInterval(timer);
  }, [user]);

  const load = async () => {
    const { data } = await supabase.from('flash_offers').select('*').eq('status', 'active').order('created_at', { ascending: false });
    setOffers(data || []);
    setLoading(false);
  };

  const save = async () => {
    if (!form.title.trim()) return Alert.alert(tr('Titre requis'));
    const orig = parseFloat(form.original_price) * 100;
    const flash = parseFloat(form.flash_price) * 100;
    if (isNaN(orig) || isNaN(flash) || flash >= orig) return Alert.alert(tr('Prix flash doit être inférieur au prix original'));
    setSaving(true);
    const validUntil = new Date(Date.now() + parseInt(form.valid_hours) * 3600000).toISOString();
    await supabase.from('flash_offers').insert({
      seller_id: user!.id, type: form.type, title: form.title, description: form.description,
      original_price: Math.round(orig), flash_price: Math.round(flash),
      delivery_days: parseInt(form.delivery_days), niche: form.niche,
      valid_until: validUntil, status: 'active', tags: [], views_count: 0, saves_count: 0,
    });
    setSaving(false);
    setModal(false);
    setForm(EMPTY);
    load();
  };

  const [buyingId, setBuyingId] = useState<string | null>(null);
  const buy = (o: FlashOffer) => {
    Alert.alert(
      tr('Acheter cette offre ?'),
      tr('{0} € seront débités de votre portefeuille ({1} € + {2} € de frais de service) et conservés en séquestre jusqu\'à la validation de la livraison.', {
        0: decimalAmount(buyerTotal(o.flash_price)), 1: decimalAmount(o.flash_price), 2: decimalAmount(computeBuyerFee(o.flash_price)),
      }),
      [
        { text: tr('Annuler'), style: 'cancel' },
        {
          text: tr('Acheter'),
          onPress: async () => {
            setBuyingId(o.id);
            const result = await callAction('purchase_flash_offer', { p_offer_id: o.id });
            setBuyingId(null);
            if (!result.ok) { Alert.alert(tr('Achat impossible'), result.message); return; }
            await load();
            Alert.alert(tr('Commande envoyée'), tr('Retrouvez-la dans Mes commandes.'), [
              { text: tr('Fermer'), style: 'cancel' },
              { text: tr('Voir mes commandes'), onPress: () => router.push('/orders') },
            ]);
          },
        },
      ],
    );
  };

  const displayed = tab === 'mine' ? offers.filter(o => o.seller_id === user?.id) : offers.filter(o => o.seller_id !== user?.id && !blockedIds.has(o.seller_id));

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader
        title={tr('Offres Flash')}
        rightElement={
          <TouchableOpacity style={[styles.addBtn, { backgroundColor: theme.accent }]} onPress={() => { setForm(EMPTY); setModal(true); }}>
            <Text style={[styles.addBtnText, { color: theme.buttonText }]}>{tr('+ Créer')}</Text>
          </TouchableOpacity>
        }
      />

      <View style={[styles.tabs, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {[{ key: 'all', label: tr('Disponibles') }, { key: 'mine', label: tr('Mes offres') }].map(t => (
          <TouchableOpacity key={t.key} style={[styles.tab, tab === t.key && [styles.tabActive, { backgroundColor: theme.accent, shadowColor: theme.accent }]]} onPress={() => setTab(t.key as any)}>
            <Text style={[styles.tabText, { color: theme.textSecondary }, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} /> : (
        <FlatList
          data={displayed}
          keyExtractor={o => o.id}
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 100 }}
          renderItem={({ item: o }) => {
            const discount = Math.round((1 - o.flash_price / o.original_price) * 100);
            const tl = timeLeft(o.valid_until);
            const expiring = new Date(o.valid_until).getTime() - Date.now() < 6 * 3600000;
            const ft = FLASH_OFFER_TYPES[o.type];
            return (
              <View style={[styles.offerCard, { backgroundColor: theme.surface, borderColor: theme.border, shadowColor: theme.accent }]}>
                <View style={styles.offerTop}>
                  <View style={[styles.typeBadge, { backgroundColor: ft.bg }]}>
                    <Text style={styles.typeIcon}>{ft.icon}</Text>
                    <Text style={[styles.typeBadgeText, { color: ft.color }]}>{ft.label}</Text>
                  </View>
                  <View style={[styles.discountBadge, { backgroundColor: theme.success + '22' }]}>
                    <Text style={[styles.discountText, { color: theme.success }]}>-{discount}%</Text>
                  </View>
                </View>
                <Text style={[styles.offerTitle, { color: theme.textPrimary }]}>{o.title}</Text>
                {o.description ? <Text style={[styles.offerDesc, { color: theme.textSecondary }]} numberOfLines={2}>{o.description}</Text> : null}
                <View style={styles.offerBottom}>
                  <View>
                    <Text style={[styles.flashPrice, { color: theme.accent }]}>{shortEuros(o.flash_price)}</Text>
                    <Text style={[styles.origPrice, { color: theme.textMuted }]}>{shortEuros(o.original_price)}</Text>
                  </View>
                  <View style={[styles.countdown, { backgroundColor: expiring ? theme.danger + '22' : theme.surfaceSecondary }]}>
                    <Text style={[styles.countdownText, { color: expiring ? theme.danger : theme.textSecondary }]}>⏱ {tl}</Text>
                  </View>
                </View>
                {o.seller_id !== user?.id && (
                  <TouchableOpacity
                    style={[styles.buyBtn, { backgroundColor: theme.accent }, buyingId === o.id && { opacity: 0.5 }]}
                    onPress={() => buy(o)}
                    disabled={buyingId !== null}
                    activeOpacity={0.85}
                  >
                    {buyingId === o.id
                      ? <ActivityIndicator color={theme.buttonText} size="small" />
                      : <Text style={[styles.buyBtnText, { color: theme.buttonText }]}>{tr('Acheter ')}{shortEuros(o.flash_price)}</Text>}
                  </TouchableOpacity>
                )}
              </View>
            );
          }}
          ListEmptyComponent={<View style={styles.empty}><Text style={{ fontSize: 48 }}>⚡</Text><Text style={[styles.emptyText, { color: theme.textSecondary }]}>{tr('Aucune offre flash')}</Text></View>}
        />
      )}

      <Modal visible={modal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex: 1, backgroundColor: theme.surfaceSecondary }}>
          <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
            <TouchableOpacity onPress={() => setModal(false)}><Text style={[styles.cancelText, { color: theme.textSecondary }]}>{tr('Annuler')}</Text></TouchableOpacity>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>{tr('Nouvelle offre flash')}</Text>
            <TouchableOpacity onPress={save} disabled={saving}><Text style={[styles.saveText, { color: theme.accent }, saving && { opacity: 0.5 }]}>{saving ? '...' : tr('Publier')}</Text></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
            <View style={styles.field}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Type')}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {(Object.entries(FLASH_OFFER_TYPES) as [FlashOfferType, any][]).map(([key, ft]) => (
                  <TouchableOpacity key={key} style={[styles.typePill, { borderColor: theme.border, backgroundColor: theme.surface }, form.type === key && { backgroundColor: ft.bg, borderColor: ft.color }]} onPress={() => setForm(p => ({ ...p, type: key }))}>
                    <Text>{ft.icon}</Text>
                    <Text style={[styles.typePillText, { color: theme.textSecondary }, form.type === key && { color: ft.color, fontWeight: '700' }]}>{ft.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
            <View style={styles.field}><Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Titre *')}</Text><TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} value={form.title} onChangeText={v => setForm(p => ({ ...p, title: v }))} placeholder={tr('Nom de l\'offre')} placeholderTextColor={theme.textMuted} /></View>
            <View style={styles.field}><Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Description')}</Text><TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary, height: 60, textAlignVertical: 'top' }]} value={form.description} onChangeText={v => setForm(p => ({ ...p, description: v }))} placeholder={tr('Détails...')} placeholderTextColor={theme.textMuted} multiline /></View>
            <View style={styles.twoCol}>
              <View style={[styles.field, { flex: 1 }]}><Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Prix normal (€)')}</Text><TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} value={form.original_price} onChangeText={v => setForm(p => ({ ...p, original_price: v }))} placeholder="300" placeholderTextColor={theme.textMuted} keyboardType="decimal-pad" /></View>
              <View style={[styles.field, { flex: 1 }]}><Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Prix flash (€)')}</Text><TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} value={form.flash_price} onChangeText={v => setForm(p => ({ ...p, flash_price: v }))} placeholder="180" placeholderTextColor={theme.textMuted} keyboardType="decimal-pad" /></View>
            </View>
            <View style={styles.twoCol}>
              <View style={[styles.field, { flex: 1 }]}><Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Délai (jours)')}</Text><TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} value={form.delivery_days} onChangeText={v => setForm(p => ({ ...p, delivery_days: v }))} placeholder="3" placeholderTextColor={theme.textMuted} keyboardType="number-pad" /></View>
              <View style={[styles.field, { flex: 1 }]}><Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Validité (heures)')}</Text><TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} value={form.valid_hours} onChangeText={v => setForm(p => ({ ...p, valid_hours: v }))} placeholder="24" placeholderTextColor={theme.textMuted} keyboardType="number-pad" /></View>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  buyBtn: { marginTop: 12, borderRadius: Radius.sm, paddingVertical: 11, alignItems: 'center' },
  buyBtnText: { fontSize: 14, fontWeight: '700' },
  container: { flex: 1 },
  addBtn: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, justifyContent: 'center' },
  addBtnText: { fontWeight: '700', fontSize: 14 },
  tabs: { flexDirection: 'row', marginHorizontal: 16, borderRadius: 12, padding: 4, marginBottom: 4, borderWidth: 1 },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10, minHeight: 48, justifyContent: 'center' },
  tabActive: { shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 6, elevation: 3 },
  tabText: { fontSize: 14, fontWeight: '500' },
  tabTextActive: { color: '#fff', fontWeight: '700' },
  offerCard: { borderRadius: Radius.md, padding: 16, borderWidth: 1, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 8, elevation: 3 },
  offerTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  typeBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  typeIcon: { fontSize: 14 },
  typeBadgeText: { fontSize: 12, fontWeight: '700' },
  discountBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  discountText: { fontSize: 13, fontWeight: '800' },
  offerTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  offerDesc: { fontSize: 13, marginBottom: 10, lineHeight: 18 },
  offerBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  flashPrice: { fontSize: 24, fontWeight: '900' },
  origPrice: { fontSize: 13, textDecorationLine: 'line-through' },
  countdown: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  countdownText: { fontSize: 13, fontWeight: '700' },
  empty: { alignItems: 'center', paddingTop: 60, gap: 12 },
  emptyText: { fontSize: 16 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1 },
  cancelText: { fontSize: 16 },
  modalTitle: { fontSize: 17, fontWeight: '700' },
  saveText: { fontSize: 16, fontWeight: '700' },
  field: { gap: 8 },
  twoCol: { flexDirection: 'row', gap: 12 },
  label: { fontSize: 14, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  typePill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, borderWidth: 1, minHeight: 48, justifyContent: 'center' },
  typePillText: { fontSize: 13, fontWeight: '500' },
});
