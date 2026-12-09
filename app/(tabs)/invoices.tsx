import { useState, useEffect } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { formatRate } from '../../src/lib/commission';
import { callAction } from '../../src/lib/rpc';
import { printInvoice } from '../../src/lib/invoicePdf';
import { logger } from '../../src/lib/logger';
import { Invoice, Order } from '../../src/lib/database.types';
import { Radius } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';

import { tr, locale } from '../../src/i18n/tr';
import { euros, shortEuros } from '../../src/lib/money';
export default function InvoicesScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [people, setPeople] = useState<Record<string, { display_name: string; location: string | null }>>({});

  useEffect(() => {
    if (!user) return;
    const mine = `merchant_id.eq.${user.id},influencer_id.eq.${user.id}`;
    Promise.all([
      supabase.from('invoices').select('*').or(mine).order('created_at', { ascending: false }),
      supabase.from('orders').select('*').eq('status', 'completed').or(mine),
    ]).then(async ([inv, ord]) => {
      const invs = (inv.data || []) as Invoice[];
      setInvoices(invs);
      setOrders((ord.data || []) as Order[]);
      const ids = [...new Set(invs.flatMap((i) => [i.merchant_id, i.influencer_id]))];
      if (ids.length) {
        const { data } = await supabase.from('profiles').select('id, display_name, location').in('id', ids);
        setPeople(Object.fromEntries((data ?? []).map((p) => [p.id, p])));
      }
      setLoading(false);
    }).catch((err) => {
      logger.captureError('invoices_load', err);
      setError(tr('Impossible de charger les factures.'));
      setLoading(false);
    });
  }, [user]);

  // Amounts and the commission rate come from the order, computed server-side
  const generateInvoice = async (order: Order) => {
    setGenerating(order.id);
    setError(null);
    const result = await callAction<{ invoice: Invoice }>('generate_invoice', { p_order_id: order.id });
    setGenerating(null);
    if (!result.ok) { setError(result.message); return; }
    const invoice = result.data.invoice;
    setInvoices((prev) => [invoice, ...prev.filter((i) => i.id !== invoice.id)]);
    Alert.alert(tr('Facture créée'), tr('{0} générée.\nFrais de service : {1}', { 0: invoice.invoice_number, 1: formatRate(invoice.commission_rate) }));
  };

  const downloadPdf = async (inv: Invoice) => {
    try {
      await printInvoice(inv, inv.merchant_snapshot ?? people[inv.merchant_id] ?? {},
        inv.influencer_snapshot ?? people[inv.influencer_id] ?? {});
    } catch (err) {
      logger.captureError('invoice_pdf', err);
      Alert.alert(tr('Erreur'), tr('Impossible d\'ouvrir la facture.'));
    }
  };

  const ordersWithoutInvoice = orders.filter((o) => !invoices.some((inv) => inv.order_id === o.id));

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Factures')} />

      {error && (
        <View style={[styles.errorBox, { backgroundColor: theme.danger + '20' }]}>
          <Text style={[styles.errorText, { color: theme.danger }]}>{error}</Text>
        </View>
      )}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} />
      ) : (
        <FlatList
          data={[
            ...ordersWithoutInvoice.map((o) => ({ _type: 'order' as const, ...o })),
            ...invoices.map((i) => ({ _type: 'invoice' as const, ...i })),
          ]}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 100 }}
          renderItem={({ item }) => {
            if (item._type === 'order') {
              const o = item as typeof item & Order;
              return (
                <View style={[styles.orderCard, { backgroundColor: theme.gold + '18', borderColor: theme.gold + '30' }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.orderTitle, { color: theme.textPrimary }]}>{o.items?.[0]?.title || tr('Commande')}</Text>
                    <Text style={[styles.orderDate, { color: theme.textMuted }]}>{new Date(o.created_at).toLocaleDateString(locale())}</Text>
                  </View>
                  <Text style={[styles.orderAmt, { color: theme.textPrimary }]}>{shortEuros(o.total_price)}</Text>
                  <TouchableOpacity
                    style={[styles.genBtn, { backgroundColor: theme.accent }, generating === o.id && { opacity: 0.5 }]}
                    onPress={() => generateInvoice(o as Order)}
                    disabled={!!generating}
                  >
                    <Text style={[styles.genBtnText, { color: theme.buttonText }]}>{generating === o.id ? '...' : tr('+ Générer')}</Text>
                  </TouchableOpacity>
                </View>
              );
            }

            const inv = item as typeof item & Invoice;
            const statusColors: Record<string, string> = { draft: theme.textMuted, issued: theme.accent, paid: theme.success };
            const statusLabels: Record<string, string> = { draft: tr('Brouillon'), issued: tr('Émise'), paid: tr('Payée') };
            return (
              <View style={[styles.invCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.invNum, { color: theme.textPrimary }]}>{inv.invoice_number}</Text>
                  <Text style={[styles.invCommission, { color: theme.gold }]}>
                    {tr('Frais de service : ')}{formatRate(inv.commission_rate)} · {euros(inv.commission_amount)}
                  </Text>
                  <Text style={[styles.invDate, { color: theme.textMuted }]}>{new Date(inv.issued_at).toLocaleDateString(locale())}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={[styles.invAmt, { color: theme.textPrimary }]}>{shortEuros(inv.total)}</Text>
                  <View style={[styles.statusBadge, { backgroundColor: statusColors[inv.status] + '22' }]}>
                    <Text style={[styles.statusText, { color: statusColors[inv.status] }]}>{statusLabels[inv.status]}</Text>
                  </View>
                  <TouchableOpacity onPress={() => downloadPdf(inv)} accessibilityLabel={tr('Télécharger {0} en PDF', { 0: inv.invoice_number })}
                    style={[styles.pdfBtn, { borderColor: theme.border }]}>
                    <Text style={[styles.pdfBtnText, { color: theme.accent }]}>PDF</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={{ fontSize: 40 }}>🧾</Text>
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>{tr('Aucune facture')}</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  errorBox: { marginHorizontal: 16, marginBottom: 8, borderRadius: 12, padding: 12 },
  errorText: { fontSize: 13, textAlign: 'center' },
  orderCard: { flexDirection: 'row', alignItems: 'center', borderRadius: Radius.md, padding: 14, gap: 10, borderWidth: 1 },
  orderTitle: { fontSize: 14, fontWeight: '600' },
  orderDate: { fontSize: 11, marginTop: 1 },
  orderAmt: { fontSize: 15, fontWeight: '700' },
  genBtn: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, minHeight: 48, justifyContent: 'center' },
  genBtnText: { fontSize: 12, fontWeight: '700' },
  invCard: { flexDirection: 'row', alignItems: 'center', borderRadius: Radius.md, padding: 14, borderWidth: 1 },
  invNum: { fontSize: 14, fontWeight: '700' },
  invCommission: { fontSize: 11, marginTop: 2, fontWeight: '600' },
  invDate: { fontSize: 11, marginTop: 1 },
  invAmt: { fontSize: 16, fontWeight: '800' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  statusText: { fontSize: 11, fontWeight: '700' },
  pdfBtn: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  pdfBtnText: { fontSize: 11, fontWeight: '700' },
  empty: { alignItems: 'center', paddingTop: 60, gap: 12 },
  emptyText: { fontSize: 15 },
});
