import React, { memo, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Animated } from 'react-native';
import { Star, Check } from 'lucide-react-native';
import { useTheme } from '../src/theme/ThemeContext';
import { Radius } from '../src/lib/theme';
import { SeedBrand } from '../src/data/seedData';

import { tr } from '../src/i18n/tr';
interface BrandCardProps {
  brand: SeedBrand;
  onPress?: () => void;
}

export const BrandCard = memo(function BrandCard({ brand, onPress }: BrandCardProps) {
  const { theme } = useTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const onPressIn = () => Animated.spring(scale, { toValue: 0.97, useNativeDriver: true }).start();
  const onPressOut = () => Animated.spring(scale, { toValue: 1, useNativeDriver: true }).start();

  return (
    <Animated.View style={[styles.card, { transform: [{ scale }], backgroundColor: theme.surface, borderColor: theme.border }]}>
      <TouchableOpacity activeOpacity={1} onPressIn={onPressIn} onPressOut={onPressOut} onPress={onPress}>
        <View style={styles.coverWrap}>
          <Image source={{ uri: brand.cover }} style={styles.cover} resizeMode="cover" />
          <View style={[styles.sectorBadge, { backgroundColor: theme.accentEnd + 'CC' }]}>
            <Text style={styles.sectorBadgeText} numberOfLines={1}>{brand.sector.split(' · ')[0]}</Text>
          </View>
        </View>

        <View style={styles.body}>
          <Image source={{ uri: brand.avatar }} style={[styles.logo, { borderColor: theme.border, backgroundColor: theme.imagePlaceholder }]} resizeMode="cover" />
          <View style={styles.info}>
            <View style={styles.nameRow}>
              <Text style={[styles.name, { color: theme.textPrimary }]} numberOfLines={1}>{brand.name}</Text>
              {brand.is_verified && (
                <View style={[styles.verifiedBadge, { backgroundColor: theme.accent }]}>
                  <Check size={9} color="#fff" strokeWidth={3} />
                </View>
              )}
            </View>
            <Text style={[styles.sector, { color: theme.accentEnd }]} numberOfLines={1}>{brand.sector}</Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.stat}>
            <Text style={[styles.statValue, { color: theme.textPrimary }]}>{brand.campaigns_count}</Text>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{tr('Campagnes')}</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
          <View style={styles.stat}>
            <View style={styles.ratingRow}>
              <Star size={10} color={theme.accentEnd} fill={theme.accentEnd} strokeWidth={0} />
              <Text style={[styles.statValue, { color: theme.textPrimary }]}>{brand.rating.toFixed(1)}</Text>
            </View>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{tr('Note')}</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
          <View style={styles.stat}>
            <Text style={[styles.statValue, { color: theme.textPrimary }]} numberOfLines={1}>{brand.budget_range.split(' - ')[0]}</Text>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{tr('Budget min')}</Text>
          </View>
        </View>

        <TouchableOpacity style={[styles.ctaBtn, { backgroundColor: theme.accent }]} onPress={onPress} activeOpacity={0.85}>
          <Text style={[styles.ctaBtnText, { color: theme.buttonText }]}>{tr('Voir les offres')}</Text>
        </TouchableOpacity>
      </TouchableOpacity>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 16,
  },
  coverWrap: { height: 100, position: 'relative' },
  cover: { width: '100%', height: '100%' },
  sectorBadge: {
    position: 'absolute', top: 8, right: 8,
    borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3,
  },
  sectorBadgeText: { fontSize: 10, color: '#fff', fontWeight: '700' },
  body: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4 },
  logo: { width: 44, height: 44, borderRadius: 12, borderWidth: 2 },
  info: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { fontSize: 14, fontWeight: '700', flex: 1 },
  verifiedBadge: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  sector: { fontSize: 11, fontWeight: '600' },
  statsRow: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statDivider: { width: 1, marginVertical: 4 },
  statValue: { fontSize: 13, fontWeight: '700' },
  statLabel: { fontSize: 10 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ctaBtn: {
    margin: 12, marginTop: 4,
    paddingVertical: 10, borderRadius: 10, alignItems: 'center',
  },
  ctaBtnText: { fontSize: 13, fontWeight: '700' },
});
