import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { supabase } from '../../src/lib/supabase';
import { Profile, CATEGORY_LABELS } from '../../src/lib/database.types';
import { Radius } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';
import { AdTypeKey, adTypesOf, priceStats, PriceStats } from '../../src/lib/annonces';
import { PUB_TYPES, adTypeInfo } from '../../src/lib/adTypes';

import { tr } from '../../src/i18n/tr';
import { shortEuros } from '../../src/lib/money';

interface Listing { id: string; user_id: string; title: string; category: string; price: number; profile?: Profile }

export default function BenchmarkScreen() {
  const { theme } = useTheme();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'service' | 'list'>('service');

  // The prices of the listings influencers actually put on sale
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('annonces').select('id,user_id,title,category,price')
        .eq('status', 'active').gt('price', 0).in('price_type', ['fixe', 'fixed', 'a_partir_de']);
      if (!data?.length) { setLoading(false); return; }
      const ids = [...new Set(data.map(a => a.user_id))];
      const { data: profiles } = await supabase.from('profiles').select('id,display_name,niche,influencer_category').in('id', ids);
      const pm: Record<string, Profile> = {};
      (profiles || []).forEach(p => { pm[p.id] = p as Profile; });
      setListings(data.map(a => ({ ...a, profile: pm[a.user_id] })));
      setLoading(false);
    })();
  }, []);

  // A listing with several ad types counts in each of them
  const benchmarks = PUB_TYPES.map(t => {
    const stats = priceStats(listings.filter(l => adTypesOf(l.category).includes(t.value)).map(l => l.price));
    return stats && { type: t.value as AdTypeKey, ...stats };
  }).filter((b): b is PriceStats & { type: AdTypeKey } => !!b);

  const maxMedian = Math.max(...benchmarks.map(b => b.median), 1);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Benchmark')} />

      <View style={[styles.tabs, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {[{ key: 'service', label: tr('Par service') }, { key: 'list', label: tr('Liste') }].map(t => (
          <TouchableOpacity key={t.key} style={[styles.tab, view === t.key && [styles.tabActive, { backgroundColor: theme.accent, shadowColor: theme.accent }]]} onPress={() => setView(t.key as any)}>
            <Text style={[styles.tabText, { color: theme.textSecondary }, view === t.key && styles.tabTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} /> : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {listings.length === 0 && (
            <Text style={[styles.listSub, { color: theme.textMuted, textAlign: 'center', marginTop: 40 }]}>
              {tr('Pas encore d\'annonce avec un prix : le benchmark apparaîtra dès que des services seront en vente.')}
            </Text>
          )}
          {view === 'service' && [...benchmarks].sort((a, b) => b.median - a.median).map(b => {
            const st = adTypeInfo(b.type);
            const pct = (b.median / maxMedian) * 100;
            return (
              <View key={b.type} style={[styles.benchCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.benchTop}>
                  <Text style={styles.benchIcon}>{st.icon}</Text>
                  <Text style={[styles.benchLabel, { color: theme.textPrimary }]}>{st.label}</Text>
                  <Text style={[styles.benchCount, { color: theme.textMuted }]}>{b.count === 1 ? tr('{0} service', { 0: b.count }) : tr('{0} services', { 0: b.count })}</Text>
                </View>
                <View style={[styles.barWrap, { backgroundColor: theme.surfaceSecondary }]}>
                  <View style={[styles.bar, { width: `${pct}%` as any, backgroundColor: theme.gold }]} />
                </View>
                <View style={styles.priceRow}>
                  <Text style={[styles.priceMin, { color: theme.textMuted }]}>{shortEuros(b.min)} min</Text>
                  <Text style={[styles.priceMedian, { color: theme.textPrimary }]}>{shortEuros(b.median)} {tr('médiane')}</Text>
                  <Text style={[styles.priceMax, { color: theme.textMuted }]}>{shortEuros(b.max)} max</Text>
                </View>
              </View>
            );
          })}

          {view === 'list' && [...listings].sort((a, b) => b.price - a.price).slice(0, 40).map(s => {
            const st = adTypeInfo(adTypesOf(s.category)[0]);
            const cat = s.profile?.influencer_category ? CATEGORY_LABELS[s.profile.influencer_category] : null;
            return (
              <View key={s.id} style={[styles.listRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={styles.listIcon}>{st.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.listTitle, { color: theme.textPrimary }]} numberOfLines={1}>{s.title}</Text>
                  <Text style={[styles.listSub, { color: theme.textMuted }]}>{s.profile?.display_name}</Text>
                </View>
                {cat && <View style={[styles.catBadge, { backgroundColor: cat.bg }]}><Text style={[styles.catBadgeText, { color: cat.color }]}>{cat.label}</Text></View>}
                <Text style={[styles.listPrice, { color: theme.textPrimary }]}>{shortEuros(s.price)}</Text>
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabs: { flexDirection: 'row', marginHorizontal: 16, borderRadius: 12, padding: 4, marginBottom: 8, borderWidth: 1 },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10, minHeight: 48, justifyContent: 'center' },
  tabActive: { shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 6, elevation: 3 },
  tabText: { fontSize: 14, fontWeight: '500' },
  tabTextActive: { color: '#fff', fontWeight: '700' },
  scroll: { padding: 16, gap: 12, paddingBottom: 100 },
  benchCard: { borderRadius: Radius.md, padding: 14, borderWidth: 1 },
  benchTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  benchIcon: { fontSize: 20 },
  benchLabel: { flex: 1, fontSize: 15, fontWeight: '600' },
  benchCount: { fontSize: 12 },
  barWrap: { height: 6, borderRadius: 3, marginBottom: 8, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: 3 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between' },
  priceMin: { fontSize: 11 },
  priceMedian: { fontSize: 13, fontWeight: '800' },
  priceMax: { fontSize: 11 },
  listRow: { flexDirection: 'row', alignItems: 'center', borderRadius: Radius.md, padding: 12, gap: 10, marginBottom: 8, borderWidth: 1 },
  listIcon: { fontSize: 20 },
  listTitle: { fontSize: 14, fontWeight: '600' },
  listSub: { fontSize: 11, marginTop: 1 },
  catBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  catBadgeText: { fontSize: 11, fontWeight: '600' },
  listPrice: { fontSize: 15, fontWeight: '800' },
});
