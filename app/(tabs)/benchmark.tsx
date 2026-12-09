import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { supabase } from '../../src/lib/supabase';
import { InfluencerService, Profile, SERVICE_TYPES, ServiceType, CATEGORY_LABELS } from '../../src/lib/database.types';
import { Radius } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';

import { tr } from '../../src/i18n/tr';
import { shortEuros } from '../../src/lib/money';
interface ServiceBenchmark { type: ServiceType; count: number; min: number; avg: number; max: number; median: number; }

function median(arr: number[]) {
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

export default function BenchmarkScreen() {
  const { theme } = useTheme();
  const [services, setServices] = useState<(InfluencerService & { profile?: Profile })[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'service' | 'list'>('service');

  useEffect(() => {
    (async () => {
      const { data: svcs } = await supabase.from('influencer_services').select('*').eq('is_active', true).gt('price', 0);
      if (!svcs?.length) { setLoading(false); return; }
      const ids = [...new Set(svcs.map(s => s.influencer_id))];
      const { data: profiles } = await supabase.from('profiles').select('id,display_name,niche,influencer_category').in('id', ids);
      const pm: Record<string, Profile> = {};
      (profiles || []).forEach(p => { pm[p.id] = p as Profile; });
      setServices(svcs.map(s => ({ ...s, profile: pm[s.influencer_id] })));
      setLoading(false);
    })();
  }, []);

  const benchmarks: ServiceBenchmark[] = (Object.keys(SERVICE_TYPES) as ServiceType[]).map(type => {
    const typed = services.filter(s => s.type === type);
    if (!typed.length) return null;
    const prices = typed.map(s => s.price);
    return { type, count: prices.length, min: Math.min(...prices), avg: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length), max: Math.max(...prices), median: median(prices) };
  }).filter(Boolean) as ServiceBenchmark[];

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
          {view === 'service' && benchmarks.sort((a, b) => b.median - a.median).map(b => {
            const st = SERVICE_TYPES[b.type];
            const pct = (b.median / maxMedian) * 100;
            return (
              <View key={b.type} style={[styles.benchCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.benchTop}>
                  <Text style={styles.benchIcon}>{st.icon}</Text>
                  <Text style={[styles.benchLabel, { color: theme.textPrimary }]}>{st.label}</Text>
                  <Text style={[styles.benchCount, { color: theme.textMuted }]}>{b.count} {tr(' services')}</Text>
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

          {view === 'list' && services.sort((a, b) => b.price - a.price).slice(0, 40).map(s => {
            const st = SERVICE_TYPES[s.type];
            const cat = s.profile?.influencer_category ? CATEGORY_LABELS[s.profile.influencer_category] : null;
            return (
              <View key={s.id} style={[styles.listRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={styles.listIcon}>{st?.icon}</Text>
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
