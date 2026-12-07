import { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { CircleCheck, CircleAlert } from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius } from '../../src/lib/theme';
import { tr } from '../../src/i18n/tr';

type Status = 'loading' | 'confirmed' | 'expired';

/**
 * Target of the confirmation email link: worldpub://auth/confirm?code=…
 * Supabase has already confirmed the address before redirecting here; the code only
 * opens the session. If the exchange fails (link opened on another device, code already
 * used), the address stays confirmed: the user just has to sign in.
 */
export default function ConfirmEmailScreen() {
  const params = useLocalSearchParams<{ code?: string; error?: string; error_code?: string }>();
  const { confirmEmail } = useAuth();
  const { theme, isDark } = useTheme();
  const [status, setStatus] = useState<Status>('loading');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    if (params.error || params.error_code) {
      // otp_expired, access_denied…: the link is no longer valid, the address is not confirmed
      setStatus('expired');
      return;
    }
    if (!params.code) {
      setStatus('confirmed');
      return;
    }
    confirmEmail(params.code).then(({ error }) => {
      if (error) setStatus('confirmed');
      // Session open: the index routes to onboarding (new account) or to the tabs
      else router.replace('/');
    });
  }, [params.code, params.error, params.error_code, confirmEmail]);

  if (status === 'loading') {
    return (
      <SafeAreaView style={[styles.container, styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.accent} />
        <Text style={[styles.body, { color: theme.textSecondary }]}>{tr('Activation de votre compte…')}</Text>
      </SafeAreaView>
    );
  }

  const expired = status === 'expired';
  const Icon = expired ? CircleAlert : CircleCheck;
  const color = expired ? theme.danger : theme.success;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={[styles.center, { flex: 1 }]}>
        <Icon size={56} color={color} strokeWidth={1.8} />
        <Text style={[styles.title, { color: theme.textPrimary }]}>
          {expired ? tr('Lien expiré') : tr('Adresse confirmée')}
        </Text>
        <Text style={[styles.body, { color: theme.textSecondary }]}>
          {expired
            ? tr('Ce lien de confirmation n\'est plus valide. Connectez-vous pour en recevoir un nouveau.')
            : tr('Votre compte est activé. Connectez-vous pour continuer.')}
        </Text>
      </View>
      <TouchableOpacity
        style={[styles.btnPrimary, { backgroundColor: theme.accent }]}
        onPress={() => router.replace('/auth/login')}
        activeOpacity={0.85}
      >
        <Text style={styles.btnPrimaryText}>{tr('Se connecter')}</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 14 },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5, textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  btnPrimary: { borderRadius: Radius.md, paddingVertical: 17, alignItems: 'center' },
  btnPrimaryText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
