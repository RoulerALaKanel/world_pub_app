import { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Star, TrendingUp, Crown, Award } from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';
import { supabase } from '../../src/lib/supabase';
import { logger } from '../../src/lib/logger';
import type { Theme } from '../../src/theme/tokens';

import { useBlockedIds } from '../../src/lib/safety';
import { tr } from '../../src/i18n/tr';
interface RankedUser {
  id: string;
  display_name: string;
  role: 'influencer' | 'merchant';
  average_rating: number;
  review_count: number;
  rank: number;
}

function RankBadge({ rank, theme }: { rank: number; theme: Theme }) {
  if (rank === 1) return <Crown size={14} color="#F5A623" strokeWidth={2.5} />;
  if (rank === 2) return <Award size={14} color="#AAAAAA" strokeWidth={2.5} />;
  if (rank === 3) return <Award size={14} color="#CD7F32" strokeWidth={2.5} />;
  return <Text style={[styles.rankNumber, { color: theme.textMuted }]}>#{rank}</Text>;
}

function RankingColumn({
  title,
  users,
  loading,
  theme,
}: {
  title: string;
  users: RankedUser[];
  loading: boolean;
  theme: Theme;
}) {
  return (
    <View style={[styles.column, { borderColor: theme.border }]}>
      <View style={[styles.columnHeader, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <TrendingUp size={13} color={theme.accent} strokeWidth={2} />
        <Text style={[styles.columnTitle, { color: theme.textPrimary }]}>{title}</Text>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={theme.accent} size="small" />
        </View>
      ) : users.length === 0 ? (
        <View style={styles.centerBox}>
          <Text style={[styles.emptyText, { color: theme.textMuted }]}>{tr('Aucun résultat')}</Text>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false}>
          {users.map((user, index) => (
            <View
              key={user.id}
              style={[
                styles.userRow,
                { borderBottomColor: theme.border },
                index === 0 && { backgroundColor: theme.accentLight },
              ]}
            >
              <View style={styles.rankBadgeWrap}>
                <RankBadge rank={user.rank} theme={theme} />
              </View>

              <View style={[styles.avatar, {
                backgroundColor: user.rank <= 3 ? theme.accentLight : theme.surface,
              }]}>
                <Text style={[styles.avatarText, { color: theme.accent }]}>
                  {user.display_name?.slice(0, 2).toUpperCase() ?? '??'}
                </Text>
              </View>

              <View style={styles.userInfo}>
                <Text style={[styles.userName, { color: theme.textPrimary }]} numberOfLines={1}>
                  {user.display_name}
                </Text>
                <View style={styles.ratingRow}>
                  <Star size={10} color="#F5A623" strokeWidth={0} fill="#F5A623" />
                  <Text style={[styles.ratingText, { color: theme.textSecondary }]}>
                    {user.average_rating.toFixed(1)}
                  </Text>
                  <Text style={[styles.reviewCount, { color: theme.textMuted }]}>
                    ({user.review_count})
                  </Text>
                </View>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

export default function RankingScreen() {
  const blockedIds = useBlockedIds();
  const { theme } = useTheme();
  const [influencers, setInfluencers] = useState<RankedUser[]>([]);
  const [merchants, setMerchants] = useState<RankedUser[]>([]);
  const [loading, setLoading] = useState(true);

  const loadRankings = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select(`
          id, display_name, role,
          reviews:reviews!reviews_reviewed_id_fkey(rating)
        `)
        .eq('onboarding_completed', true)
        .in('role', ['influencer', 'merchant']);

      if (error) throw error;
      if (!data) return;

      const withRatings = data.map((p: any) => {
        const ratings: number[] = (p.reviews ?? [])
          .map((r: any) => r.rating)
          .filter((v: any): v is number => typeof v === 'number');
        const average = ratings.length > 0
          ? ratings.reduce((a, b) => a + b, 0) / ratings.length
          : 0;
        return {
          id: p.id,
          display_name: p.display_name ?? tr('Utilisateur'),
          role: p.role as 'influencer' | 'merchant',
          average_rating: Math.round(average * 10) / 10,
          review_count: ratings.length,
          rank: 0,
        };
      });

      const sortFn = (a: RankedUser, b: RankedUser) =>
        b.average_rating - a.average_rating || b.review_count - a.review_count;

      setInfluencers(
        withRatings.filter(u => u.role === 'influencer').sort(sortFn).map((u, i) => ({ ...u, rank: i + 1 }))
      );
      setMerchants(
        withRatings.filter(u => u.role === 'merchant').sort(sortFn).map((u, i) => ({ ...u, rank: i + 1 }))
      );
    } catch (err) {
      logger.captureError('ranking_load', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadRankings(); }, [loadRankings]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="auto" />
      <BackHeader title={tr('Classement')} />

      <View style={[styles.subHeader, { borderBottomColor: theme.border }]}>
        <Star size={12} color="#F5A623" strokeWidth={0} fill="#F5A623" />
        <Text style={[styles.subHeaderText, { color: theme.textSecondary }]}>
          {tr('Classement basé sur les notes des utilisateurs')}</Text>
      </View>

      <View style={styles.columnsContainer}>
        <RankingColumn title={tr('Influenceurs')} users={influencers.filter((u) => !blockedIds.has(u.id))} loading={loading} theme={theme} />
        <View style={[styles.separator, { backgroundColor: theme.border }]} />
        <RankingColumn title={tr('Marques')} users={merchants.filter((u) => !blockedIds.has(u.id))} loading={loading} theme={theme} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  subHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 16, paddingVertical: 10,
    borderBottomWidth: 1,
  },
  subHeaderText: { fontSize: 12, fontWeight: '500' },

  columnsContainer: { flex: 1, flexDirection: 'row' },

  column: { flex: 1 },

  columnHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 12,
    borderBottomWidth: 1,
  },
  columnTitle: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },

  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyText: { fontSize: 12, textAlign: 'center' },

  userRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 10, paddingVertical: 10,
    borderBottomWidth: 1, gap: 8,
  },

  rankBadgeWrap: { width: 20, alignItems: 'center', justifyContent: 'center' },
  rankNumber: { fontSize: 11, fontWeight: '700' },

  avatar: {
    width: 32, height: 32, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  avatarText: { fontSize: 11, fontWeight: '800' },

  userInfo: { flex: 1, gap: 2 },
  userName: { fontSize: 12, fontWeight: '700' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { fontSize: 11, fontWeight: '600' },
  reviewCount: { fontSize: 10 },

  separator: { width: 1 },
});
