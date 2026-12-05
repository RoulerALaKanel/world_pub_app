// "Report / block" sheet, shown on profiles and conversations.
import { useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme/ThemeContext';
import { FontSize, Radius, Space } from '../lib/theme';
import { REPORT_REASONS, ReportReason, sendReport, setBlocked, useBlockedIds } from '../lib/safety';
import { tr } from '../i18n/tr';

interface Props {
  targetId: string;
  visible: boolean;
  onClose: () => void;
  /** When set, the report is about this message */
  messageId?: string;
}

export function SafetyMenu({ targetId, visible, onClose, messageId }: Props) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const isBlocked = useBlockedIds().has(targetId);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => { setReason(null); setDetails(''); onClose(); };

  const report = async () => {
    if (!user || !reason) return;
    setBusy(true);
    const ok = await sendReport({ reporterId: user.id, reportedUserId: targetId, reason, details, messageId });
    setBusy(false);
    if (!ok) { Alert.alert(tr('Erreur'), tr('Une erreur est survenue. Réessayez.')); return; }
    close();
    Alert.alert(tr('Signalement envoyé'), tr('Notre équipe va l’examiner.'));
  };

  const toggleBlock = async () => {
    if (!user) return;
    setBusy(true);
    const ok = await setBlocked(user.id, targetId, !isBlocked);
    setBusy(false);
    if (!ok) { Alert.alert(tr('Erreur'), tr('Une erreur est survenue. Réessayez.')); return; }
    close();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.textPrimary }]}>
            {messageId ? tr('Signaler ce message') : tr('Signaler cet utilisateur')}
          </Text>
          {REPORT_REASONS.map(([key, label]) => (
            <TouchableOpacity
              key={key}
              style={[styles.option, { borderColor: reason === key ? theme.accent : theme.border }]}
              onPress={() => setReason(key)}
              accessibilityRole="radio"
              accessibilityState={{ selected: reason === key }}
            >
              <Text style={[styles.optionText, { color: theme.textPrimary }]}>{label}</Text>
            </TouchableOpacity>
          ))}
          <TextInput
            style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
            value={details}
            onChangeText={setDetails}
            placeholder={tr('Précisions (facultatif)')}
            placeholderTextColor={theme.textMuted}
            maxLength={1000}
            multiline
          />
          <TouchableOpacity
            style={[styles.button, { backgroundColor: theme.accent }, (!reason || busy) && styles.disabled]}
            onPress={report}
            disabled={!reason || busy}
          >
            <Text style={[styles.buttonText, { color: theme.buttonText }]}>{tr('Envoyer le signalement')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.button, styles.outline, { borderColor: theme.danger }]} onPress={toggleBlock} disabled={busy}>
            <Text style={[styles.buttonText, { color: theme.danger }]}>
              {isBlocked ? tr('Débloquer cet utilisateur') : tr('Bloquer cet utilisateur')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.button} onPress={close}>
            <Text style={[styles.buttonText, { color: theme.textSecondary }]}>{tr('Annuler')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    padding: Space.lg, gap: Space.sm, borderTopWidth: 1, borderTopLeftRadius: Radius.md, borderTopRightRadius: Radius.md,
    width: '100%', maxWidth: 560, alignSelf: 'center',
  },
  title: { fontSize: FontSize.lg, fontWeight: '700', marginBottom: Space.sm },
  option: { borderWidth: 1, borderRadius: Radius.md, padding: Space.md },
  optionText: { fontSize: FontSize.md },
  input: { borderWidth: 1, borderRadius: Radius.md, padding: Space.md, minHeight: 64, fontSize: FontSize.md },
  button: { borderRadius: Radius.md, paddingVertical: Space.md, alignItems: 'center' },
  outline: { borderWidth: 1 },
  buttonText: { fontSize: FontSize.md, fontWeight: '700' },
  disabled: { opacity: 0.4 },
});
