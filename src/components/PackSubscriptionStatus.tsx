// Status line + cancel / resume button shown on the active commission pack card
// (wallet.tsx and packs.tsx). Packs are monthly subscriptions: see src/lib/commission.ts.
import { useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { RefreshCw, CalendarX } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { callAction } from '../lib/rpc';
import { Radius } from '../lib/theme';
import { tr, locale } from '../i18n/tr';

interface Props {
  packId: number;
  packLabel: string;
  expiresAt: string;
  autoRenew: boolean;
  onChanged: () => void | Promise<void>;
}

export function PackSubscriptionStatus({ packId, packLabel, expiresAt, autoRenew, onChanged }: Props) {
  const { theme } = useTheme();
  const [busy, setBusy] = useState(false);
  const date = new Date(expiresAt).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });

  const run = async (action: 'cancel_commission_pack' | 'activate_commission_pack') => {
    setBusy(true);
    const result = await callAction(action, action === 'activate_commission_pack' ? { p_pack_id: packId } : {});
    setBusy(false);
    if (!result.ok) {
      Alert.alert(tr('Erreur'), result.message);
      return;
    }
    await onChanged();
  };

  const cancel = () => Alert.alert(
    tr('Résilier {0} ?', { 0: packLabel }),
    tr('Vos frais réduits restent actifs jusqu\'au {0}, puis l\'abonnement ne sera pas renouvelé.', { 0: date }),
    [
      { text: tr('Annuler'), style: 'cancel' },
      { text: tr('Résilier'), style: 'destructive', onPress: () => run('cancel_commission_pack') },
    ],
  );

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {autoRenew
          ? <RefreshCw size={14} color={theme.textSecondary} strokeWidth={2} />
          : <CalendarX size={14} color={theme.warning} strokeWidth={2} />}
        <Text style={[styles.text, { color: theme.textSecondary }]}>
          {autoRenew
            ? tr('Prochain prélèvement le {0}', { 0: date })
            : tr('Résilié — frais réduits jusqu\'au {0}', { 0: date })}
        </Text>
      </View>
      <TouchableOpacity
        style={[styles.btn, { borderColor: theme.border }, busy && { opacity: 0.6 }]}
        onPress={autoRenew ? cancel : () => run('activate_commission_pack')}
        disabled={busy}
        activeOpacity={0.8}
        accessibilityRole="button"
      >
        {busy
          ? <ActivityIndicator size="small" color={theme.textSecondary} />
          : <Text style={[styles.btnText, { color: autoRenew ? theme.textSecondary : theme.accent }]}>
              {autoRenew ? tr('Résilier l\'abonnement') : tr('Réactiver le renouvellement')}
            </Text>}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 12, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { fontSize: 13, flex: 1 },
  btn: { height: 44, borderRadius: Radius.sm, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 14, fontWeight: '600' },
});
