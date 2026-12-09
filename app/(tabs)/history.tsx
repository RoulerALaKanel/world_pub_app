import { useState, useEffect } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { CollaborationHistory } from '../../src/lib/database.types';
import { Radius } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';

import { tr, locale } from '../../src/i18n/tr';
import { shortEuros } from '../../src/lib/money';
export default function HistoryScreen() {
  const { user, profile } = useAuth();
  const { theme } = useTheme();
  const [history, setHistory] = useState<CollaborationHistory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const col = profile?.role === 'merchant' ? 'merchant_id' : 'influencer_id';
    supabase.from('collaboration_history').select('*').eq(col, user.id).order('completed_at', { ascending: false })
      .then(({ data }) => { setHistory(data || []); setLoading(false); });
  }, [user]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Historique')} />
      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} /> : (
        <FlatList
          data={history}
          keyExtractor={h => h.id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 100 }}
          renderItem={({ item: h }) => {
            const partner = profile?.role === 'merchant' ? h.influencer_name : h.merchant_name;
            return (
              <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border, shadowColor: theme.accent }]}>
                <View style={styles.cardTop}>
                  <View style={[styles.avatar, { backgroundColor: theme.accent + '22' }]}><Text style={[styles.avatarText, { color: theme.accent }]}>{(partner || '?')[0]}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.partnerName, { color: theme.textPrimary }]}>{partner}</Text>
                    <Text style={[styles.date, { color: theme.textMuted }]}>{new Date(h.completed_at).toLocaleDateString(locale())}</Text>
                  </View>
                  <Text style={[styles.amount, { color: theme.accent }]}>{shortEuros(h.total_price)}</Text>
                </View>
                {h.services_summary?.length > 0 && (
                  <View style={styles.services}>
                    {h.services_summary.slice(0, 2).map((s, i) => (
                      <View key={i} style={[styles.servicePill, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}><Text style={[styles.servicePillText, { color: theme.textSecondary }]}>{s}</Text></View>
                    ))}
                  </View>
                )}
                <TouchableOpacity style={[styles.msgBtn, { backgroundColor: theme.accent + '22' }]} onPress={() => router.push('/(tabs)/messages')}>
                  <Text style={[styles.msgBtnText, { color: theme.accent }]}>{tr('💬 Contacter')}</Text>
                </TouchableOpacity>
              </View>
            );
          }}
          ListEmptyComponent={<View style={styles.empty}><Text style={{ fontSize: 40 }}>📋</Text><Text style={[styles.emptyText, { color: theme.textSecondary }]}>{tr('Aucune collaboration')}</Text></View>}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  card: { borderRadius: Radius.md, padding: 14, borderWidth: 1, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 6, elevation: 2 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontWeight: '700' },
  partnerName: { fontSize: 15, fontWeight: '700' },
  date: { fontSize: 12, marginTop: 1 },
  amount: { fontSize: 16, fontWeight: '800' },
  services: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  servicePill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1 },
  servicePillText: { fontSize: 11 },
  msgBtn: { borderRadius: 10, paddingVertical: 12, alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  msgBtnText: { fontSize: 13, fontWeight: '700' },
  empty: { alignItems: 'center', paddingTop: 60, gap: 12 },
  emptyText: { fontSize: 15 },
});
