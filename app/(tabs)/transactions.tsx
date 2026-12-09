import { useState, useEffect } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { Transaction, transactionConfig } from '../../src/lib/database.types';
import { Radius } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';

import { tr, locale } from '../../src/i18n/tr';
import { euros } from '../../src/lib/money';
export default function TransactionsScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'credit' | 'debit'>('all');

  useEffect(() => {
    if (!user) return;
    supabase.from('transactions').select('*').eq('user_id', user.id).order('created_at', { ascending: false })
      .then(({ data }) => { setTransactions(data || []); setLoading(false); });
  }, [user]);

  const filtered = filter === 'all' ? transactions : transactions.filter(t => t.direction === filter);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Transactions')} />

      <View style={styles.filters}>
        {[{ key: 'all', label: tr('Toutes') }, { key: 'credit', label: tr('+ Crédits') }, { key: 'debit', label: tr('- Débits') }].map(f => (
          <TouchableOpacity key={f.key} style={[styles.filterBtn, { backgroundColor: theme.surface, borderColor: theme.border }, filter === f.key && { backgroundColor: theme.accent, borderColor: theme.accent }]} onPress={() => setFilter(f.key as any)}>
            <Text style={[styles.filterText, { color: theme.textSecondary }, filter === f.key && { color: theme.buttonText, fontWeight: '700' }]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} /> : (
        <FlatList
          data={filtered}
          keyExtractor={t => t.id}
          contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 100 }}
          renderItem={({ item: tx }) => {
            const cfg = transactionConfig(tx.type);
            return (
              <View style={[styles.txCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={styles.txIcon}>{cfg.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.txDesc, { color: theme.textPrimary }]}>{tx.description}</Text>
                  <Text style={[styles.txType, { color: theme.textSecondary }]}>{cfg.label}{tx.status === 'pending' ? tr(' · en attente') : tx.status === 'cancelled' ? tr(' · annulée') : ''}</Text>
                  <Text style={[styles.txDate, { color: theme.textMuted }]}>{new Date(tx.created_at).toLocaleDateString(locale())}</Text>
                </View>
                <Text style={[styles.txAmt, { color: tx.direction === 'credit' ? theme.success : theme.danger }]}>
                  {tx.direction === 'credit' ? '+' : '-'}{euros(tx.amount)}
                </Text>
              </View>
            );
          }}
          ListEmptyComponent={<View style={styles.empty}><Text style={{ fontSize: 40 }}>💳</Text><Text style={[styles.emptyText, { color: theme.textSecondary }]}>{tr('Aucune transaction')}</Text></View>}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  filters: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 12, gap: 8, marginBottom: 4 },
  filterBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, borderWidth: 1, minHeight: 48, justifyContent: 'center' },
  filterText: { fontSize: 13, fontWeight: '500' },
  filterTextActive: { fontWeight: '700' },
  txCard: { flexDirection: 'row', alignItems: 'center', borderRadius: Radius.md, padding: 14, gap: 12, borderWidth: 1 },
  txIcon: { fontSize: 24 },
  txDesc: { fontSize: 14, fontWeight: '600' },
  txType: { fontSize: 12, marginTop: 1 },
  txDate: { fontSize: 11, marginTop: 1 },
  txAmt: { fontSize: 16, fontWeight: '800' },
  empty: { alignItems: 'center', paddingTop: 60, gap: 12 },
  emptyText: { fontSize: 15 },
});
