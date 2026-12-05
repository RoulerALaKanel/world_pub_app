// Password reset with the code sent by email: works the same on web and native,
// without deep links. The Supabase "Reset password" email template must contain
// {{ .Token }}.
import { useEffect, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, Alert, ActivityIndicator,
  type TextInputProps,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ChevronLeft, Mail, Lock, KeyRound, type LucideIcon } from 'lucide-react-native';
import { supabase } from '../../src/lib/supabase';
import { logger } from '../../src/lib/logger';
import { useTheme } from '../../src/theme/ThemeContext';
import { FontSize, Radius, Space } from '../../src/lib/theme';
import { tr } from '../../src/i18n/tr';

const MIN_PASSWORD_LENGTH = 8;

function localizeResetError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('expired') || m.includes('invalid')) {
    return tr('Code incorrect ou expiré. Vérifiez-le ou demandez-en un nouveau.');
  }
  if (m.includes('different from the old')) {
    return tr('Le nouveau mot de passe doit être différent de l\'ancien.');
  }
  if (m.includes('weak') || m.includes('password should')) {
    return tr('Ce mot de passe est trop faible. Choisissez-en un plus long ou plus complexe.');
  }
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes')) {
    return tr('Trop de tentatives. Veuillez patienter quelques minutes avant de réessayer.');
  }
  if (m.includes('network') || m.includes('fetch') || m.includes('timeout')) {
    return tr('Erreur réseau. Vérifiez votre connexion et réessayez.');
  }
  return tr('Une erreur est survenue. Veuillez réessayer.');
}

function Field({ label, icon: Icon, ...input }: TextInputProps & { label: string; icon: LucideIcon }) {
  const { theme } = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.textSecondary }]}>{label}</Text>
      <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Icon size={18} color={theme.textMuted} strokeWidth={1.8} />
        <TextInput
          style={[styles.input, { color: theme.textPrimary }]}
          placeholderTextColor={theme.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          {...input}
        />
      </View>
    </View>
  );
}

export default function ForgotPasswordScreen() {
  const { theme, isDark } = useTheme();
  const params = useLocalSearchParams<{ email?: string }>();

  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);

  // A valid code opens a session. If the password update then fails, a retry
  // must not consume the code again, and leaving the screen must close it.
  const codeAccepted = useRef(false);

  useEffect(() => () => {
    if (codeAccepted.current) supabase.auth.signOut();
  }, []);

  const normalizedEmail = email.trim().toLowerCase();

  const sendCode = async () => {
    if (!normalizedEmail) {
      Alert.alert(tr('Champs requis'), tr('Veuillez renseigner votre email.'));
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail);
      if (error) throw error;
      setCode('');
      setStep('code');
      // Same message whether the account exists or not
      Alert.alert(tr('Vérifiez vos emails'), tr('Si un compte existe pour {0}, un code vient de lui être envoyé.', { 0: normalizedEmail }));
    } catch (err) {
      logger.captureError('password_reset_request', err);
      Alert.alert(tr('Erreur'), localizeResetError(err instanceof Error ? err.message : String(err)));
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    // Login and registration compare the trimmed password
    const newPassword = password.trim();
    if (!codeAccepted.current && !code.trim()) {
      Alert.alert(tr('Champs requis'), tr('Veuillez saisir le code reçu par email.'));
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      Alert.alert(tr('Erreur'), tr('Mot de passe trop court (min. {0} caractères).', { 0: MIN_PASSWORD_LENGTH }));
      return;
    }
    if (newPassword !== confirm.trim()) {
      Alert.alert(tr('Erreur'), tr('Les mots de passe ne correspondent pas.'));
      return;
    }

    setLoading(true);
    try {
      if (!codeAccepted.current) {
        const { error } = await supabase.auth.verifyOtp({ email: normalizedEmail, token: code.trim(), type: 'recovery' });
        if (error) throw error;
        codeAccepted.current = true;
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      codeAccepted.current = false;
      await supabase.auth.signOut();
      router.replace('/auth/login');
      Alert.alert(tr('Mot de passe modifié'), tr('Connectez-vous avec votre nouveau mot de passe.'));
    } catch (err) {
      logger.captureError('password_reset_confirm', err);
      Alert.alert(tr('Erreur'), localizeResetError(err instanceof Error ? err.message : String(err)));
    } finally {
      setLoading(false);
    }
  };

  const submit = step === 'email' ? sendCode : resetPassword;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <TouchableOpacity
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/auth/login'))}
            style={[styles.backBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <ChevronLeft size={24} color={theme.textSecondary} strokeWidth={2} />
          </TouchableOpacity>

          <View style={styles.form}>
            <View>
              <Text style={[styles.title, { color: theme.textPrimary }]}>{tr('Mot de passe oublié')}</Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                {step === 'email'
                  ? tr('Saisissez votre email pour recevoir un code de réinitialisation.')
                  : tr('Saisissez le code envoyé à {0} et votre nouveau mot de passe.', { 0: normalizedEmail })}
              </Text>
            </View>

            {step === 'email' ? (
              <Field
                label={tr('Email')} icon={Mail} value={email} onChangeText={setEmail}
                placeholder="email@exemple.com" keyboardType="email-address"
                textContentType="emailAddress" autoComplete="email"
                returnKeyType="send" onSubmitEditing={sendCode}
              />
            ) : (
              <>
                <Field
                  label={tr('Code reçu par email')} icon={KeyRound} value={code} onChangeText={setCode}
                  keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code"
                />
                <Field
                  label={tr('Nouveau mot de passe')} icon={Lock} value={password} onChangeText={setPassword}
                  secureTextEntry textContentType="newPassword" autoComplete="new-password"
                />
                <Field
                  label={tr('Confirmer le mot de passe')} icon={Lock} value={confirm} onChangeText={setConfirm}
                  secureTextEntry textContentType="newPassword" autoComplete="new-password"
                  returnKeyType="done" onSubmitEditing={resetPassword}
                />
              </>
            )}

            <TouchableOpacity
              style={[styles.btnPrimary, { backgroundColor: theme.accent }, loading && styles.disabled]}
              onPress={submit}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color={theme.buttonText} size="small" />
              ) : (
                <Text style={[styles.btnPrimaryText, { color: theme.buttonText }]}>
                  {step === 'email' ? tr('Recevoir le code') : tr('Changer le mot de passe')}
                </Text>
              )}
            </TouchableOpacity>

            {step === 'code' && (
              <TouchableOpacity
                disabled={loading}
                onPress={() => {
                  if (codeAccepted.current) supabase.auth.signOut();
                  codeAccepted.current = false;
                  setStep('email');
                }}
              >
                <Text style={[styles.link, { color: theme.accent }]}>{tr('Renvoyer un code ou changer d\'email')}</Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flexGrow: 1, padding: Space.lg },
  backBtn: {
    width: 42, height: 42, borderRadius: Radius.md, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', marginBottom: Space.lg,
  },
  form: { gap: Space.lg, width: '100%', maxWidth: 480, alignSelf: 'center' },
  title: { fontSize: FontSize.xxl, fontWeight: '800', marginBottom: Space.sm },
  subtitle: { fontSize: FontSize.md },
  field: { gap: Space.sm },
  label: { fontSize: FontSize.sm, fontWeight: '600' },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: Space.md,
    borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Space.md, paddingVertical: Space.md,
  },
  input: { flex: 1, fontSize: FontSize.md },
  btnPrimary: { borderRadius: Radius.md, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  btnPrimaryText: { fontSize: FontSize.md, fontWeight: '700' },
  disabled: { opacity: 0.6 },
  link: { fontSize: FontSize.sm, fontWeight: '700', textAlign: 'center' },
});
