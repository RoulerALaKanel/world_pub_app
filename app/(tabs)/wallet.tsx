import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, TextInput, Modal, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useStripe } from '@stripe/stripe-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/theme/ThemeContext';
import { supabase } from '../../src/lib/supabase';
import { logger } from '../../src/lib/logger';
import { Radius } from '../../src/lib/theme';
import {
  COMMISSION_PACKS,
  activePackOf,
  computeCommissionRate,
  formatRate,
} from '../../src/lib/commission';
import { BackHeader } from '../../src/components/BackHeader';
import { PackSubscriptionStatus } from '../../src/components/PackSubscriptionStatus';
import { router, useLocalSearchParams } from 'expo-router';
import { MIN_DEPOSIT_CENTS, startWebDeposit, createNativePaymentIntent, waitForWalletCredit } from '../../src/lib/payments';
import { callAction } from '../../src/lib/rpc';
import {
  Wallet, TrendingDown, TrendingUp, Zap, Clock,
  CircleCheck as CheckCircle, Plus,
} from 'lucide-react-native';

import { tr, locale, currentLanguage } from '../../src/i18n/tr';
// ─── Types ────────────────────────────────────────────────────────────────────

interface WalletData {
  id: string;
  balance: number;
  pending_balance: number;
  active_pack_id: number | null;
  pack_expires_at: string | null;
  pack_auto_renew: boolean;
  is_exclusive: boolean;
}

interface FeaturedBoost {
  id: string;
  user_id: string;
  type: 'profile' | 'campaign';
  campaign_id: string | null;
  pack_id: string | null;
  price_paid: number;
  bid_amount: number;
  starts_at: string;
  ends_at: string;
}

interface Campaign {
  id: string;
  title: string;
}

// ─── Constantes ──────────────────────────────────────────────────────────────

const BOOST_DURATION_HOURS = 24;
const PACK_ICONS = ['🥉', '🥈', '🥇', '💎'];

// ─── Utilitaires ──────────────────────────────────────────────────────────────

const formatAmount = (cents: number): string =>
  (cents / 100).toLocaleString(locale(), { style: 'currency', currency: 'EUR' });

const getTimeLeft = (endsAt: string): string => {
  const diff = new Date(endsAt).getTime() - Date.now();
  if (diff <= 0) return tr('Expiré');
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  if (hours > 0) return tr('{0}h {1}min restantes', { 0: hours, 1: minutes });
  return tr('{0} min restantes', { 0: minutes });
};

const getProgressPercent = (endsAt: string): number => {
  const total = BOOST_DURATION_HOURS * 60 * 60 * 1000;
  const remaining = new Date(endsAt).getTime() - Date.now();
  return Math.max(0, Math.min(100, (remaining / total) * 100));
};

const isBoostActive = (b: FeaturedBoost) => new Date(b.ends_at) > new Date();

// ─── Composant principal ──────────────────────────────────────────────────────

export default function WalletScreen() {
  const { user, profile, refreshProfile } = useAuth();
  const { theme, isDark } = useTheme();
  const { initPaymentSheet, presentPaymentSheet } = useStripe();

  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [loading, setLoading] = useState(true);

  // Commission packs (merchant)
  const [buyingCommissionPack, setBuyingCommissionPack] = useState<number | null>(null);

  // Auction boost state
  const [activeBoost, setActiveBoost] = useState<FeaturedBoost | null>(null);
  const [bidInput, setBidInput] = useState('');
  const [activatingBoost, setActivatingBoost] = useState(false);
  const [topBoosts, setTopBoosts] = useState<{ bid_amount: number; user_id: string }[]>([]);
  const [userRank, setUserRank] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState('');

  const isMerchant = profile?.role === 'merchant';
  const isMerchantOrInfluencer = !!profile?.role;

  // ─── Crédit portefeuille via Stripe ─────────────────────────────────────────

  const [depositModalVisible, setDepositModalVisible] = useState(false);
  const [depositInput, setDepositInput] = useState('');
  const [depositing, setDepositing] = useState(false);

  const QUICK_AMOUNTS = [10, 25, 50, 100, 200];

  // ─── Retrait vers IBAN ──────────────────────────────────────────────────────

  const [withdrawModalVisible, setWithdrawModalVisible] = useState(false);
  const [withdrawInput, setWithdrawInput] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);

  const handleWithdraw = async () => {
    const amountCents = Math.round(parseFloat((withdrawInput || '0').replace(',', '.')) * 100);
    if (amountCents < 1000) {
      Alert.alert(tr('Montant minimum'), tr('Le retrait minimum est de 10 €.'));
      return;
    }
    setWithdrawing(true);
    const result = await callAction('request_withdrawal', { p_amount: amountCents });
    setWithdrawing(false);
    if (!result.ok) {
      Alert.alert(tr('Retrait impossible'), result.message);
      return;
    }
    setWithdrawModalVisible(false);
    setWithdrawInput('');
    await loadData();
    Alert.alert(tr('Retrait demandé'), tr('{0} seront virés sur votre compte sous 3 à 5 jours ouvrés.', { 0: formatAmount(amountCents) }));
  };

  const handleStripePayment = async () => {
    if (!wallet || !user) return;
    const amountCents = Math.round(parseFloat((depositInput || '0').replace(',', '.')) * 100);
    if (amountCents < MIN_DEPOSIT_CENTS) {
      Alert.alert(tr('Montant minimum'), tr('Le montant minimum est de 1 €.'));
      return;
    }
    setDepositing(true);
    try {
      if (Platform.OS === 'web') {
        const result = await startWebDeposit(amountCents);
        if (result.status === 'error') Alert.alert(tr('Erreur'), result.message);
        if (result.status === 'credited') {
          await loadData();
          setDepositInput('');
          setDepositModalVisible(false);
          Alert.alert(tr('Portefeuille crédité'), tr('{0} ont été ajoutés à votre portefeuille.', { 0: formatAmount(amountCents) }));
        }
        return; // 'redirected': the browser is leaving for Stripe Checkout
      }

      const clientSecret = await createNativePaymentIntent(amountCents);
      if (!clientSecret) {
        Alert.alert(tr('Erreur'), tr('Impossible d\'initialiser le paiement.'));
        return;
      }

      const { error: initError } = await initPaymentSheet({
        paymentIntentClientSecret: clientSecret,
        merchantDisplayName: tr('World Pub'),
        defaultBillingDetails: { email: user.email },
        appearance: {
          colors: {
            primary: '#7B3FE4',
            background: '#0A0A0F',
            componentBackground: '#13131A',
            componentBorder: '#FFFFFF14',
            componentDivider: '#FFFFFF14',
            primaryText: '#F0F0FF',
            secondaryText: '#8B8BA7',
            componentText: '#F0F0FF',
            placeholderText: '#4A4A62',
            icon: '#8B8BA7',
            error: '#EF4444',
          },
        },
        googlePay: { merchantCountryCode: 'FR', testEnv: true },
        applePay: { merchantCountryCode: 'FR' },
      });
      if (initError) {
        Alert.alert(tr('Erreur'), initError.message);
        return;
      }

      const { error: paymentError } = await presentPaymentSheet();
      if (paymentError) {
        if (paymentError.code !== 'Canceled') Alert.alert(tr('Paiement échoué'), paymentError.message);
        return;
      }

      // Paid: the Stripe webhook credits the wallet server-side
      setDepositInput('');
      setDepositModalVisible(false);
      const newBalance = await waitForWalletCredit(user.id, wallet.balance);
      await loadData();
      Alert.alert(
        newBalance !== null ? tr('Paiement confirmé') : tr('Paiement reçu'),
        newBalance !== null
          ? tr('{0} ont été ajoutés à votre portefeuille.', { 0: formatAmount(amountCents) })
          : tr('Votre portefeuille sera crédité dans quelques instants.'),
      );
    } catch (err) {
      logger.captureError('stripe_payment', err);
      Alert.alert(tr('Erreur'), tr('Une erreur est survenue. Réessayez.'));
    } finally {
      setDepositing(false);
    }
  };

  // Back from Stripe Checkout (web)
  const { deposit } = useLocalSearchParams<{ deposit?: string }>();
  useEffect(() => {
    if (Platform.OS !== 'web' || !deposit || !user) return;
    if (deposit === 'success') {
      waitForWalletCredit(user.id, wallet?.balance ?? 0).then(() => loadData());
      Alert.alert(tr('Paiement reçu'), tr('Votre portefeuille sera crédité dans quelques instants.'));
    } else if (deposit === 'cancel') {
      Alert.alert(tr('Paiement annulé'), tr('Aucun montant n\'a été débité.'));
    }
    router.setParams({ deposit: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deposit, user]);

  // ─── Timer compte à rebours ──────────────────────────────────────────────────

  useEffect(() => {
    if (!activeBoost?.ends_at) return;
    const update = () => setTimeLeft(getTimeLeft(activeBoost.ends_at));
    update();
    const interval = setInterval(update, 60_000);
    return () => clearInterval(interval);
  }, [activeBoost]);

  // ─── Chargement ─────────────────────────────────────────────────────────────

  const loadData = useCallback(async () => {
    if (!user) return;
    const nowIso = new Date().toISOString();
    try {
      const [walletRes, boostRes] = await Promise.all([
        supabase.from('wallets').select('*').eq('user_id', user.id).maybeSingle(),
        supabase.from('featured_boosts')
          .select('*')
          .eq('user_id', user.id)
          .gt('ends_at', nowIso)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      if (walletRes.data) setWallet(walletRes.data as WalletData);

      const boost = boostRes.data as FeaturedBoost | null;
      setActiveBoost(boost);
      if (boost) setTimeLeft(getTimeLeft(boost.ends_at));

      // Top 5 enchères actives
      const { data: topData } = await supabase
        .from('featured_boosts')
        .select('bid_amount, user_id')
        .gt('ends_at', nowIso)
        .order('bid_amount', { ascending: false })
        .limit(5);
      setTopBoosts((topData ?? []) as { bid_amount: number; user_id: string }[]);

      // Rang si boost actif
      if (boost) {
        const { count } = await supabase
          .from('featured_boosts')
          .select('*', { count: 'exact', head: true })
          .gt('ends_at', nowIso)
          .gt('bid_amount', boost.bid_amount);
        setUserRank((count ?? 0) + 1);
      }
    } catch (err) {
      logger.captureError('wallet_load', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { loadData(); }, [loadData]);

  // ─── Achat pack commission ────────────────────────────────────────────────────

  const buyCommissionPack = async (pack: typeof COMMISSION_PACKS[number]) => {
    if (!wallet || !user) return;
    const priceCents = pack.price * 100;

    if (wallet.balance < priceCents) {
      Alert.alert(tr('Solde insuffisant'), tr('Il vous faut {0}€.\nSolde : {1}', { 0: pack.price, 1: formatAmount(wallet.balance) }));
      return;
    }

    const isExclusive = wallet?.is_exclusive ?? false;
    const newRate = formatRate(computeCommissionRate(isExclusive, pack.id));
    const replacing = activePackOf(wallet) !== null;
    Alert.alert(
      tr('S\'abonner à {0} ?', { 0: pack.label }),
      tr('{0} € seront débités de votre portefeuille aujourd\'hui, puis chaque mois. Vos frais de service passeront à {1}. Résiliable à tout moment.', { 0: pack.price, 1: newRate })
        + (replacing ? '\n' + tr('Cet abonnement remplace votre pack actuel, sans remboursement.') : ''),
      [
        { text: tr('Annuler'), style: 'cancel' },
        {
          text: tr('Confirmer'),
          onPress: async () => {
            setBuyingCommissionPack(pack.id);
            const result = await callAction<{ new_rate: number }>('activate_commission_pack', { p_pack_id: pack.id });
            setBuyingCommissionPack(null);
            if (!result.ok) {
              Alert.alert(tr('Pack non activé'), result.message);
              return;
            }
            await loadData();
            await refreshProfile();
            Alert.alert(tr('Pack activé'), tr('{0} est actif. Frais : {1}.', { 0: pack.label, 1: formatRate(result.data.new_rate) }));
          },
        },
      ]
    );
  };

  // ─── Activation enchère ──────────────────────────────────────────────────────

  const handleBoost = async () => {
    if (!wallet || !user) return;

    const amount = Math.round(parseFloat((bidInput || '0').replace(',', '.')) * 100);
    if (amount < 100) {
      Alert.alert(tr('Montant minimum'), tr('Le montant minimum est de 1€.'));
      return;
    }
    if (amount > wallet.balance) {
      Alert.alert(tr('Solde insuffisant'), tr('Votre solde est de {0}.', { 0: formatAmount(wallet.balance) }));
      return;
    }

    const label = isMerchant ? tr('votre annonce') : tr('votre profil');

    Alert.alert(
      tr('Activer la mise en avant'),
      tr('{0} seront débités.\n{1} sera mis en avant pendant 24 heures.', { 0: formatAmount(amount), 1: label.charAt(0).toUpperCase() + label.slice(1) }),
      [
        { text: tr('Annuler'), style: 'cancel' },
        {
          text: tr('Confirmer — {0}', { 0: formatAmount(amount) }),
          onPress: async () => {
            setActivatingBoost(true);
            const result = await callAction<{ boost: FeaturedBoost }>('activate_boost', { p_amount: amount });
            if (!result.ok) {
              setActivatingBoost(false);
              Alert.alert(tr('Mise en avant non activée'), result.message);
              return;
            }
            setBidInput('');
            await loadData();
            const { count } = await supabase
              .from('featured_boosts')
              .select('*', { count: 'exact', head: true })
              .gt('ends_at', new Date().toISOString())
              .gt('bid_amount', amount);
            setActivatingBoost(false);
            Alert.alert(tr('Mise en avant activée'), tr('Vous êtes classé #{0}. Expire dans 24 heures.', { 0: (count ?? 0) + 1 }));
          },
        },
      ]
    );
  };

  // ─── Rendu ───────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
        <ActivityIndicator style={{ marginTop: 60 }} color={theme.accent} />
      </SafeAreaView>
    );
  }

  const activePackId = activePackOf(wallet);
  const isExclusive = wallet?.is_exclusive ?? false;
  const currentRate = formatRate(computeCommissionRate(isExclusive, activePackId));

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <BackHeader title={tr('Packs et mise en avant')} />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* ── Solde ── */}
        <View style={[styles.balanceCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.balanceLeft}>
            <View style={[styles.balanceIconBox, { backgroundColor: theme.accent + '18' }]}>
              <Wallet size={20} color={theme.accent} strokeWidth={2} />
            </View>
            <View>
              <Text style={[styles.balanceLabel, { color: theme.textMuted }]}>{tr('Solde disponible')}</Text>
              <Text style={[styles.balanceAmount, { color: theme.textPrimary }]}>{formatAmount(wallet?.balance ?? 0)}</Text>
            </View>
          </View>
          <View style={styles.balanceRight}>
            {(wallet?.pending_balance ?? 0) > 0 && (
              <View style={[styles.pendingBadge, { backgroundColor: theme.gold + '18', borderColor: theme.gold + '30' }]}>
                <Text style={[styles.pendingText, { color: theme.gold }]}>{tr('En séquestre : ')}{formatAmount(wallet?.pending_balance ?? 0)}</Text>
              </View>
            )}
            <View style={[styles.rateBadge, { backgroundColor: theme.success + '15', borderColor: theme.success + '30' }]}>
              <Text style={[styles.rateLabel, { color: theme.textMuted }]}>{tr('Frais actuels')}</Text>
              <Text style={[styles.rateValue, { color: theme.success }]}>{currentRate}</Text>
            </View>
          </View>
        </View>

        {/* ── Bouton crédit ── */}
        <TouchableOpacity
          style={[styles.depositBtn, { backgroundColor: theme.accent }]}
          onPress={() => { setDepositInput(''); setDepositModalVisible(true); }}
          activeOpacity={0.85}
        >
          <Plus size={17} color="#fff" strokeWidth={2.5} />
          <Text style={styles.depositBtnText}>{tr('Créditer mon portefeuille')}</Text>
        </TouchableOpacity>

        {/* ── Bouton retrait ── */}
        <TouchableOpacity
          style={[styles.withdrawBtn, { borderColor: theme.border, backgroundColor: theme.surface }]}
          onPress={() => { setWithdrawInput(''); setWithdrawModalVisible(true); }}
          activeOpacity={0.85}
        >
          <TrendingDown size={17} color={theme.textPrimary} strokeWidth={2.2} />
          <Text style={[styles.withdrawBtnText, { color: theme.textPrimary }]}>{tr('Retirer vers mon compte bancaire')}</Text>
        </TouchableOpacity>

        {/* ── Modal retrait ── */}
        <Modal
          visible={withdrawModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setWithdrawModalVisible(false)}
        >
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setWithdrawModalVisible(false)}>
            <TouchableOpacity activeOpacity={1} style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={[styles.modalHandle, { backgroundColor: theme.border }]} />
              <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>{tr('Retirer mes gains')}</Text>
              <Text style={[styles.modalSub, { color: theme.textSecondary }]}>
                {tr('Disponible : ')}{formatAmount(wallet?.balance ?? 0)} {tr(' · minimum 10 € · virement vers l\'IBAN de vos Données personnelles')}</Text>
              <View style={[styles.depositInputRow, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
                <Text style={[styles.depositSymbol, { color: theme.textMuted }]}>€</Text>
                <TextInput
                  style={[styles.depositInputField, { color: theme.textPrimary }]}
                  value={withdrawInput}
                  onChangeText={v => setWithdrawInput(v.replace(',', '.'))}
                  placeholder="0.00"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="decimal-pad"
                  maxLength={8}
                  autoFocus
                />
              </View>
              <TouchableOpacity onPress={() => setWithdrawInput(((wallet?.balance ?? 0) / 100).toFixed(2).replace('.', currentLanguage() === 'fr' ? ',' : '.'))} activeOpacity={0.75}>
                <Text style={[styles.modalSub, { color: theme.accent }]}>{tr('Tout retirer')}</Text>
              </TouchableOpacity>
              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalCancelBtn, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}
                  onPress={() => setWithdrawModalVisible(false)}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.modalCancelText, { color: theme.textSecondary }]}>{tr('Annuler')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalConfirmBtn, { backgroundColor: theme.accent }, (withdrawing || parseFloat(withdrawInput || '0') < 10) && styles.btnDisabled]}
                  onPress={handleWithdraw}
                  disabled={withdrawing || parseFloat(withdrawInput || '0') < 10}
                  activeOpacity={0.85}
                >
                  {withdrawing ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.modalConfirmText}>{tr('Demander le retrait')}</Text>}
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>

        {/* ── Modal crédit ── */}
        <Modal
          visible={depositModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setDepositModalVisible(false)}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setDepositModalVisible(false)}
          >
            <TouchableOpacity
              activeOpacity={1}
              style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <View style={[styles.modalHandle, { backgroundColor: theme.border }]} />

              <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>{tr('Créditer le portefeuille')}</Text>
              <Text style={[styles.modalSub, { color: theme.textSecondary }]}>
                {tr('Solde actuel : ')}{formatAmount(wallet?.balance ?? 0)}
              </Text>

              {/* Champ montant */}
              <View style={[styles.depositInputRow, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
                <Text style={[styles.depositSymbol, { color: theme.textMuted }]}>€</Text>
                <TextInput
                  style={[styles.depositInputField, { color: theme.textPrimary }]}
                  value={depositInput}
                  onChangeText={v => setDepositInput(v.replace(',', '.'))}
                  placeholder="0.00"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="decimal-pad"
                  maxLength={7}
                  autoFocus
                />
              </View>

              {/* Montants rapides */}
              <View style={styles.quickAmountsRow}>
                {QUICK_AMOUNTS.map(amt => (
                  <TouchableOpacity
                    key={amt}
                    style={[
                      styles.quickAmountBtn,
                      { backgroundColor: theme.surfaceSecondary, borderColor: theme.border },
                      depositInput === String(amt) && { backgroundColor: theme.accent + '25', borderColor: theme.accent },
                    ]}
                    onPress={() => setDepositInput(String(amt))}
                    activeOpacity={0.75}
                  >
                    <Text style={[
                      styles.quickAmountText,
                      { color: depositInput === String(amt) ? theme.accent : theme.textSecondary },
                    ]}>
                      {amt}€
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Boutons */}
              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalCancelBtn, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}
                  onPress={() => setDepositModalVisible(false)}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.modalCancelText, { color: theme.textSecondary }]}>{tr('Annuler')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.modalConfirmBtn,
                    { backgroundColor: theme.accent },
                    (depositing || !depositInput || parseFloat(depositInput || '0') < 1) && styles.btnDisabled,
                  ]}
                  onPress={handleStripePayment}
                  disabled={depositing || !depositInput || parseFloat(depositInput || '0') < 1}
                  activeOpacity={0.85}
                >
                  {depositing
                    ? <ActivityIndicator color="#fff" size="small" />
                    : <Text style={styles.modalConfirmText}>{tr('Payer')}</Text>
                  }
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>

        {/* ══════════════════════════════════════════════
            SECTION — PACKS DE RÉDUCTION (marques uniquement)
        ══════════════════════════════════════════════ */}
        {!isMerchant && (
          <>
            <View style={styles.sectionHeader}>
              <TrendingDown size={16} color={theme.accent} strokeWidth={2} />
              <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>{tr('Packs de réduction des frais')}</Text>
            </View>
            <Text style={[styles.sectionDesc, { color: theme.textSecondary }]}>
              {tr('Abonnement mensuel débité du portefeuille, résiliable à tout moment. Taux actuel : ')}{currentRate}.
            </Text>

            {COMMISSION_PACKS.map((pack, idx) => {
              const isActive = activePackId === pack.id;
              const isBuying = buyingCommissionPack === pack.id;
              const canAfford = (wallet?.balance ?? 0) >= pack.price * 100;
              const packRate = formatRate(computeCommissionRate(isExclusive, pack.id));
              const icon = PACK_ICONS[idx];

              return (
                <View
                  key={pack.id}
                  style={[
                    styles.commPackCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                    isActive && { borderColor: theme.accent + '60', backgroundColor: theme.accent + '08' },
                  ]}
                >
                  {isActive && (
                    <View style={[styles.activeCornerBadge, { backgroundColor: theme.accent }]}>
                      <CheckCircle size={12} color="#fff" strokeWidth={2.5} />
                    </View>
                  )}
                  <View style={styles.commPackHeader}>
                    <View style={[styles.commPackIconBox, { backgroundColor: theme.surfaceSecondary }]}>
                      <Text style={styles.commPackEmoji}>{icon}</Text>
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <View style={styles.packTitleRow}>
                        <Text style={[styles.packName, { color: theme.textPrimary }]}>{pack.label}</Text>
                        {isActive && (
                          <View style={[styles.activeBadge, { backgroundColor: theme.accent + '20', borderColor: theme.accent + '40' }]}>
                            <Text style={[styles.activeBadgeText, { color: theme.accent }]}>{tr('Actif')}</Text>
                          </View>
                        )}
                      </View>
                      <Text style={[styles.packDiscount, { color: theme.success }]}>{pack.displayDiscount} {tr(' sur les frais')}</Text>
                    </View>
                    <View style={styles.packRight}>
                      <View style={styles.packPriceRow}>
                        <Text style={[styles.packPrice, { color: theme.textPrimary }]}>{pack.price}€</Text>
                        <Text style={[styles.packPriceMonth, { color: theme.textMuted }]}> {tr(' / mois')}</Text>
                      </View>
                      <Text style={[styles.packPriceNote, { color: theme.textMuted }]}>{tr('Renouvelé chaque mois')}</Text>
                    </View>
                  </View>
                  <View style={[styles.divider, { backgroundColor: theme.border }]} />
                  <View style={styles.packRateRow}>
                    <CheckCircle size={14} color={theme.success} strokeWidth={2} />
                    <Text style={[styles.packRateText, { color: theme.textSecondary }]}>
                      {tr('Frais réduits à ')}<Text style={[styles.packRateValue, { color: theme.success }]}>{packRate}</Text>
                    </Text>
                  </View>
                  <View style={styles.packBoostRow}>
                    <Zap size={14} color={theme.gold} strokeWidth={2} />
                    <Text style={[styles.packBoostText, { color: theme.gold }]}>
                      {tr('✦ Mise en avant profil offerte — 1 mois')}</Text>
                  </View>
                  {isActive && wallet?.pack_expires_at && (
                    <PackSubscriptionStatus
                      packId={pack.id}
                      packLabel={pack.label}
                      expiresAt={wallet.pack_expires_at}
                      autoRenew={wallet.pack_auto_renew}
                      onChanged={async () => { await loadData(); await refreshProfile(); }}
                    />
                  )}
                  {!isActive && (
                    <TouchableOpacity
                      style={[
                        styles.buyBtn,
                        { backgroundColor: canAfford ? theme.accent : theme.surfaceSecondary },
                        isBuying && { opacity: 0.6 },
                      ]}
                      onPress={() => buyCommissionPack(pack)}
                      disabled={isBuying}
                      activeOpacity={0.8}
                    >
                      {isBuying
                        ? <ActivityIndicator size="small" color="#fff" />
                        : <Text style={[styles.buyBtnText, { color: canAfford ? theme.buttonText : theme.textMuted }]}>
                            {canAfford ? tr('S\'abonner') : tr('Solde insuffisant')}
                          </Text>
                      }
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
          </>
        )}

        {/* ══════════════════════════════════════════════
            SECTION — MISE EN AVANT (enchères libres 24h)
        ══════════════════════════════════════════════ */}
        <View style={{ marginTop: 28 }}>

          <View style={styles.sectionHeader}>
            <Zap size={16} color={theme.gold} strokeWidth={2} />
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>{tr('Mise en avant')}</Text>
            <View style={[styles.durationBadge, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
              <Clock size={11} color={theme.textMuted} strokeWidth={2} />
              <Text style={[styles.durationText, { color: theme.textMuted }]}>{tr('24h')}</Text>
            </View>
          </View>

          <Text style={[styles.sectionDesc, { color: theme.textSecondary }]}>
            {isMerchant
              ? tr('Choisissez votre enchère. Plus elle est élevée, plus votre annonce apparaît en haut pendant 24h.')
              : tr('Choisissez votre enchère. Plus elle est élevée, plus votre profil est visible pendant 24h.')}
          </Text>

          {/* Concurrence — barres */}
          {topBoosts.length > 0 && (
            <View style={[styles.competitionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.competitionTitle, { color: theme.textMuted }]}>
                {tr('Enchères actives en ce moment')}</Text>
              {topBoosts.map((b, i) => {
                const isMe = b.user_id === user?.id;
                const pct = topBoosts[0]?.bid_amount > 0
                  ? (b.bid_amount / topBoosts[0].bid_amount) * 100
                  : 0;
                return (
                  <View key={i} style={styles.competitionRow}>
                    <Text style={[styles.competitionRank, { color: isMe ? theme.accent : theme.textMuted }]}>
                      #{i + 1}
                    </Text>
                    <View style={[styles.barBg, { backgroundColor: theme.surfaceSecondary }]}>
                      <View style={[styles.barFill, {
                        width: `${pct}%` as any,
                        backgroundColor: isMe ? theme.accent : theme.gold,
                      }]} />
                    </View>
                    <Text style={[styles.competitionAmt, { color: isMe ? theme.accent : theme.textSecondary }]}>
                      {formatAmount(b.bid_amount)}{isMe ? tr(' (vous)') : ''}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}

          {/* Boost actif */}
          {activeBoost ? (
            <View style={[styles.activeBoostCard, { backgroundColor: theme.surface, borderColor: theme.gold }]}>

              {/* Rang */}
              <View style={[styles.rankRow, { backgroundColor: theme.gold + '15' }]}>
                <TrendingUp size={14} color={theme.gold} strokeWidth={2} />
                <Text style={[styles.rankText, { color: theme.gold }]}>
                  {tr('Classé ')}<Text style={{ fontWeight: '900' }}>#{userRank}</Text> {tr(' dans les mises en avant')}</Text>
              </View>

              {/* Montant */}
              <View style={styles.activeAmountRow}>
                <Text style={[styles.activeAmountLabel, { color: theme.textSecondary }]}>{tr('Enchère active')}</Text>
                <Text style={[styles.activeAmountValue, { color: theme.gold }]}>
                  {formatAmount(activeBoost.bid_amount)}
                </Text>
              </View>

              {/* Barre de progression */}
              <View style={{ gap: 6 }}>
                <View style={[styles.barBg, { backgroundColor: theme.surfaceSecondary, height: 8, borderRadius: 4 }]}>
                  <View style={[styles.barFill, {
                    width: `${getProgressPercent(activeBoost.ends_at)}%` as any,
                    backgroundColor: theme.gold,
                    height: 8,
                    borderRadius: 4,
                  }]} />
                </View>
                <View style={styles.timeRow}>
                  <Clock size={12} color={theme.textMuted} strokeWidth={2} />
                  <Text style={[styles.timeText, { color: theme.textMuted }]}>{timeLeft}</Text>
                  <Text style={[styles.timeExpiry, { color: theme.textMuted }]}>
                    {tr('Expire le ')}{new Date(activeBoost.ends_at).toLocaleString(locale(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </Text>
                </View>
              </View>
            </View>

          ) : (

            /* Formulaire nouvelle enchère */
            <View style={[styles.bidCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.bidLabel, { color: theme.textSecondary }]}>
                {tr('Votre enchère (montant libre, min. 1€)')}</Text>

              <View style={[styles.bidRow, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
                <Text style={[styles.bidSymbol, { color: theme.textMuted }]}>€</Text>
                <TextInput
                  style={[styles.bidInput, { color: theme.textPrimary }]}
                  value={bidInput}
                  onChangeText={v => setBidInput(v.replace(',', '.'))}
                  placeholder="0.00"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="decimal-pad"
                  maxLength={7}
                />
                <Text style={[styles.bidDuration, { color: theme.textMuted }]}>{tr('/ 24h')}</Text>
              </View>

              <Text style={[styles.balanceHint, { color: theme.textMuted }]}>
                {tr('Solde disponible : ')}{formatAmount(wallet?.balance ?? 0)}
              </Text>

              <TouchableOpacity
                style={[
                  styles.activateBtn,
                  { backgroundColor: theme.gold },
                  (activatingBoost || !bidInput || parseFloat(bidInput || '0') < 1) && styles.btnDisabled,
                ]}
                onPress={handleBoost}
                disabled={activatingBoost || !bidInput || parseFloat(bidInput || '0') < 1}
                activeOpacity={0.85}
              >
                {activatingBoost
                  ? <ActivityIndicator color="#fff" size="small" />
                  : <>
                      <Zap size={15} color="#fff" strokeWidth={2.5} />
                      <Text style={styles.activateBtnText}>{tr('Activer — 24h')}</Text>
                    </>
                }
              </TouchableOpacity>
            </View>
          )}
        </View>

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16 },

  // Balance card
  withdrawBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderWidth: 1, borderRadius: Radius.md, paddingVertical: 13, marginBottom: 28,
  },
  withdrawBtnText: { fontSize: 14, fontWeight: '600' },
  balanceCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderRadius: Radius.lg, padding: 18, marginBottom: 28, borderWidth: 1,
  },
  balanceLeft: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  balanceRight: { alignItems: 'flex-end', gap: 8 },
  balanceIconBox: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  balanceLabel: { fontSize: 12, fontWeight: '500', marginBottom: 3 },
  balanceAmount: { fontSize: 22, fontWeight: '800' },
  pendingBadge: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1 },
  pendingText: { fontSize: 11, fontWeight: '600' },
  rateBadge: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, alignItems: 'flex-end' },
  rateLabel: { fontSize: 10, fontWeight: '500' },
  rateValue: { fontSize: 14, fontWeight: '800' },

  // Section headers
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  sectionTitle: { fontSize: 15, fontWeight: '700', flex: 1 },
  sectionDesc: { fontSize: 13, lineHeight: 19, marginBottom: 14 },

  // Commission pack cards
  commPackCard: {
    borderRadius: Radius.lg, padding: 16, marginBottom: 12, borderWidth: 1.5, position: 'relative',
  },
  activeCornerBadge: {
    position: 'absolute', top: -8, right: -8,
    width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center',
  },
  commPackHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  commPackIconBox: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  commPackEmoji: { fontSize: 22 },
  packTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 3 },
  packName: { fontSize: 14, fontWeight: '700' },
  packDiscount: { fontSize: 13, fontWeight: '600' },
  packRight: { alignItems: 'flex-end', gap: 2 },
  packPriceRow: { flexDirection: 'row', alignItems: 'baseline' },
  packPrice: { fontSize: 16, fontWeight: '800' },
  packPriceMonth: { fontSize: 11, fontWeight: '600' },
  packPriceNote: { fontSize: 10 },
  divider: { height: 1, marginBottom: 12 },
  packRateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  packBoostRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  packBoostText: { fontSize: 13, fontWeight: '700' },
  packRateText: { fontSize: 13 },
  packRateValue: { fontWeight: '800' },
  buyBtn: { borderRadius: Radius.md, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  buyBtnText: { fontSize: 14, fontWeight: '700' },
  activeBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1 },
  activeBadgeText: { fontSize: 10, fontWeight: '700' },

  // Auction boost
  durationBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1 },
  durationText: { fontSize: 11, fontWeight: '700' },

  competitionCard: { borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, gap: 10 },
  competitionTitle: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  competitionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  competitionRank: { fontSize: 11, fontWeight: '700', width: 22 },
  barBg: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3 },
  competitionAmt: { fontSize: 11, fontWeight: '700', minWidth: 70, textAlign: 'right' },

  activeBoostCard: { borderRadius: 16, padding: 16, borderWidth: 2, gap: 12 },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, padding: 10 },
  rankText: { fontSize: 13, fontWeight: '600' },
  activeAmountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  activeAmountLabel: { fontSize: 13 },
  activeAmountValue: { fontSize: 20, fontWeight: '900' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timeText: { fontSize: 12, fontWeight: '600', flex: 1 },
  timeExpiry: { fontSize: 11 },

  bidCard: { borderRadius: 16, padding: 16, borderWidth: 1, gap: 10 },
  bidLabel: { fontSize: 12, fontWeight: '600' },
  bidRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 4, gap: 6 },
  bidSymbol: { fontSize: 22, fontWeight: '700' },
  bidInput: { flex: 1, fontSize: 28, fontWeight: '800', paddingVertical: 8 },
  bidDuration: { fontSize: 13, fontWeight: '600' },
  balanceHint: { fontSize: 11 },
  activateBtn: { borderRadius: 13, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  activateBtnText: { fontSize: 14, fontWeight: '800', color: '#fff' },
  btnDisabled: { opacity: 0.4 },

  // Deposit button
  depositBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, borderRadius: Radius.md, paddingVertical: 13, marginBottom: 10,
  },
  depositBtnText: { fontSize: 14, fontWeight: '700', color: '#fff' },

  // Deposit modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  modalSheet: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderWidth: 1, borderBottomWidth: 0,
    padding: 24, paddingBottom: 40, gap: 16,
  },
  modalHandle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 4 },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  modalSub: { fontSize: 13, marginTop: -8 },
  depositInputRow: {
    flexDirection: 'row', alignItems: 'center',
    borderRadius: 16, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 6, gap: 8,
  },
  depositSymbol: { fontSize: 26, fontWeight: '700' },
  depositInputField: { flex: 1, fontSize: 32, fontWeight: '800', paddingVertical: 8 },
  quickAmountsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  quickAmountBtn: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  quickAmountText: { fontSize: 13, fontWeight: '700' },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 4 },
  modalCancelBtn: { flex: 1, borderRadius: Radius.md, paddingVertical: 14, alignItems: 'center', borderWidth: 1 },
  modalCancelText: { fontSize: 14, fontWeight: '600' },
  modalConfirmBtn: { flex: 2, borderRadius: Radius.md, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  modalConfirmText: { fontSize: 14, fontWeight: '800', color: '#fff' },
});
