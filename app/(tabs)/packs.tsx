import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  Modal, TextInput, ActivityIndicator, Alert, Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Check, CircleCheck as CheckCircle, Wallet, Plus, X, CreditCard } from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { router } from 'expo-router';
import { startWebDeposit } from '../../src/lib/payments';
import {
  COMMISSION_PACKS,
  CommissionPack,
  activePackOf,
  computeCommissionRate,
  formatRate,
} from '../../src/lib/commission';
import { callAction } from '../../src/lib/rpc';
import { Radius, Space, FontSize } from '../../src/lib/theme';
import { BackHeader } from '../../src/components/BackHeader';
import { PackSubscriptionStatus } from '../../src/components/PackSubscriptionStatus';

import { tr } from '../../src/i18n/tr';
import { euros, decimalAmount } from '../../src/lib/money';
const PACK_ICONS = ['🥉', '🥈', '🥇', '💎'];

const TOP_UP_AMOUNTS = [100, 250, 500, 1000, 1500];

export default function PacksScreen() {
  const { theme } = useTheme();
  const { user, refreshProfile } = useAuth();

  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [activePackId, setActivePackId] = useState<number | null>(null);
  const [packExpiresAt, setPackExpiresAt] = useState<string | null>(null);
  const [packAutoRenew, setPackAutoRenew] = useState(false);
  const [isExclusive, setIsExclusive] = useState(false);
  const [loadingBalance, setLoadingBalance] = useState(true);

  const [showTopUp, setShowTopUp] = useState(false);
  const [selectedAmount, setSelectedAmount] = useState<number>(250);
  const [customAmount, setCustomAmount] = useState('');
  const [processingPayment, setProcessingPayment] = useState(false);
  const [processingPack, setProcessingPack] = useState<number | null>(null);

  const fetchWallet = useCallback(async () => {
    if (!user) return;
    setLoadingBalance(true);
    const { data } = await supabase
      .from('wallets')
      .select('balance, active_pack_id, pack_expires_at, pack_auto_renew, is_exclusive')
      .eq('user_id', user.id)
      .maybeSingle();
    if (data) {
      setWalletBalance(data.balance ?? 0);
      setActivePackId(activePackOf(data));
      setPackExpiresAt(data.pack_expires_at ?? null);
      setPackAutoRenew(data.pack_auto_renew ?? false);
      setIsExclusive(data.is_exclusive ?? false);
    }
    setLoadingBalance(false);
  }, [user]);

  useEffect(() => {
    fetchWallet();
  }, [fetchWallet]);

  const effectiveAmount = customAmount
    ? parseFloat(customAmount) || 0
    : selectedAmount;

  const handleTopUp = async () => {
    if (!user) return;
    if (effectiveAmount < 1) {
      Alert.alert(tr('Montant invalide'), tr('Veuillez saisir un montant d\'au moins 1 €.'));
      return;
    }
    if (Platform.OS !== 'web') {
      // Native card payments use the Stripe payment sheet of the wallet screen
      setShowTopUp(false);
      router.push('/wallet');
      return;
    }

    setProcessingPayment(true);
    // The wallet is credited by the Stripe webhook, never from here
    const result = await startWebDeposit(Math.round(effectiveAmount * 100));
    setProcessingPayment(false);
    if (result.status === 'error') {
      Alert.alert(tr('Erreur de paiement'), result.message);
    } else if (result.status === 'credited') {
      await fetchWallet();
      setShowTopUp(false);
      setCustomAmount('');
      setSelectedAmount(250);
      Alert.alert(tr('Solde crédité'), tr('{0} € ajoutés à votre portefeuille.', { 0: decimalAmount(effectiveAmount * 100) }));
    }
  };

  const handlePackPurchase = async (pack: CommissionPack) => {
    if (!user) return;
    const priceCents = pack.price * 100;

    if (walletBalance < priceCents) {
      Alert.alert(
        tr('Solde insuffisant'),
        tr('Votre solde ({0} €) est insuffisant pour ce pack ({1} €). Souhaitez-vous créditer votre portefeuille ?', { 0: decimalAmount(walletBalance), 1: pack.price }),
        [
          { text: tr('Annuler'), style: 'cancel' },
          { text: tr('Créditer'), onPress: () => setShowTopUp(true) },
        ],
      );
      return;
    }

    const newRate = formatRate(computeCommissionRate(isExclusive, pack.id));
    Alert.alert(
      tr('S\'abonner à {0} ?', { 0: pack.label }),
      tr('{0} € seront débités de votre portefeuille aujourd\'hui, puis chaque mois. Vos frais de service passeront à {1}. Résiliable à tout moment.', { 0: pack.price, 1: newRate })
        + (activePackId !== null ? '\n' + tr('Cet abonnement remplace votre pack actuel, sans remboursement.') : ''),
      [
        { text: tr('Annuler'), style: 'cancel' },
        {
          text: tr('Confirmer'),
          onPress: async () => {
            setProcessingPack(pack.id);
            const result = await callAction<{ new_rate: number }>('activate_commission_pack', { p_pack_id: pack.id });
            setProcessingPack(null);
            if (!result.ok) {
              Alert.alert(tr('Erreur'), result.message);
              return;
            }
            await fetchWallet();
            await refreshProfile();
            Alert.alert(
              tr('Pack activé !'),
              tr('{0} est maintenant actif. Vos frais de service sont de {1}.', { 0: pack.label, 1: formatRate(result.data.new_rate) }),
            );
          },
        },
      ],
    );
  };

  const currentEffectiveRate = formatRate(computeCommissionRate(isExclusive, activePackId));

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Packs et mise en avant')} />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* ── Wallet balance ── */}
        <View style={[styles.balanceCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.balanceRow}>
            <View style={[styles.walletIcon, { backgroundColor: `${theme.accent}20` }]}>
              <Wallet size={22} color={theme.accent} strokeWidth={2} />
            </View>
            <View style={{ flex: 1, marginLeft: Space.md }}>
              <Text style={[styles.balanceLabel, { color: theme.textSecondary }]}>{tr('Solde disponible')}</Text>
              {loadingBalance ? (
                <ActivityIndicator size="small" color={theme.accent} style={{ marginTop: 4 }} />
              ) : (
                <Text style={[styles.balanceAmount, { color: theme.textPrimary }]}>
                  {euros(walletBalance)}
                </Text>
              )}
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[styles.rateLabel, { color: theme.textSecondary }]}>{tr('Frais actuels')}</Text>
              <Text style={[styles.rateValue, { color: theme.success }]}>{currentEffectiveRate}</Text>
            </View>
          </View>
          <TouchableOpacity
            style={[styles.topUpBtn, { borderColor: `${theme.accent}60`, backgroundColor: `${theme.accent}18` }]}
            onPress={() => setShowTopUp(true)}
            activeOpacity={0.75}
          >
            <Plus size={16} color={theme.accent} strokeWidth={2.5} />
            <Text style={[styles.topUpText, { color: theme.accent }]}>{tr('Créditer mon portefeuille')}</Text>
          </TouchableOpacity>
        </View>

        {/* ── Packs ── */}
        <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>{tr('Packs de réduction des frais')}</Text>
        <Text style={[styles.sectionSub, { color: theme.textSecondary }]}>
          {tr('Abonnement mensuel débité du portefeuille, résiliable à tout moment. Taux de base actuel : ')}{formatRate(computeCommissionRate(isExclusive))}
          {isExclusive ? ' (exclusif)' : ' (standard)'}
        </Text>

        {COMMISSION_PACKS.map((pack) => {
          const isActive = activePackId === pack.id;
          const isProcessing = processingPack === pack.id;
          const packRate = computeCommissionRate(isExclusive, pack.id);
          const affordable = walletBalance >= pack.price * 100;
          const icon = PACK_ICONS[pack.id - 1];

          return (
            <View
              key={pack.id}
              style={[
                styles.packCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
                isActive && { borderColor: theme.accent, backgroundColor: `${theme.accent}10` },
              ]}
            >
              {isActive && (
                <View style={[styles.activeCheck, { backgroundColor: theme.accent }]}>
                  <Check size={12} color="#fff" strokeWidth={3} />
                </View>
              )}

              <View style={styles.packHeader}>
                <View style={[styles.packIconWrap, { backgroundColor: theme.surfaceSecondary }]}>
                  <Text style={styles.packIconText}>{icon}</Text>
                </View>
                <View style={{ flex: 1, marginLeft: Space.sm }}>
                  <View style={styles.packNameRow}>
                    <Text style={[styles.packName, { color: theme.textPrimary }]}>{pack.label}</Text>
                    {isActive && (
                      <View style={[styles.activeBadge, { backgroundColor: `${theme.accent}25`, borderColor: `${theme.accent}50` }]}>
                        <Text style={[styles.activeBadgeText, { color: theme.accent }]}>{tr('Actif')}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.packDiscount, { color: theme.success }]}>
                    {pack.displayDiscount} {tr(' sur les frais de service')}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.packPrice, { color: theme.textPrimary }]}>{pack.price} €</Text>
                  <Text style={[styles.packPriceNote, { color: theme.textMuted }]}>{tr('par mois')}</Text>
                </View>
              </View>

              <View style={[styles.divider, { backgroundColor: theme.border }]} />

              <View style={styles.rateRow}>
                <CheckCircle size={15} color={theme.success} strokeWidth={2} />
                <Text style={[styles.rateRowText, { color: theme.textSecondary }]}>
                  {tr('Frais de service réduits à')}{' '}
                  <Text style={[styles.rateRowValue, { color: theme.success }]}>{formatRate(packRate)}</Text>
                </Text>
              </View>

              {isActive && packExpiresAt && (
                <PackSubscriptionStatus
                  packId={pack.id}
                  packLabel={pack.label}
                  expiresAt={packExpiresAt}
                  autoRenew={packAutoRenew}
                  onChanged={async () => { await fetchWallet(); await refreshProfile(); }}
                />
              )}

              {!isActive && (
                <TouchableOpacity
                  style={[
                    styles.packBtn,
                    { backgroundColor: affordable ? theme.accent : theme.surfaceSecondary },
                    isProcessing && { opacity: 0.6 },
                  ]}
                  onPress={() => handlePackPurchase(pack)}
                  activeOpacity={0.8}
                  disabled={isProcessing}
                >
                  {isProcessing ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={[styles.packBtnText, { color: affordable ? '#fff' : theme.textMuted }]}>
                      {affordable ? tr('S\'abonner') : tr('Solde insuffisant')}
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          );
        })}

        <View style={{ height: Space.xxl }} />
      </ScrollView>

      {/* ── Top-up modal ── */}
      <Modal visible={showTopUp} animationType="slide" transparent onRequestClose={() => setShowTopUp(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowTopUp(false)} />
        <View style={[styles.bottomSheet, { backgroundColor: theme.surface }]}>
          <View style={[styles.handle, { backgroundColor: theme.border }]} />

          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: theme.textPrimary }]}>{tr('Créditer mon portefeuille')}</Text>
            <TouchableOpacity onPress={() => setShowTopUp(false)} activeOpacity={0.7}>
              <X size={22} color={theme.textSecondary} strokeWidth={2} />
            </TouchableOpacity>
          </View>

          <View style={styles.amountsGrid}>
            {TOP_UP_AMOUNTS.map((amt) => {
              const selected = !customAmount && selectedAmount === amt;
              return (
                <TouchableOpacity
                  key={amt}
                  style={[
                    styles.amountChip,
                    {
                      backgroundColor: selected ? `${theme.accent}25` : theme.surfaceSecondary,
                      borderColor: selected ? theme.accent : theme.border,
                    },
                  ]}
                  onPress={() => { setSelectedAmount(amt); setCustomAmount(''); }}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.amountChipText, { color: selected ? theme.accent : theme.textSecondary }]}>
                    {amt} €
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={[styles.inputWrap, { backgroundColor: theme.surfaceSecondary, borderColor: customAmount ? theme.accent : theme.border }]}>
            <Text style={[styles.inputPrefix, { color: theme.textSecondary }]}>€</Text>
            <TextInput
              style={[styles.input, { color: theme.textPrimary }]}
              placeholder={tr('Montant libre')}
              placeholderTextColor={theme.textMuted}
              keyboardType="decimal-pad"
              value={customAmount}
              onChangeText={setCustomAmount}
            />
          </View>

          <TouchableOpacity
            style={[styles.payBtn, { backgroundColor: theme.accent }, (processingPayment || effectiveAmount < 1) && { opacity: 0.6 }]}
            onPress={handleTopUp}
            activeOpacity={0.85}
            disabled={processingPayment || effectiveAmount < 1}
          >
            {processingPayment ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <CreditCard size={18} color="#fff" strokeWidth={2} />
                <Text style={styles.payBtnText}>
                  {tr('Payer ')}{effectiveAmount > 0 ? decimalAmount(effectiveAmount * 100) : '—'} {tr(' € par carte')}</Text>
              </>
            )}
          </TouchableOpacity>

          <Text style={[styles.stripeNote, { color: theme.textMuted }]}>{tr('Paiement sécurisé via Stripe')}</Text>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: Space.md, paddingTop: Space.sm },

  // Balance
  balanceCard: {
    borderRadius: Radius.lg, padding: Space.lg,
    borderWidth: 1, marginBottom: Space.xl,
  },
  balanceRow: { flexDirection: 'row', alignItems: 'center', marginBottom: Space.md },
  walletIcon: { width: 44, height: 44, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  balanceLabel: { fontSize: FontSize.sm, marginBottom: 2 },
  balanceAmount: { fontSize: FontSize.xxl, fontWeight: '800' },
  rateLabel: { fontSize: FontSize.xs, marginBottom: 2 },
  rateValue: { fontSize: FontSize.lg, fontWeight: '700' },
  topUpBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: Space.xs, borderRadius: Radius.md, paddingVertical: 12, borderWidth: 1,
  },
  topUpText: { fontSize: FontSize.md, fontWeight: '600' },

  // Section
  sectionTitle: { fontSize: FontSize.xl, fontWeight: '700', marginBottom: Space.xs },
  sectionSub: { fontSize: FontSize.sm, lineHeight: 20, marginBottom: Space.lg },

  // Pack card
  packCard: {
    borderRadius: 20, padding: Space.lg,
    borderWidth: 1.5, marginBottom: Space.md,
    position: 'relative',
  },
  activeCheck: {
    position: 'absolute', top: -10, right: -10,
    width: 24, height: 24, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  packHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: Space.md },
  packIconWrap: { width: 44, height: 44, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  packIconText: { fontSize: 22 },
  packNameRow: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, marginBottom: 2 },
  packName: { fontSize: FontSize.lg, fontWeight: '700' },
  activeBadge: { borderRadius: Radius.full, paddingHorizontal: 8, paddingVertical: 2, borderWidth: 1 },
  activeBadgeText: { fontSize: FontSize.xs, fontWeight: '700' },
  packDiscount: { fontSize: FontSize.sm, fontWeight: '600' },
  packPrice: { fontSize: FontSize.lg, fontWeight: '800' },
  packPriceNote: { fontSize: FontSize.xs },
  divider: { height: 1, marginBottom: Space.md },
  rateRow: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, marginBottom: Space.lg },
  rateRowText: { fontSize: FontSize.sm },
  rateRowValue: { fontWeight: '800' },
  packBtn: {
    borderRadius: Radius.md, paddingVertical: 14,
    alignItems: 'center', justifyContent: 'center',
  },
  packBtnText: { fontSize: FontSize.md, fontWeight: '700' },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  bottomSheet: {
    borderTopLeftRadius: 28, borderTopRightRadius: 28,
    padding: Space.lg, paddingBottom: 40,
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: Space.lg },
  sheetHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: Space.lg,
  },
  sheetTitle: { fontSize: FontSize.xl, fontWeight: '700' },
  amountsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm, marginBottom: Space.lg },
  amountChip: {
    borderRadius: Radius.md, paddingVertical: 12, minWidth: 64,
    alignItems: 'center', borderWidth: 1, flex: 1,
  },
  amountChipText: { fontSize: FontSize.md, fontWeight: '600' },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center',
    borderRadius: Radius.md, borderWidth: 1.5,
    paddingHorizontal: Space.md, marginBottom: Space.lg,
  },
  inputPrefix: { fontSize: FontSize.lg, marginRight: Space.sm },
  input: { flex: 1, fontSize: FontSize.lg, paddingVertical: 14 },
  payBtn: {
    borderRadius: Radius.md, paddingVertical: 16,
    alignItems: 'center', justifyContent: 'center',
    flexDirection: 'row', gap: Space.sm, marginBottom: Space.sm,
  },
  payBtnText: { fontSize: FontSize.md, fontWeight: '700', color: '#fff' },
  stripeNote: { textAlign: 'center', fontSize: FontSize.xs },
});
