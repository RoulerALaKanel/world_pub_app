import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, Alert,
  useWindowDimensions, ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { supabase } from '../../src/lib/supabase';
import { logger } from '../../src/lib/logger';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius } from '../../src/lib/theme';
import { ChevronLeft, Mail, Lock } from 'lucide-react-native';

import { tr } from '../../src/i18n/tr';
import { HAS_SOCIAL_VERIFICATION } from '../../src/lib/socialPlatforms';
function localizeAuthError(message: string): string {
  if (
    message.includes('Invalid login credentials') ||
    message.includes('invalid_credentials') ||
    message.includes('invalid credentials')
  ) {
    return tr('Email ou mot de passe incorrect.');
  }
  if (message.includes('Email not confirmed')) {
    return tr('Vérifiez votre boîte mail pour confirmer votre compte.');
  }
  if (message.includes('Too many requests') || message.includes('rate limit')) {
    return tr('Trop de tentatives. Veuillez patienter quelques minutes avant de réessayer.');
  }
  if (message.includes('network') || message.includes('fetch') || message.includes('timeout')) {
    return tr('Erreur réseau. Vérifiez votre connexion et réessayez.');
  }
  return tr('Une erreur est survenue. Veuillez réessayer.');
}

export default function LoginScreen() {
  const { theme, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert(tr('Champs requis'), tr('Veuillez renseigner votre email et mot de passe.'));
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password: password.trim(),
      });

      if (error) {
        if (error.code === 'email_not_confirmed' || error.message.includes('Email not confirmed')) {
          // Account created but never confirmed: back to the screen that resends the link
          router.push({ pathname: '/auth/check-email', params: { email: email.trim().toLowerCase(), justSent: '0' } });
          return;
        }
        Alert.alert(tr('Connexion impossible'), localizeAuthError(error.message));
        logger.warn('login_auth_error', { code: error.status, message: error.message });
        return;
      }

      if (!data?.user) {
        Alert.alert(tr('Erreur'), tr('Connexion impossible. Veuillez réessayer.'));
        return;
      }

      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('role, is_identity_verified, onboarding_completed')
        .eq('id', data.user.id)
        .maybeSingle();

      const skipVerification =
        profileData?.role === 'merchant' || profileData?.role === 'client';

      // No profile yet (first sign-in after the email confirmation): onboarding creates it.
      // On a read error, keep the previous routing rather than redoing onboarding.
      if (!profileError && !profileData?.onboarding_completed) {
        router.replace('/auth/onboarding');
      } else if (skipVerification || !HAS_SOCIAL_VERIFICATION) {
        router.replace('/(tabs)');
      } else if (!profileData?.is_identity_verified) {
        router.push('/auth/verify-identity' as any);
      } else {
        router.replace('/(tabs)');
      }
    } catch (err) {
      logger.captureError('login_error', err);
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert(tr('Connexion impossible'), localizeAuthError(msg));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={[styles.orb, { backgroundColor: theme.accent }]} />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <TouchableOpacity
            onPress={() => router.back()}
            style={[styles.backBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <ChevronLeft size={24} color={theme.textSecondary} strokeWidth={2} />
          </TouchableOpacity>

          <View
            style={[
              styles.form,
              isTablet && styles.formTablet,
            ]}
          >
            <View style={styles.header}>
              <Text style={[styles.brand, { color: theme.accent }]}>{tr('World Pub')}</Text>
              <Text style={[styles.title, { color: theme.textPrimary }]}>{tr('Bon retour 👋')}</Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>{tr('Connectez-vous à votre compte')}</Text>
            </View>

            <View style={styles.fields}>
              <View style={styles.field}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Email')}</Text>
                <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Mail size={18} color={theme.textMuted} strokeWidth={1.8} />
                  <TextInput
                    style={[styles.input, { color: theme.textPrimary }]}
                    value={email}
                    onChangeText={setEmail}
                    placeholder="votre@email.com"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    textContentType="emailAddress"
                    autoComplete="email"
                  />
                </View>
              </View>

              <View style={styles.field}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Mot de passe')}</Text>
                <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Lock size={18} color={theme.textMuted} strokeWidth={1.8} />
                  <TextInput
                    style={[styles.input, { color: theme.textPrimary }]}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="••••••••"
                    placeholderTextColor={theme.textMuted}
                    secureTextEntry
                    returnKeyType="done"
                    onSubmitEditing={handleLogin}
                    textContentType="password"
                    autoComplete="password"
                  />
                </View>
              </View>

              <TouchableOpacity
                style={styles.forgot}
                onPress={() => router.push({ pathname: '/auth/forgot-password', params: { email: email.trim() } } as any)}
              >
                <Text style={[styles.footerLink, { color: theme.accent }]}>{tr('Mot de passe oublié ?')}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.btnPrimary,
                  { backgroundColor: theme.accent, shadowColor: theme.accent },
                  loading && { opacity: 0.6 },
                ]}
                onPress={handleLogin}
                disabled={loading}
                activeOpacity={0.85}
              >
                {loading ? (
                  <ActivityIndicator color={theme.buttonText} size="small" />
                ) : (
                  <Text style={[styles.btnPrimaryText, { color: theme.buttonText }]}>{tr('Se connecter')}</Text>
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.footer}>
              <Text style={[styles.footerText, { color: theme.textSecondary }]}>{tr('Pas encore de compte ? ')}</Text>
              <TouchableOpacity onPress={() => router.replace('/auth/register')}>
                <Text style={[styles.footerLink, { color: theme.accent }]}>{tr('S\'inscrire')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  orb: {
    position: 'absolute', top: -60, right: -60,
    width: 200, height: 200, borderRadius: 100, opacity: 0.12,
  },
  scroll: { flexGrow: 1, padding: 24 },
  backBtn: {
    width: 42, height: 42, borderRadius: 12, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', marginBottom: 24,
  },
  form: { gap: 20 },
  formTablet: {
    maxWidth: 480,
    alignSelf: 'center',
    width: '100%',
  },
  header: { marginBottom: 8 },
  brand: { fontSize: 13, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 12 },
  title: { fontSize: 32, fontWeight: '800', marginBottom: 6, letterSpacing: -0.5 },
  subtitle: { fontSize: 16 },
  fields: { gap: 20 },
  field: { gap: 8 },
  label: { fontSize: 13, fontWeight: '600', letterSpacing: 0.3 },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 16, paddingVertical: 14,
  },
  input: { flex: 1, fontSize: 16 },
  btnPrimary: {
    borderRadius: Radius.md, paddingVertical: 17, alignItems: 'center', marginTop: 8,
    shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.45, shadowRadius: 14, elevation: 7,
    minHeight: 56,
  },
  btnPrimaryText: { fontSize: 17, fontWeight: '700' },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 36 },
  footerText: { fontSize: 15 },
  forgot: { alignSelf: 'flex-end' },
  footerLink: { fontSize: 15, fontWeight: '700' },
});
