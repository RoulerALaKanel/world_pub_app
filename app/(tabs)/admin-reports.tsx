// Administration: user reports. All checks are server-side (20261207120000_reports_and_blocks.sql).
import { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '../../src/theme/ThemeContext';
import { callAction } from '../../src/lib/rpc';
import { REPORT_REASONS } from '../../src/lib/safety';
import { FontSize, Radius, Space } from '../../src/lib/theme';
import { BackHeader } from '../../src/components/BackHeader';
import { tr, locale } from '../../src/i18n/tr';

interface Report {
  id: string; reported_user_id: string; target_type: 'profile' | 'message'; reason: string; details: string;
  snapshot: string | null; created_at: string; reporter_name: string; reported_name: string;
}

export default function AdminReportsScreen() {
  const { theme } = useTheme();
  const [rows, setRows] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await callAction<{ reports: Report[] }>('admin_list_reports', { p_status: 'open' });
    if (result.ok) { setRows(result.data.reports ?? []); setError(null); } else setError(result.message);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const resolve = async (id: string, status: 'resolved' | 'dismissed') => {
    const result = await callAction('resolve_report', { p_report_id: id, p_status: status });
    if (!result.ok) Alert.alert(tr('Erreur'), result.message);
    load();
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <BackHeader title={tr('Signalements')} />
      {loading ? <ActivityIndicator style={styles.loader} color={theme.accent} /> : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={[styles.empty, { color: theme.textSecondary }]}>{error ?? tr('Aucun signalement à traiter.')}</Text>}
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.title, { color: theme.textPrimary }]}>
                {REPORT_REASONS.find(([k]) => k === item.reason)?.[1] ?? item.reason}
              </Text>
              <Text style={[styles.text, { color: theme.textSecondary }]}>
                {tr('{0} signale {1}', { 0: item.reporter_name, 1: item.reported_name })} · {new Date(item.created_at).toLocaleDateString(locale())}
              </Text>
              {item.snapshot ? <Text style={[styles.quote, { color: theme.textPrimary, borderColor: theme.border }]}>{item.snapshot}</Text> : null}
              {item.details ? <Text style={[styles.text, { color: theme.textPrimary }]}>{item.details}</Text> : null}
              <View style={styles.actions}>
                <TouchableOpacity onPress={() => router.push({ pathname: '/screens/public-profile', params: { id: item.reported_user_id } } as never)}>
                  <Text style={[styles.action, { color: theme.accent }]}>{tr('Voir le profil')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => resolve(item.id, 'resolved')}>
                  <Text style={[styles.action, { color: theme.success }]}>{tr('Marquer traité')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => resolve(item.id, 'dismissed')}>
                  <Text style={[styles.action, { color: theme.textSecondary }]}>{tr('Rejeter')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { marginTop: Space.lg },
  list: { padding: Space.md, gap: Space.sm, paddingBottom: 100 },
  empty: { textAlign: 'center', marginTop: Space.lg, fontSize: FontSize.md },
  card: { borderWidth: 1, borderRadius: Radius.md, padding: Space.md, gap: Space.sm },
  title: { fontSize: FontSize.md, fontWeight: '700' },
  text: { fontSize: FontSize.sm },
  quote: { fontSize: FontSize.sm, borderLeftWidth: 3, paddingLeft: Space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.md },
  action: { fontSize: FontSize.sm, fontWeight: '700' },
});
