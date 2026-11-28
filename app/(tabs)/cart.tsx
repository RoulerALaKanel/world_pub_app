import { useState, useMemo, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator, ScrollView, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import {
  ShoppingCart, Trash2, MessageCircle, ChevronRight,
  Wallet, CreditCard, Tag, Package,
} from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeContext';
import { useCart } from '../../src/context/CartContext';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { callAction } from '../../src/lib/rpc';
import { logger } from '../../src/lib/logger';
import { Radius } from '../../src/lib/theme';
import { BUYER_FEE_RATE, computeBuyerFee, formatRate } from '../../src/lib/commission';


import { tr, locale } from '../../src/i18n/tr';
function formatPrice(cents: number): string {
  return (cents / 100).toLocaleString(locale(), { style: 'currency', currency: 'EUR' });
}

export default function CartScreen() {
  const { theme, isDark } = useTheme();
  const { annonceItems, annonceLoading, removeFromCart, clearAnnonceCart, totalCount } = useCart();
  const { user } = useAuth();
  const router = useRouter();

  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'card'>('wallet');
  const [processing, setProcessing] = useState(false);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('wallets')
      .select('balance')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setWalletBalance(data.balance);
      });
  }, [user]);

  const subtotal = useMemo(
    () => annonceItems.reduce((sum, i) => sum + (i.annonce?.price ?? 0), 0),
    [annonceItems]
  );
  // Buyer service fee (10 %) is added per order, rounded like the server
  const buyerFee = useMemo(
    () => annonceItems.reduce((sum, i) => sum + computeBuyerFee(i.annonce?.price ?? 0), 0),
    [annonceItems]
  );
  const total = subtotal + buyerFee;
  const canAffordWallet = walletBalance !== null && walletBalance >= total;

  const handleCheckout = async () => {
    if (!user || annonceItems.length === 0) return;

    if (paymentMethod === 'wallet' && !canAffordWallet) {
      Alert.alert(
        tr('Solde insuffisant'),
        tr('Votre solde est de {0}.\nTotal à payer : {1}.', { 0: formatPrice(walletBalance ?? 0), 1: formatPrice(total) }),
        [{ text: tr('Compris') }]
      );
      return;
    }

    Alert.alert(
      tr('Confirmer la commande'),
      tr('{0} service(s) pour un total de {1}. Le paiement sera conservé en séquestre jusqu\'à la validation de chaque livraison.', { 0: annonceItems.length, 1: formatPrice(total) }),
      [
        { text: tr('Annuler'), style: 'cancel' },
        {
          text: tr('Payer {0}', { 0: formatPrice(total) }),
          onPress: async () => {
            setProcessing(true);
            // One server action: debits the wallet, creates the orders with the
            // money held in escrow until each delivery is validated, empties the cart.
            const result = await callAction<{ order_ids: string[]; total: number }>('checkout_cart', { p_note: note.trim() });
            setProcessing(false);
            if (!result.ok) {
              Alert.alert(tr('Paiement refusé'), result.message);
              return;
            }
            await clearAnnonceCart();
            setWalletBalance((b) => (b ?? 0) - result.data.total);
            Alert.alert(
              tr('Commande envoyée'),
              tr('{0} commande(s) envoyée(s). Le paiement reste en séquestre jusqu\'à ce que vous validiez chaque livraison.', { 0: result.data.order_ids.length }),
              [
                { text: tr('Continuer'), style: 'cancel' },
                { text: tr('Voir mes commandes'), onPress: () => router.replace('/orders') },
              ],
            );
          },
        },
      ]
    );
  };

  // ── Empty state ─────────────────────────────────────────────────────────────

  if (!annonceLoading && annonceItems.length === 0) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['top']}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={styles.emptyContainer}>
          <View style={[styles.emptyIconWrap, { backgroundColor: theme.accentLight }]}>
            <ShoppingCart size={44} color={theme.accent} strokeWidth={1.5} />
          </View>
          <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>{tr('Panier vide')}</Text>
          <Text style={[styles.emptyDesc, { color: theme.textSecondary }]}>
            {tr('Ajoutez des services depuis la marketplace pour démarrer une collaboration.')}</Text>
          <TouchableOpacity
            style={[styles.emptyBtn, { backgroundColor: theme.accent }]}
            onPress={() => router.push('/(tabs)/marketplace')}
            activeOpacity={0.85}
          >
            <Text style={[styles.emptyBtnText, { color: theme.buttonText }]}>{tr('Explorer la marketplace')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Main cart ───────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Header */}
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>{tr('Mon panier')}</Text>
        <Text style={[styles.headerCount, { color: theme.textSecondary }]}>
          {annonceItems.length} {tr(' service')}{annonceItems.length > 1 ? 's' : ''}
        </Text>
      </View>

      {annonceLoading ? (
        <ActivityIndicator style={{ marginTop: 60 }} color={theme.accent} size="large" />
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>

          {/* Items */}
          <View style={styles.section}>
            {annonceItems.map(item => (
              <View
                key={item.id}
                style={[styles.itemCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
              >
                <View style={[styles.itemIcon, { backgroundColor: theme.accentLight }]}>
                  <Tag size={18} color={theme.accent} strokeWidth={2} />
                </View>
                <View style={styles.itemInfo}>
                  <Text style={[styles.itemTitle, { color: theme.textPrimary }]} numberOfLines={2}>
                    {item.annonce?.title ?? '—'}
                  </Text>
                  <Text style={[styles.itemSeller, { color: theme.textSecondary }]}>
                    {item.seller?.display_name ?? '—'}
                  </Text>
                  <Text style={[styles.itemPrice, { color: theme.accent }]}>
                    {item.annonce?.price_type === 'sur_devis'
                      ? tr('Sur devis')
                      : formatPrice(item.annonce?.price ?? 0)}
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.removeBtn, { backgroundColor: theme.surfaceSecondary }]}
                  onPress={() => removeFromCart(item.id)}
                  activeOpacity={0.75}
                >
                  <Trash2 size={16} color={theme.danger} strokeWidth={2} />
                </TouchableOpacity>
              </View>
            ))}
          </View>

          {/* Note */}
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              {tr('Note pour les vendeurs (optionnel)')}</Text>
            <TextInput
              style={[styles.noteInput, {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                color: theme.textPrimary,
              }]}
              value={note}
              onChangeText={setNote}
              placeholder={tr('Décrivez votre projet, vos attentes...')}
              placeholderTextColor={theme.textMuted}
              multiline
              maxLength={300}
            />
          </View>

          {/* Payment method */}
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              {tr('Méthode de paiement')}</Text>

            <TouchableOpacity
              style={[
                styles.paymentOption,
                { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 },
                paymentMethod === 'wallet' && { borderColor: theme.accent, borderWidth: 2 },
              ]}
              onPress={() => setPaymentMethod('wallet')}
              activeOpacity={0.8}
            >
              <Wallet size={20} color={paymentMethod === 'wallet' ? theme.accent : theme.textMuted} strokeWidth={2} />
              <View style={styles.flex}>
                <Text style={[styles.paymentLabel, { color: theme.textPrimary }]}>{tr('Portefeuille')}</Text>
                <Text style={[
                  styles.paymentSub,
                  { color: walletBalance !== null && walletBalance >= total ? theme.success : theme.danger },
                ]}>
                  {tr('Solde : ')}{formatPrice(walletBalance ?? 0)}
                </Text>
              </View>
              {paymentMethod === 'wallet' && (
                <View style={[styles.radioActive, { backgroundColor: theme.accent }]} />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.paymentOption,
                { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 },
                paymentMethod === 'card' && { borderColor: theme.accent, borderWidth: 2 },
              ]}
              onPress={() => router.push('/wallet')}
              activeOpacity={0.8}
            >
              <CreditCard size={20} color={paymentMethod === 'card' ? theme.accent : theme.textMuted} strokeWidth={2} />
              <View style={styles.flex}>
                <Text style={[styles.paymentLabel, { color: theme.textPrimary }]}>{tr('Carte bancaire')}</Text>
                <Text style={[styles.paymentSub, { color: theme.textSecondary }]}>{tr('Créditez votre portefeuille par carte, puis payez')}</Text>
              </View>
              {paymentMethod === 'card' && (
                <View style={[styles.radioActive, { backgroundColor: theme.accent }]} />
              )}
            </TouchableOpacity>
          </View>

          {/* Summary */}
          <View style={styles.section}>
            <View style={[styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.summaryTitle, { color: theme.textPrimary }]}>{tr('Récapitulatif')}</Text>

              <View style={[styles.summaryRow, { borderBottomColor: theme.border }]}>
                <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>{tr('Sous-total')}</Text>
                <Text style={[styles.summaryValue, { color: theme.textPrimary }]}>{formatPrice(subtotal)}</Text>
              </View>

              <View style={[styles.summaryRow, { borderBottomColor: theme.border }]}>
                <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>
                  {tr('Frais de service ({0})', { 0: formatRate(BUYER_FEE_RATE) })}</Text>
                <Text style={[styles.summaryValue, { color: theme.textPrimary }]}>{formatPrice(buyerFee)}</Text>
              </View>

              <View style={styles.summaryRowTotal}>
                <Text style={[styles.summaryTotalLabel, { color: theme.textPrimary }]}>{tr('Total')}</Text>
                <Text style={[styles.summaryTotalValue, { color: theme.accent }]}>{formatPrice(total)}</Text>
              </View>
            </View>
          </View>

          {/* Messaging unlock notice */}
          <View style={[styles.infoBox, {
            backgroundColor: theme.accentLight,
            borderColor: theme.borderActive,
          }]}>
            <MessageCircle size={16} color={theme.accent} strokeWidth={2} />
            <Text style={[styles.infoText, { color: theme.accent }]}>
              {tr('La messagerie avec chaque vendeur sera débloquée automatiquement après le paiement.')}</Text>
          </View>

          <View style={{ height: 120 }} />
        </ScrollView>
      )}

      {/* Sticky checkout bar */}
      {!annonceLoading && annonceItems.length > 0 && (
        <View style={[styles.checkoutBar, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
          <TouchableOpacity
            style={[
              styles.checkoutBtn,
              { backgroundColor: theme.accent },
              (processing || paymentMethod === 'card' || (paymentMethod === 'wallet' && !canAffordWallet && walletBalance !== null))
                && styles.checkoutBtnDisabled,
            ]}
            onPress={handleCheckout}
            disabled={processing || paymentMethod === 'card'}
            activeOpacity={0.85}
          >
            {processing ? (
              <ActivityIndicator color={theme.buttonText} />
            ) : (
              <>
                <Text style={[styles.checkoutBtnText, { color: theme.buttonText }]}>
                  {tr('Payer ')}{formatPrice(total)}
                </Text>
                <ChevronRight size={18} color={theme.buttonText} strokeWidth={2.5} />
              </>
            )}
          </TouchableOpacity>
          {paymentMethod === 'card' && (
            <Text style={[styles.cardNote, { color: theme.textMuted }]}>
              {tr('Le paiement par carte sera disponible prochainement')}</Text>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },

  emptyContainer: {
    flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14,
  },
  emptyIconWrap: {
    width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 22, fontWeight: '800' },
  emptyDesc: { fontSize: 14, textAlign: 'center', lineHeight: 21 },
  emptyBtn: {
    borderRadius: Radius.md, paddingHorizontal: 28, paddingVertical: 14, marginTop: 4,
  },
  emptyBtnText: { fontSize: 15, fontWeight: '700' },

  header: {
    flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 24, fontWeight: '800' },
  headerCount: { fontSize: 13 },

  scrollContent: { paddingBottom: 24 },

  section: { paddingHorizontal: 16, paddingTop: 20, gap: 10 },
  sectionLabel: {
    fontSize: 12, fontWeight: '600', textTransform: 'uppercase',
    letterSpacing: 0.5, marginBottom: 2,
  },

  itemCard: {
    flexDirection: 'row', alignItems: 'center',
    borderRadius: Radius.md, padding: 14, borderWidth: 1, gap: 12,
  },
  itemIcon: {
    width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
  },
  itemInfo: { flex: 1, gap: 3 },
  itemTitle: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  itemSeller: { fontSize: 12 },
  itemPrice: { fontSize: 14, fontWeight: '800' },
  removeBtn: {
    width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
  },

  noteInput: {
    borderRadius: Radius.md, borderWidth: 1, padding: 14,
    fontSize: 14, minHeight: 80, textAlignVertical: 'top',
  },

  paymentOption: {
    flexDirection: 'row', alignItems: 'center', borderRadius: Radius.md, padding: 14, gap: 12,
    marginBottom: 2,
  },
  paymentLabel: { fontSize: 14, fontWeight: '700' },
  paymentSub: { fontSize: 12, marginTop: 2 },
  radioActive: { width: 10, height: 10, borderRadius: 5 },

  summaryCard: { borderRadius: Radius.md, padding: 16, borderWidth: 1 },
  summaryTitle: { fontSize: 15, fontWeight: '700', marginBottom: 12 },
  summaryRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingVertical: 10, borderBottomWidth: 1,
  },
  summaryLabel: { fontSize: 13 },
  summaryValue: { fontSize: 13, fontWeight: '600' },
  summaryRowTotal: {
    flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12,
  },
  summaryTotalLabel: { fontSize: 15, fontWeight: '800' },
  summaryTotalValue: { fontSize: 18, fontWeight: '800' },

  infoBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    marginHorizontal: 16, marginTop: 16, borderRadius: Radius.md, padding: 13, borderWidth: 1,
  },
  infoText: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '500' },

  checkoutBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    padding: 16, borderTopWidth: 1, gap: 6,
  },
  checkoutBtn: {
    borderRadius: Radius.md, paddingVertical: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  checkoutBtnDisabled: { opacity: 0.5 },
  checkoutBtnText: { fontSize: 16, fontWeight: '800' },
  cardNote: { fontSize: 12, textAlign: 'center' },
});
