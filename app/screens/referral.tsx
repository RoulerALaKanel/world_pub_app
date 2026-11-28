import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  Share, Alert, ActivityIndicator, Clipboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Gift, Copy, Share2, Users, TrendingUp, CircleCheck as CheckCircle, Coins } from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { logger } from '../../src/lib/logger';
import { Radius, Space, FontSize } from '../../src/lib/theme';

import { tr, locale } from '../../src/i18n/tr';
interface RefereeRow {
  id: string;
  display_name: string;
  created_at: string;
  total_earned: number;
}

interface ReferralStats {
  total_referrals: number;
  active_referrals: number;
  total_earned: number;
  referees: RefereeRow[];
}

function formatPrice(cents: number) {
  return (cents / 100).toLocaleString(locale(), { style: 'currency', currency: 'EUR' });
}

export default function ReferralScreen() {
  const { theme, isDark } = useTheme();
  const { user } = useAuth();

  const [stats, setStats] = useState<ReferralStats>({
    total_referrals: 0,
    active_referrals: 0,
    total_earned: 0,
    referees: [],
  });
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [referralCode, setReferralCode] = useState('');

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data: profileData } = await supabase
        .from('profiles')
        .select('referral_code')
        .eq('id', user.id)
        .maybeSingle();

      let code = profileData?.referral_code as string | null;

      if (!code) {
        // Codes are generated server-side (profiles.referral_code is protected)
        const { data: generated } = await supabase.rpc('ensure_referral_code');
        code = (generated as string | null) ?? null;
      }

      setReferralCode(code ?? "");

      const { data: referralsData } = await supabase
        .from('referrals')
        .select('id, status, total_earned, created_at, referred:profiles!referrals_referred_id_fkey(id, display_name)')
        .eq('referrer_id', user.id)
        .order('created_at', { ascending: false });

      const rows = (referralsData ?? []) as any[];
      const totalEarned = rows.reduce((sum: number, r: any) => sum + (r.total_earned ?? 0), 0);

      setStats({
        total_referrals: rows.length,
        active_referrals: rows.filter((r: any) => r.status === 'active').length,
        total_earned: totalEarned,
        referees: rows.map((r: any) => ({
          id: r.referred?.id ?? r.id,
          display_name: r.referred?.display_name ?? tr('Utilisateur'),
          created_at: r.created_at,
          total_earned: r.total_earned ?? 0,
        })),
      });
    } catch (err) {
      logger.captureError('referral_load', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { loadData(); }, [loadData]);

  const copyCode = async () => {
    try {
      Clipboard.setString(referralCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      Alert.alert(tr('Erreur'), tr('Impossible de copier le code.'));
    }
  };

  const shareCode = async () => {
    try {
      await Share.share({
        message: tr('Rejoins-moi sur World Pub, la marketplace qui connecte influenceurs et marques !\n\nUtilise mon code de parrainage : {0}', { 0: referralCode }),
        title: tr('Rejoins World Pub'),
      });
    } catch (err) {
      logger.captureError('referral_share', err);
    }
  };

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <BackHeader title={tr('Parrainage')} />

        {loading ? (
          <ActivityIndicator style={{ marginTop: 60 }} color={theme.accent} />
        ) : (
          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
          >
            {/* ── Hero card ── */}
            <View style={[styles.heroCard, { backgroundColor: theme.accent }]}>
              <View style={styles.heroTop}>
                <Gift size={22} color="#fff" strokeWidth={2} />
                <Text style={styles.heroTitle}>{tr('Votre code de parrainage')}</Text>
              </View>
              <Text style={styles.heroDesc}>
                {tr('Partagez votre code. Pour chaque filleul actif, vous recevez')}{' '}
                <Text style={{ fontWeight: '900' }}>{tr('10% de leurs commissions')}</Text> {tr(' générées sur World Pub.')}</Text>

              <View style={[styles.codeBox, { backgroundColor: theme.background }]}>
                <Text style={[styles.codeText, { color: theme.textPrimary }]}>{referralCode}</Text>
                <TouchableOpacity
                  style={[styles.copyBtn, { backgroundColor: theme.accentLight }]}
                  onPress={copyCode}
                  activeOpacity={0.75}
                >
                  {copied
                    ? <CheckCircle size={18} color={theme.accent} strokeWidth={2.5} />
                    : <Copy size={18} color={theme.accent} strokeWidth={2} />
                  }
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={[styles.shareBtn, { backgroundColor: 'rgba(255,255,255,0.15)' }]}
                onPress={shareCode}
                activeOpacity={0.8}
              >
                <Share2 size={16} color="#fff" strokeWidth={2} />
                <Text style={styles.shareBtnText}>{tr('Partager mon code')}</Text>
              </TouchableOpacity>
            </View>

            {/* ── Stats ── */}
            <View style={styles.statsRow}>
              <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Users size={16} color={theme.accent} strokeWidth={2} />
                <Text style={[styles.statValue, { color: theme.textPrimary }]}>{stats.total_referrals}</Text>
                <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{tr('Filleuls')}</Text>
              </View>
              <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <TrendingUp size={16} color={theme.success} strokeWidth={2} />
                <Text style={[styles.statValue, { color: theme.textPrimary }]}>{stats.active_referrals}</Text>
                <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{tr('Actifs')}</Text>
              </View>
              <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Coins size={16} color={theme.gold} strokeWidth={2} />
                <Text style={[styles.statValue, { color: theme.gold }]}>{formatPrice(stats.total_earned)}</Text>
                <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{tr('Gains')}</Text>
              </View>
            </View>

            {/* ── Comment ça marche ── */}
            <View style={[styles.howCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.howTitle, { color: theme.textPrimary }]}>{tr('Comment ça marche ?')}</Text>
              {[
                tr('Partagez votre code unique à vos contacts'),
                tr('Ils s\'inscrivent sur World Pub avec votre code'),
                tr('À chaque transaction de votre filleul, vous recevez 10% de sa commission directement sur votre portefeuille'),
              ].map((text, i) => (
                <View key={i} style={styles.howRow}>
                  <View style={[styles.howStep, { backgroundColor: theme.accentLight }]}>
                    <Text style={[styles.howStepText, { color: theme.accent }]}>{i + 1}</Text>
                  </View>
                  <Text style={[styles.howText, { color: theme.textSecondary }]}>{text}</Text>
                </View>
              ))}
            </View>

            {/* ── Liste des filleuls ── */}
            {stats.referees.length > 0 ? (
              <View>
                <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                  {tr('Mes filleuls (')}{stats.total_referrals})
                </Text>
                {stats.referees.map(referee => (
                  <View
                    key={referee.id}
                    style={[styles.refereeCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
                  >
                    <View style={[styles.refereeAvatar, { backgroundColor: theme.accentLight }]}>
                      <Text style={[styles.refereeInitial, { color: theme.accent }]}>
                        {referee.display_name.slice(0, 2).toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.flex}>
                      <Text style={[styles.refereeName, { color: theme.textPrimary }]}>
                        {referee.display_name}
                      </Text>
                      <Text style={[styles.refereeDate, { color: theme.textMuted }]}>
                        {tr('Parrainé le ')}{new Date(referee.created_at).toLocaleDateString(locale())}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[styles.refereeEarned, { color: theme.gold }]}>
                        +{formatPrice(referee.total_earned)}
                      </Text>
                      <Text style={[styles.refereeEarnedLabel, { color: theme.textMuted }]}>{tr('générés')}</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Users size={32} color={theme.textMuted} strokeWidth={1.5} />
                <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
                  {tr('Aucun filleul pour l\'instant')}</Text>
                <Text style={[styles.emptyDesc, { color: theme.textSecondary }]}>
                  {tr('Partagez votre code pour commencer à gagner des revenus passifs.')}</Text>
                <TouchableOpacity
                  style={[styles.emptyShareBtn, { backgroundColor: theme.accent }]}
                  onPress={shareCode}
                  activeOpacity={0.8}
                >
                  <Share2 size={14} color={theme.buttonText} strokeWidth={2} />
                  <Text style={[styles.emptyShareText, { color: theme.buttonText }]}>{tr('Partager maintenant')}</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { padding: Space.md, gap: Space.md, paddingBottom: 60 },

  heroCard: { borderRadius: 20, padding: 20, gap: 14 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroTitle: { fontSize: 17, fontWeight: '800', color: '#fff' },
  heroDesc: { fontSize: 13, color: 'rgba(255,255,255,0.85)', lineHeight: 19 },
  codeBox: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderRadius: 14, paddingHorizontal: 18, paddingVertical: 14,
  },
  codeText: { fontSize: 22, fontWeight: '900', letterSpacing: 4 },
  copyBtn: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  shareBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, borderRadius: 13, paddingVertical: 13,
  },
  shareBtnText: { fontSize: 14, fontWeight: '700', color: '#fff' },

  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: { flex: 1, borderRadius: 14, padding: 14, alignItems: 'center', gap: 6, borderWidth: 1 },
  statValue: { fontSize: 18, fontWeight: '800' },
  statLabel: { fontSize: 11, fontWeight: '500' },

  howCard: { borderRadius: 16, padding: 16, gap: 14, borderWidth: 1 },
  howTitle: { fontSize: 14, fontWeight: '800', marginBottom: 4 },
  howRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  howStep: {
    width: 26, height: 26, borderRadius: 8,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  howStepText: { fontSize: 12, fontWeight: '800' },
  howText: { flex: 1, fontSize: 13, lineHeight: 18 },

  sectionTitle: { fontSize: FontSize.md, fontWeight: '800', marginBottom: 10 },
  refereeCard: {
    flexDirection: 'row', alignItems: 'center',
    borderRadius: 14, padding: 13, marginBottom: 8, borderWidth: 1, gap: 12,
  },
  refereeAvatar: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  refereeInitial: { fontSize: 14, fontWeight: '800' },
  refereeName: { fontSize: 13, fontWeight: '700' },
  refereeDate: { fontSize: 11, marginTop: 2 },
  refereeEarned: { fontSize: 13, fontWeight: '800' },
  refereeEarnedLabel: { fontSize: 10, marginTop: 1 },

  emptyCard: { borderRadius: 16, padding: 24, alignItems: 'center', gap: 10, borderWidth: 1 },
  emptyTitle: { fontSize: 15, fontWeight: '700' },
  emptyDesc: { fontSize: 13, textAlign: 'center', lineHeight: 18 },
  emptyShareBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10, marginTop: 4,
  },
  emptyShareText: { fontSize: 13, fontWeight: '700' },
});
