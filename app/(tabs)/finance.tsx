import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { Wallet, Transaction, Invoice } from '../../src/lib/database.types';
import { Radius } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { TrendingUp, TrendingDown, CreditCard, FileText, Wallet as WalletIcon, ChartBar as BarChart2 } from 'lucide-react-native';
import { BackHeader } from '../../src/components/BackHeader';

import { tr, locale } from '../../src/i18n/tr';
export default function FinanceScreen() {
  const { user } = useAuth();
  const { theme, isDark } = useTheme();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from('wallets').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('transactions').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20),
      supabase.from('invoices').select('*').or(`merchant_id.eq.${user.id},influencer_id.eq.${user.id}`).order('created_at', { ascending: false }).limit(10),
    ]).then(([w, t, i]) => {
      setWallet(w.data as Wallet | null);
      setTransactions(t.data || []);
      setInvoices(i.data || []);
      setLoading(false);
    });
  }, [user]);

  const months: { label: string; credit: number; debit: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const label = d.toLocaleDateString(locale(), { month: 'short' });
    const monthTxs = transactions.filter((t) => {
      const td = new Date(t.created_at);
      return td.getMonth() === d.getMonth() && td.getFullYear() === d.getFullYear();
    });
    months.push({
      label,
      credit: monthTxs.filter((t) => t.direction === 'credit').reduce((s, t) => s + t.amount, 0),
      debit: monthTxs.filter((t) => t.direction === 'debit').reduce((s, t) => s + t.amount, 0),
    });
  }
  const maxMonth = Math.max(...months.map((m) => Math.max(m.credit, m.debit)), 1);

  const totalCredit = transactions.filter((t) => t.direction === 'credit').reduce((s, t) => s + t.amount, 0);
  const totalDebit = transactions.filter((t) => t.direction === 'debit').reduce((s, t) => s + t.amount, 0);
  const netFlow = totalCredit - totalDebit;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Finance')} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>

        {loading ? (
          <ActivityIndicator style={{ marginTop: 60 }} color={theme.accent} size="large" />
        ) : (
          <>
            {/* KPI cards */}
            <View style={styles.kpiRow}>
              <View style={[styles.kpiCard, { backgroundColor: theme.accent, shadowColor: theme.accent }]}>
                <View style={styles.kpiOrb} />
                <Text style={styles.kpiLabel}>{tr('Solde actuel')}</Text>
                <Text style={styles.kpiValue}>{fmt((wallet?.balance || 0) / 100)}€</Text>
                <View style={styles.kpiSubRow}>
                  <WalletIcon size={12} color="rgba(255,255,255,0.6)" strokeWidth={2} />
                  <Text style={styles.kpiSub}>{tr('Portefeuille actif')}</Text>
                </View>
              </View>
              <View style={styles.kpiColumn}>
                <View style={[styles.kpiSmall, { backgroundColor: theme.surface, borderColor: theme.success + '30' }]}>
                  <TrendingUp size={14} color={theme.success} strokeWidth={2} />
                  <Text style={[styles.kpiSmallVal, { color: theme.textPrimary }]}>{fmt((wallet?.total_earned || 0) / 100)}€</Text>
                  <Text style={[styles.kpiSmallLbl, { color: theme.textMuted }]}>{tr('Gagné')}</Text>
                </View>
                <View style={[styles.kpiSmall, { backgroundColor: theme.surface, borderColor: theme.danger + '30' }]}>
                  <TrendingDown size={14} color={theme.danger} strokeWidth={2} />
                  <Text style={[styles.kpiSmallVal, { color: theme.textPrimary }]}>{fmt((wallet?.total_spent || 0) / 100)}€</Text>
                  <Text style={[styles.kpiSmallLbl, { color: theme.textMuted }]}>{tr('Dépensé')}</Text>
                </View>
              </View>
            </View>

            {/* Net flow pill */}
            <View style={styles.netRow}>
              <View style={[styles.netPill, { backgroundColor: netFlow >= 0 ? theme.success + '18' : theme.danger + '18', borderColor: netFlow >= 0 ? theme.success + '35' : theme.danger + '35' }]}>
                {netFlow >= 0
                  ? <TrendingUp size={14} color={theme.success} strokeWidth={2} />
                  : <TrendingDown size={14} color={theme.danger} strokeWidth={2} />}
                <Text style={[styles.netText, { color: netFlow >= 0 ? theme.success : theme.danger }]}>
                  {tr('Flux net : ')}{netFlow >= 0 ? '+' : ''}{fmt(netFlow / 100)}{tr('€ sur 20 dernières tx')}</Text>
              </View>
            </View>

            {/* Monthly chart */}
            <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={styles.chartHeader}>
                <BarChart2 size={16} color={theme.accent} strokeWidth={2} />
                <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>{tr('Activité mensuelle')}</Text>
              </View>
              <View style={styles.chart}>
                {months.map((m, i) => (
                  <View key={i} style={styles.chartCol}>
                    <View style={styles.bars}>
                      <View style={[styles.barCredit, { height: Math.max(4, (m.credit / maxMonth) * 80), backgroundColor: theme.accent }]} />
                      <View style={[styles.barDebit, { height: Math.max(4, (m.debit / maxMonth) * 80), backgroundColor: theme.danger }]} />
                    </View>
                    <Text style={[styles.monthLabel, { color: theme.textMuted }]}>{m.label}</Text>
                  </View>
                ))}
              </View>
              <View style={[styles.legend, { borderTopColor: theme.border }]}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: theme.accent }]} />
                  <Text style={[styles.legendText, { color: theme.textSecondary }]}>{tr('Crédits')}</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: theme.danger }]} />
                  <Text style={[styles.legendText, { color: theme.textSecondary }]}>{tr('Débits')}</Text>
                </View>
              </View>
            </View>

            {/* Quick nav */}
            <View style={styles.navGrid}>
              {[
                { icon: CreditCard, label: tr('Transactions'), count: transactions.length, route: '/screens/transactions', color: theme.accent },
                { icon: FileText, label: tr('Factures'), count: invoices.length, route: '/screens/invoices', color: theme.gold },
                { icon: WalletIcon, label: tr('Portefeuille'), count: null, route: '/screens/wallet', color: theme.accent },
              ].map((item) => (
                <TouchableOpacity key={item.label} style={[styles.navCard, { backgroundColor: theme.surface, borderColor: theme.border }]} onPress={() => router.push(item.route as any)} activeOpacity={0.75}>
                  <View style={[styles.navIconBox, { backgroundColor: item.color + '22' }]}>
                    <item.icon size={20} color={item.color} strokeWidth={2} />
                  </View>
                  <Text style={[styles.navLabel, { color: theme.textSecondary }]}>{item.label}</Text>
                  {item.count !== null && (
                    <View style={[styles.navBadge, { backgroundColor: item.color + '22' }]}>
                      <Text style={[styles.navBadgeText, { color: item.color }]}>{item.count}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              ))}
            </View>

            {/* Recent transactions */}
            {transactions.length > 0 && (
              <View style={styles.recentSection}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>{tr('Transactions récentes')}</Text>
                  <TouchableOpacity onPress={() => router.push('/screens/transactions')}>
                    <Text style={[styles.seeAll, { color: theme.accent }]}>{tr('Voir tout →')}</Text>
                  </TouchableOpacity>
                </View>
                {transactions.slice(0, 5).map((tx) => (
                  <View key={tx.id} style={[styles.txRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <View style={[styles.txDot, { backgroundColor: tx.direction === 'credit' ? theme.success : theme.danger }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.txLabel, { color: theme.textPrimary }]} numberOfLines={1}>{tx.description || tx.type}</Text>
                      <Text style={[styles.txDate, { color: theme.textMuted }]}>{new Date(tx.created_at).toLocaleDateString(locale())}</Text>
                    </View>
                    <Text style={[styles.txAmount, { color: tx.direction === 'credit' ? theme.success : theme.danger }]}>
                      {tx.direction === 'credit' ? '+' : '-'}{fmt(tx.amount / 100)}€
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </>
        )}
        <View style={{ height: 32 }} />
      </ScrollView>
    </View>
  );
}

function fmt(n: number) {
  if (!isFinite(n)) return '0';
  if (Math.abs(n) >= 1000) return `${(n / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })}k`;
  return n.toFixed(0);
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  kpiRow: { flexDirection: 'row', marginHorizontal: 16, gap: 10, marginTop: 16, marginBottom: 10 },
  kpiCard: { flex: 1.4, borderRadius: Radius.lg, padding: 18, overflow: 'hidden', position: 'relative', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.4, shadowRadius: 16, elevation: 8 },
  kpiOrb: { position: 'absolute', top: -24, right: -24, width: 96, height: 96, borderRadius: 48, backgroundColor: '#fff', opacity: 0.07 },
  kpiLabel: { fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.65)', letterSpacing: 0.5, marginBottom: 6 },
  kpiValue: { fontSize: 28, fontWeight: '900', color: '#fff', letterSpacing: -1 },
  kpiSubRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  kpiSub: { fontSize: 11, color: 'rgba(255,255,255,0.55)' },
  kpiColumn: { flex: 1, gap: 10 },
  kpiSmall: { flex: 1, borderRadius: Radius.md, padding: 12, gap: 4, borderWidth: 1 },
  kpiSmallVal: { fontSize: 18, fontWeight: '800' },
  kpiSmallLbl: { fontSize: 10 },

  netRow: { paddingHorizontal: 16, marginBottom: 14 },
  netPill: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, alignSelf: 'flex-start' },
  netText: { fontSize: 12, fontWeight: '600' },

  chartCard: { marginHorizontal: 16, marginBottom: 14, borderRadius: Radius.lg, padding: 18, borderWidth: 1 },
  chartHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  chart: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 100, marginBottom: 10 },
  chartCol: { flex: 1, alignItems: 'center', gap: 6 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  barCredit: { width: 8, borderRadius: 3, opacity: 0.85 },
  barDebit: { width: 8, borderRadius: 3, opacity: 0.7 },
  monthLabel: { fontSize: 10 },
  legend: { flexDirection: 'row', gap: 20, justifyContent: 'center', paddingTop: 6, borderTopWidth: 1 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 12 },

  navGrid: { flexDirection: 'row', marginHorizontal: 16, gap: 10, marginBottom: 20 },
  navCard: { flex: 1, borderRadius: Radius.md, padding: 14, alignItems: 'center', gap: 8, borderWidth: 1 },
  navIconBox: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  navLabel: { fontSize: 11, fontWeight: '600', textAlign: 'center' },
  navBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  navBadgeText: { fontSize: 13, fontWeight: '800' },

  recentSection: { marginHorizontal: 16 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  seeAll: { fontSize: 13, fontWeight: '600' },
  txRow: { flexDirection: 'row', alignItems: 'center', borderRadius: Radius.md, padding: 14, marginBottom: 8, gap: 12, borderWidth: 1 },
  txDot: { width: 8, height: 8, borderRadius: 4 },
  txLabel: { fontSize: 14, fontWeight: '600' },
  txDate: { fontSize: 11, marginTop: 2 },
  txAmount: { fontSize: 15, fontWeight: '700' },
});
