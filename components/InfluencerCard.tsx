import React, { memo, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Animated, Image,
} from 'react-native';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useTheme } from '../src/theme/ThemeContext';
import { Radius } from '../src/lib/theme';
import { PLATFORM_CONFIG, formatFollowers, computeTotalFollowers, Platform } from '../src/utils/platformConfig';

import { Avatar } from '../src/components/Avatar';
import { tr } from '../src/i18n/tr';
export interface SocialAccount {
  platform: Platform;
  followers: number;
}

export interface InfluencerCardData {
  id: string;
  display_name: string;
  niche?: string;
  avatar_url?: string;
  cover_url?: string;
  total_followers?: number;
  avg_engagement_rate?: number;
  influencer_score?: number;
  is_identity_verified?: boolean;
  verified_platform?: string;
  service_count?: number;
  average_rating?: number;
  review_count?: number;
  social_accounts?: SocialAccount[];
}

const PLATFORM_ICONS: Record<string, string> = {
  instagram: '📸', tiktok: '🎵', youtube: '▶', twitch: '🎮', snapchat: '👻', kick: '🟢',
};

function fmtNum(n: number) {
  if (!n) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

interface Props {
  item: InfluencerCardData;
  index?: number;
  maxNetworks?: number;
}

function InfluencerCardComponent({ item, index = 0, maxNetworks = 3 }: Props) {
  const { theme } = useTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const onPressIn = () => {
    Animated.spring(scale, { toValue: 0.97, useNativeDriver: true, speed: 20, bounciness: 0 }).start();
  };
  const onPressOut = () => {
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 4 }).start();
  };

  const rating = item.review_count ? `${Number(item.average_rating).toFixed(1)}★` : '–';
  const serviceCount = item.service_count ?? 0;

  const hasSocialAccounts = item.social_accounts && item.social_accounts.length > 0;
  const displayedAccounts = hasSocialAccounts ? item.social_accounts!.slice(0, maxNetworks) : [];
  const extraCount = hasSocialAccounts ? Math.max(0, item.social_accounts!.length - maxNetworks) : 0;

  const handlePress = () => {
    router.push({ pathname: '/(tabs)/public-profile', params: { id: item.id } } as any);
  };

  return (
    <Animated.View style={[styles.card, { transform: [{ scale }], backgroundColor: theme.surface, borderColor: theme.border }]}>
      <TouchableOpacity
        activeOpacity={1}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={handlePress}
        style={styles.inner}
      >
        {/* Cover image */}
        <View style={[styles.coverWrap, { backgroundColor: theme.imagePlaceholder }]}>
          {item.cover_url
            ? <Image source={{ uri: item.cover_url }} style={styles.cover} resizeMode="cover" />
            : null}
          <View style={[styles.coverGradient, { backgroundColor: theme.surface }]} />

          {item.is_identity_verified && item.verified_platform && (
            <View style={styles.platformBadge}>
              <Text style={{ fontSize: 13 }}>{PLATFORM_ICONS[item.verified_platform] || '✓'}</Text>
            </View>
          )}

          <View style={styles.avatarWrap}>
            <Avatar uri={item.avatar_url} name={item.display_name} style={[styles.avatar, { borderColor: theme.surface }]} />
            {item.is_identity_verified && (
              <View style={[styles.verifiedDot, { backgroundColor: theme.accent, borderColor: theme.surface }]}>
                <Check size={9} color="#fff" strokeWidth={3} />
              </View>
            )}
          </View>
        </View>

        {/* Info block */}
        <View style={styles.info}>
          <Text style={[styles.name, { color: theme.textPrimary }]} numberOfLines={1}>{item.display_name}</Text>
          <Text style={[styles.niche, { color: theme.textSecondary }]} numberOfLines={1}>{item.niche || tr('Créateur de contenu')}</Text>

          {hasSocialAccounts ? (
            <View style={[styles.networksContainer, { borderTopColor: theme.border }]}>
              {displayedAccounts.map((account) => {
                const config = PLATFORM_CONFIG[account.platform];
                if (!config) return null;
                return (
                  <View key={account.platform} style={styles.networkRow}>
                    <View style={styles.networkLeft}>
                      <View style={[styles.platformBadgeInline, { backgroundColor: config.bgColor, borderColor: config.borderColor }]}>
                        <View style={[styles.platformBadgeIcon, { backgroundColor: config.color }]} />
                        <Text style={[styles.platformName, { color: config.color }]}>{config.label}</Text>
                      </View>
                    </View>
                    <Text style={[styles.followerCount, { color: theme.textPrimary }]}>
                      {formatFollowers(account.followers)}
                    </Text>
                  </View>
                );
              })}
              {extraCount > 0 && (
                <Text style={[styles.moreNetworks, { color: theme.textMuted }]}>+{extraCount} {tr(' autre')}{extraCount > 1 ? 's' : ''}</Text>
              )}
              {(() => {
                const total = computeTotalFollowers(item.social_accounts ?? []);
                if (total <= 0) return null;
                return (
                  <View style={[styles.totalRow, { borderTopColor: theme.border }]}>
                    <Text style={[styles.totalCount, { color: theme.textPrimary }]}>{formatFollowers(total)}</Text>
                    <Text style={[styles.totalLabel, { color: theme.textSecondary }]}> {tr(' abonnés au total')}</Text>
                  </View>
                );
              })()}
            </View>
          ) : (
            <View style={styles.statsRow}>
              <View style={styles.statCol}>
                <Text style={[styles.statVal, { color: theme.textPrimary }]}>{fmtNum(item.total_followers || 0)}</Text>
                <Text style={[styles.statLbl, { color: theme.textSecondary }]}>{tr('abonnés')}</Text>
              </View>
              <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
              <View style={styles.statCol}>
                <Text style={[styles.statVal, { color: theme.textPrimary }]}>{rating}</Text>
                <Text style={[styles.statLbl, { color: theme.textSecondary }]}>{tr('note')}</Text>
              </View>
              <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
              <View style={styles.statCol}>
                <Text style={[styles.statVal, { color: theme.textPrimary }]}>{serviceCount}</Text>
                <Text style={[styles.statLbl, { color: theme.textSecondary }]}>{tr('services')}</Text>
              </View>
            </View>
          )}

          <View style={[styles.sep, { backgroundColor: theme.border }]} />

          <View style={[styles.ctaBtn, { backgroundColor: theme.accent }]}>
            <Text style={[styles.ctaText, { color: theme.buttonText }]}>{tr('Voir le profil')}</Text>
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

export const InfluencerCard = memo(InfluencerCardComponent);

const styles = StyleSheet.create({
  card: {
    width: 160,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  inner: { flex: 1 },
  coverWrap: { height: 100, position: 'relative' },
  cover: { width: '100%', height: '100%' },
  coverGradient: {
    position: 'absolute', bottom: 0, left: 0, right: 0, height: 50,
    opacity: 0.6,
  },
  platformBadge: {
    position: 'absolute', top: 8, left: 8,
    backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 6, padding: 4,
  },
  avatarWrap: {
    position: 'absolute', bottom: -28, alignSelf: 'center',
    left: 0, right: 0, alignItems: 'center',
    zIndex: 10,
  },
  avatar: {
    width: 56, height: 56, borderRadius: 28,
    borderWidth: 3,
  },
  verifiedDot: {
    position: 'absolute', bottom: 0, right: '50%',
    transform: [{ translateX: 20 }],
    width: 18, height: 18, borderRadius: 9,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2,
  },
  info: { paddingTop: 36, paddingHorizontal: 10, paddingBottom: 12 },
  name: { fontSize: 14, fontWeight: '700', textAlign: 'center' },
  niche: { fontSize: 11, textAlign: 'center', marginTop: 2 },

  // Social networks block
  networksContainer: {
    borderTopWidth: 0.5,
    paddingTop: 8,
    marginTop: 8,
    marginBottom: 2,
    gap: 5,
  },
  networkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  networkLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  platformBadgeInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  platformBadgeIcon: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  platformName: {
    fontSize: 10,
    fontWeight: '600',
  },
  followerCount: {
    fontSize: 11,
    fontWeight: '700',
  },
  moreNetworks: {
    fontSize: 10,
    textAlign: 'right',
    marginTop: 2,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 0.5,
    marginTop: 6,
    paddingTop: 5,
  },
  totalCount: { fontSize: 11, fontWeight: '800' },
  totalLabel: { fontSize: 10 },

  // Fallback stats block
  statsRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  statCol: { flex: 1, alignItems: 'center' },
  statVal: { fontSize: 13, fontWeight: '700' },
  statLbl: { fontSize: 10, marginTop: 1 },
  statDivider: { width: 1, height: 24 },

  sep: { height: 1, marginVertical: 10 },
  ctaBtn: {
    height: 34, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  ctaText: { fontSize: 12, fontWeight: '600' },
});
