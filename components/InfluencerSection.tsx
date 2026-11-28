import React, { memo, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../src/theme/ThemeContext';
import { InfluencerCard, InfluencerCardData } from './InfluencerCard';
import { SkeletonCard } from './SkeletonCard';

import { tr } from '../src/i18n/tr';
interface Props {
  title: string;
  subtitle?: string;
  data: InfluencerCardData[];
  loading?: boolean;
  onSeeAll?: () => void;
  maxNetworks?: number;
}

function InfluencerSectionComponent({ title, subtitle, data, loading, onSeeAll, maxNetworks = 2 }: Props) {
  const { theme } = useTheme();

  const renderItem = useCallback(({ item, index }: { item: InfluencerCardData; index: number }) => (
    <InfluencerCard item={item} index={index} maxNetworks={maxNetworks} />
  ), [maxNetworks]);

  const keyExtractor = useCallback((item: InfluencerCardData) => item.id, []);

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <Text style={[styles.title, { color: theme.textPrimary }]}>{title}</Text>
          {subtitle && <Text style={[styles.subtitle, { color: theme.textSecondary }]}>{subtitle}</Text>}
        </View>
        {onSeeAll && (
          <TouchableOpacity onPress={onSeeAll} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={[styles.seeAll, { color: theme.accent }]}>{tr('Voir tout')}</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.skeletonRow}>
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </View>
      ) : (
        <FlatList
          data={data}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          removeClippedSubviews
          maxToRenderPerBatch={5}
          initialNumToRender={4}
          windowSize={3}
        />
      )}
    </View>
  );
}

export const InfluencerSection = memo(InfluencerSectionComponent);

const styles = StyleSheet.create({
  container: { marginBottom: 24 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingHorizontal: 16, marginBottom: 14 },
  titleWrap: { flex: 1 },
  title: { fontSize: 18, fontWeight: '700' },
  subtitle: { fontSize: 12, marginTop: 2 },
  seeAll: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  listContent: { paddingHorizontal: 16, gap: 12 },
  skeletonRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 16 },
});
