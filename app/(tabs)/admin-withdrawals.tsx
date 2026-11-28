// Administration: manual processing of withdrawal requests.
// The admin makes the bank transfer from the company account, then marks the
// request as paid (with the bank reference) — or rejects it, which refunds the
// user's wallet. All checks are server-side (20261126130000_admin_withdrawals.sql).
import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, TextInput, Alert, Platform, RefreshControl,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { ShieldCheck, ShieldAlert, Copy } from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/theme/ThemeContext';
import { callAction } from '../../src/lib/rpc';
import { Radius } from '../../src/lib/theme';
import { BackHeader } from '../../src/components/BackHeader';
import { tr, locale } from '../../src/i18n/tr';

type Filter = 'pending' | 'completed' | 'cancelled';

interface WithdrawalRow {
  id: string;
  user_id: string;
  amount: number;
  status: 'pending' | 'completed' | 'cancelled';
  created_at: string;
  metadata: { bank_reference?: string | null; reason?: string; paid_at?: string; rejected_at?: string };
  display_name: string | null;
  role: string | null;
  first_name: string | null;
  last_name: string | null;
  account_holder: string | null;
  iban: string | null;
  bic: string | null;
  bank_name: string | null;
  email_contact: string | null;
  rib_verified: boolean;
  current_balance: number;
}

const euros = (cents: number) => (cents / 100).toLocaleString(locale(), { style: 'currency', currency: 'EUR' });
const formatIban = (iban: string | null) => (iban ?? '').replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim();

export default function AdminWithdrawalsScreen() {
  const { profile } = useAuth();
  const { theme } = useTheme();
  const [filter, setFilter] = useState<Filter>('pending');
  const [rows, setRows] = useState<WithdrawalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await callAction<{ withdrawals: WithdrawalRow[] }>('admin_list_withdrawals', { p_status: filter });
    if (result.ok) { setRows(result.data.withdrawals ?? []); setError(null); } else setError(result.message);
    setLoading(false);
    setRefreshing(false);
  }, [filter]);

  useEffect(() => { setLoading(true); load(); }, [load]);

  if (!profile?.is_admin) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <BackHeader title={tr('Retraits')} />
        <Text style={[styles.empty, { color: theme.textSecondary }]}>{tr('Accès réservé aux administrateurs')}</Text>
      </View>
    );
  }

  const totalPending = filter === 'pending' ? rows.reduce((s, r) => s + r.amount, 0) : 0;
  const FILTERS: [Filter, string][] = [['pending', tr('À traiter')], ['completed', tr('Payés')], ['cancelled', tr('Refusés')]];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Retraits')} />

      <View style={styles.tabs}>
        {FILTERS.map(([key, label]) => (
          <TouchableOpacity
            key={key}
            onPress={() => setFilter(key)}
            style={[styles.tabBtn, { borderColor: theme.border, backgroundColor: theme.surface },
              filter === key && { backgroundColor: theme.accent, borderColor: theme.accent }]}
            accessibilityRole="tab"
            accessibilityState={{ selected: filter === key }}
          >
            <Text style={[styles.tabText, { color: filter === key ? theme.buttonText : theme.textSecondary }]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {filter === 'pending' && rows.length > 0 && (
        <Text style={[styles.summary, { color: theme.textSecondary }]}>
          {tr('{0} demande(s) · {1} à virer', { 0: rows.length, 1: euros(totalPending) })}
        </Text>
      )}
      {!!error && <Text style={[styles.summary, { color: theme.danger }]}>{error}</Text>}

      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} /> : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 100 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
          renderItem={({ item }) => <WithdrawalCard row={item} onChanged={load} />}
          ListEmptyComponent={
            <Text style={[styles.empty, { color: theme.textSecondary }]}>
              {filter === 'pending' ? tr('Aucune demande de retrait à traiter.') : tr('Aucun retrait.')}
            </Text>
          }
        />
      )}
    </View>
  );
}

function WithdrawalCard({ row, onChanged }: { row: WithdrawalRow; onChanged: () => void }) {
  const { theme } = useTheme();
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const holder = row.account_holder || [row.first_name, row.last_name].filter(Boolean).join(' ') || row.display_name || '—';

  const copyIban = async () => {
    const iban = (row.iban ?? '').replace(/\s+/g, '');
    try {
      if (Platform.OS === 'web' && navigator.clipboard) {
        await navigator.clipboard.writeText(iban);
        Alert.alert(tr('IBAN copié'));
      }
    } catch {
      Alert.alert(tr('Copie impossible'), iban);
    }
  };

  const markPaid = () => {
    Alert.alert(
      tr('Marquer comme payé ?'),
      tr('Confirmez que le virement de {0} vers {1} a bien été envoyé. L\'utilisateur sera prévenu.', { 0: euros(row.amount), 1: holder }),
      [
        { text: tr('Annuler'), style: 'cancel' },
        {
          text: tr('Marquer comme payé'),
          onPress: async () => {
            setBusy(true);
            const result = await callAction('complete_withdrawal', { p_transaction_id: row.id, p_reference: reference.trim() });
            setBusy(false);
            if (!result.ok) { Alert.alert(tr('Action impossible'), result.message); return; }
            onChanged();
          },
        },
      ],
    );
  };

  const reject = () => {
    if (!reason.trim()) { Alert.alert(tr('Motif requis'), tr('Indiquez le motif du refus : il sera envoyé à l\'utilisateur.')); return; }
    Alert.alert(
      tr('Refuser ce retrait ?'),
      tr('{0} seront recrédités sur le portefeuille de {1}.', { 0: euros(row.amount), 1: holder }),
      [
        { text: tr('Annuler'), style: 'cancel' },
        {
          text: tr('Refuser'),
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            const result = await callAction('reject_withdrawal', { p_transaction_id: row.id, p_reason: reason.trim() });
            setBusy(false);
            if (!result.ok) { Alert.alert(tr('Action impossible'), result.message); return; }
            onChanged();
          },
        },
      ],
    );
  };

  const toggleRib = async () => {
    setBusy(true);
    const result = await callAction('set_rib_verified', { p_user_id: row.user_id, p_verified: !row.rib_verified });
    setBusy(false);
    if (!result.ok) { Alert.alert(tr('Action impossible'), result.message); return; }
    onChanged();
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.name, { color: theme.textPrimary }]} numberOfLines={1}>{row.display_name || '—'}</Text>
          <Text style={[styles.meta, { color: theme.textSecondary }]}>
            {tr('Demandé le {0}', { 0: new Date(row.created_at).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' }) })}
          </Text>
        </View>
        <Text style={[styles.amount, { color: theme.textPrimary }]}>{euros(row.amount)}</Text>
      </View>

      <View style={[styles.bank, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
        {row.iban ? (
          <>
            <Text style={[styles.label, { color: theme.textMuted }]}>{tr('Titulaire')}</Text>
            <Text style={[styles.value, { color: theme.textPrimary }]} selectable>{holder}</Text>
            <Text style={[styles.label, { color: theme.textMuted }]}>IBAN</Text>
            <View style={styles.ibanRow}>
              <Text style={[styles.iban, { color: theme.textPrimary }]} selectable>{formatIban(row.iban)}</Text>
              {Platform.OS === 'web' && (
                <TouchableOpacity onPress={copyIban} accessibilityLabel={tr('Copier l\'IBAN')} hitSlop={8}>
                  <Copy size={16} color={theme.accent} />
                </TouchableOpacity>
              )}
            </View>
            {!!(row.bic || row.bank_name) && (
              <Text style={[styles.meta, { color: theme.textSecondary }]} selectable>
                {[row.bic, row.bank_name].filter(Boolean).join(' · ')}
              </Text>
            )}
            <TouchableOpacity onPress={toggleRib} disabled={busy} style={styles.ribRow}>
              {row.rib_verified
                ? <ShieldCheck size={15} color={theme.success} />
                : <ShieldAlert size={15} color={theme.warning} />}
              <Text style={[styles.meta, { color: row.rib_verified ? theme.success : theme.warning }]}>
                {row.rib_verified ? tr('IBAN vérifié') : tr('IBAN non vérifié — toucher pour le marquer vérifié')}
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <Text style={[styles.meta, { color: theme.danger }]}>{tr('Coordonnées bancaires supprimées depuis la demande')}</Text>
        )}
      </View>

      {row.status === 'pending' ? (
        <View style={{ gap: 8 }}>
          <TextInput
            value={reference}
            onChangeText={setReference}
            placeholder={tr('Référence du virement (facultatif)')}
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.background }]}
          />
          <TouchableOpacity
            disabled={busy}
            onPress={markPaid}
            style={[styles.btn, { backgroundColor: theme.accent, borderColor: theme.accent }, busy && { opacity: 0.5 }]}
          >
            <Text style={[styles.btnText, { color: theme.buttonText }]}>{tr('Marquer comme payé')}</Text>
          </TouchableOpacity>
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder={tr('Motif du refus (envoyé à l\'utilisateur)')}
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.background }]}
          />
          <TouchableOpacity
            disabled={busy}
            onPress={reject}
            style={[styles.btn, { borderColor: theme.danger }, busy && { opacity: 0.5 }]}
          >
            <Text style={[styles.btnText, { color: theme.danger }]}>{tr('Refuser et rembourser')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <Text style={[styles.meta, { color: row.status === 'completed' ? theme.success : theme.danger }]}>
          {row.status === 'completed'
            ? tr('Payé le {0}{1}', {
                0: row.metadata.paid_at ? new Date(row.metadata.paid_at).toLocaleDateString(locale()) : '—',
                1: row.metadata.bank_reference ? ` · ${row.metadata.bank_reference}` : '',
              })
            : tr('Refusé : {0}', { 0: row.metadata.reason ?? '—' })}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  tabBtn: { flex: 1, paddingVertical: 9, borderRadius: Radius.full, borderWidth: 1, alignItems: 'center' },
  tabText: { fontSize: 13, fontWeight: '600' },
  summary: { fontSize: 13, paddingHorizontal: 16, paddingTop: 12 },
  empty: { fontSize: 14, textAlign: 'center', padding: 40 },
  card: { borderWidth: 1, borderRadius: Radius.md, padding: 14, gap: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 15, fontWeight: '700' },
  meta: { fontSize: 12 },
  amount: { fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  bank: { borderWidth: 1, borderRadius: Radius.sm, padding: 12, gap: 3 },
  label: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 4 },
  value: { fontSize: 14, fontWeight: '600' },
  ibanRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iban: { fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'], letterSpacing: 0.5, flexShrink: 1 },
  ribRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  input: { borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 },
  btn: { borderWidth: 1, borderRadius: Radius.sm, paddingVertical: 11, alignItems: 'center' },
  btnText: { fontSize: 14, fontWeight: '700' },
});
