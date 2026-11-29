import { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { MailCheck } from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius } from '../../src/lib/theme';
import { tr } from '../../src/i18n/tr';

/** Delay between two resends: Supabase limits the number of auth emails per hour */
const RESEND_COOLDOWN_S = 60;

/** Shown after sign-up when the account must be confirmed by email (no session yet). */
export default function CheckEmailScreen() {
  // justSent=0: coming from sign-in, no email was just sent → resend available right away
  const { email, justSent } = useLocalSearchParams<{ email?: string; justSent?: string }>();
  const { resendConfirmation } = useAuth();
  const { theme, isDark } = useTheme();
  const [cooldown, setCooldown] = useState(justSent === '0' ? 0 : RESEND_COOLDOWN_S);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleResend = async () => {
    if (!email || cooldown > 0 || sending) return;
    setSending(true);
    const { error } = await resendConfirmation(email);
    setSending(false);
    if (error) {
      Alert.alert(tr('Envoi impossible'), tr('Réessayez dans quelques minutes.'));
      return;
    }
    setCooldown(RESEND_COOLDOWN_S);
    Alert.alert(tr('Email renvoyé'), tr('Un nouveau lien de confirmation a été envoyé.'));
  };

  const canResend = !!email && cooldown <= 0 && !sending;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={styles.content}>
        <View style={[styles.iconRing, { borderColor: theme.accent + '60', backgroundColor: theme.accent + '28' }]}>
          <MailCheck size={36} color={theme.accent} strokeWidth={1.8} />
        </View>
        <Text style={[styles.title, { color: theme.textPrimary }]}>{tr('Confirmez votre adresse')}</Text>
        <Text style={[styles.body, { color: theme.textSecondary }]}>
          {tr('Nous avons envoyé un lien de confirmation à')}
        </Text>
        {!!email && <Text style={[styles.email, { color: theme.textPrimary }]}>{email}</Text>}
        <Text style={[styles.body, { color: theme.textSecondary }]}>
          {tr('Ouvrez-le depuis ce téléphone : l\'app s\'ouvrira et votre compte sera activé.')}
        </Text>
        <Text style={[styles.hint, { color: theme.textMuted }]}>
          {tr('Pensez à vérifier vos courriers indésirables.')}
        </Text>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.btnPrimary, { backgroundColor: theme.accent }]}
          onPress={() => router.replace('/auth/login')}
          activeOpacity={0.85}
        >
          <Text style={styles.btnPrimaryText}>{tr('J\'ai confirmé, me connecter')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.btnSecondary, { borderColor: theme.border }, !canResend && { opacity: 0.5 }]}
          onPress={handleResend}
          disabled={!canResend}
          activeOpacity={0.85}
        >
          {sending
            ? <ActivityIndicator color={theme.textPrimary} />
            : <Text style={[styles.btnSecondaryText, { color: theme.textPrimary }]}>
                {cooldown > 0
                  ? tr('Renvoyer l\'email ({0} s)', { 0: cooldown })
                  : tr('Renvoyer l\'email')}
              </Text>}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.replace('/auth/register')} style={styles.link}>
          <Text style={[styles.linkText, { color: theme.accent }]}>{tr('Changer d\'adresse email')}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  iconRing: { width: 84, height: 84, borderRadius: 42, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5, textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  email: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  hint: { fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 8 },
  actions: { gap: 12 },
  btnPrimary: { borderRadius: Radius.md, paddingVertical: 17, alignItems: 'center' },
  btnPrimaryText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  btnSecondary: { borderRadius: Radius.md, borderWidth: 1, paddingVertical: 15, alignItems: 'center' },
  btnSecondaryText: { fontSize: 15, fontWeight: '600' },
  link: { alignItems: 'center', paddingVertical: 8 },
  linkText: { fontSize: 14, fontWeight: '600' },
});
