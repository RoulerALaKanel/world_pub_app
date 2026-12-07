import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Alert } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius } from '../../src/lib/theme';
import { ChevronLeft, Mail, Lock, ShieldCheck, Check } from 'lucide-react-native';

import { tr } from '../../src/i18n/tr';
export default function RegisterScreen() {
  const { signUp } = useAuth();
  const { theme, isDark } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const handleRegister = async () => {
    if (!acceptedTerms) {
      return Alert.alert(tr('Conditions requises'), tr('Veuillez accepter les conditions d\'utilisation pour continuer.'));
    }
    if (!email || !password) return Alert.alert(tr('Erreur'), tr('Remplissez tous les champs.'));
    if (password !== confirm) return Alert.alert(tr('Erreur'), tr('Les mots de passe ne correspondent pas.'));
    if (password.length < 6) return Alert.alert(tr('Erreur'), tr('Mot de passe trop court (min. 6 caractères).'));
    setLoading(true);
    const cleanEmail = email.trim().toLowerCase();
    const { error, needsConfirmation } = await signUp(cleanEmail, password);
    setLoading(false);
    if (error) Alert.alert(tr('Inscription échouée'), error.message);
    else if (needsConfirmation) router.replace({ pathname: '/auth/check-email', params: { email: cleanEmail } });
    else router.replace('/auth/onboarding');
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={[styles.orb, { backgroundColor: theme.accent }]} />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <TouchableOpacity onPress={() => router.back()} style={[styles.backBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <ChevronLeft size={24} color={theme.textSecondary} strokeWidth={2} />
          </TouchableOpacity>

          <View style={styles.header}>
            <Text style={[styles.brand, { color: theme.accent }]}>{tr('World Pub')}</Text>
            <Text style={[styles.title, { color: theme.textPrimary }]}>{tr('Créer mon compte')}</Text>
            <Text style={[styles.subtitle, { color: theme.textSecondary }]}>{tr('Rejoignez la plateforme premium des créateurs')}</Text>
          </View>

          <View style={styles.form}>
            <View style={styles.field}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Email')}</Text>
              <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Mail size={18} color={theme.textMuted} strokeWidth={1.8} />
                <TextInput style={[styles.input, { color: theme.textPrimary }]} value={email} onChangeText={setEmail} placeholder="votre@email.com" placeholderTextColor={theme.textMuted} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
              </View>
            </View>
            <View style={styles.field}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Mot de passe')}</Text>
              <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Lock size={18} color={theme.textMuted} strokeWidth={1.8} />
                <TextInput style={[styles.input, { color: theme.textPrimary }]} value={password} onChangeText={setPassword} placeholder={tr('Min. 6 caractères')} placeholderTextColor={theme.textMuted} secureTextEntry />
              </View>
            </View>
            <View style={styles.field}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Confirmer le mot de passe')}</Text>
              <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <ShieldCheck size={18} color={theme.textMuted} strokeWidth={1.8} />
                <TextInput style={[styles.input, { color: theme.textPrimary }]} value={confirm} onChangeText={setConfirm} placeholder="••••••••" placeholderTextColor={theme.textMuted} secureTextEntry />
              </View>
            </View>

            {/* Terms checkbox */}
            <TouchableOpacity
              style={styles.checkboxRow}
              onPress={() => setAcceptedTerms(prev => !prev)}
              activeOpacity={0.7}
            >
              <View style={[
                styles.checkbox,
                { borderColor: acceptedTerms ? theme.accent : theme.border, backgroundColor: theme.surface },
                acceptedTerms && { backgroundColor: theme.accent, borderColor: theme.accent },
              ]}>
                {acceptedTerms && <Check size={13} color="#fff" strokeWidth={3} />}
              </View>
              <Text style={[styles.checkboxLabel, { color: theme.textSecondary }]}>
                {tr('J\'accepte les ')}
                <Text
                  style={[styles.checkboxLink, { color: theme.accent }]}
                  onPress={() => router.push('/auth/terms')}
                >
                  {tr('Conditions d\'utilisation')}</Text>
                {tr(' et la ')}
                <Text
                  style={[styles.checkboxLink, { color: theme.accent }]}
                  onPress={() => router.push('/auth/privacy')}
                >
                  {tr('Politique de confidentialité')}</Text>
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.btnPrimary,
                { backgroundColor: theme.accent, shadowColor: theme.accent },
                (loading || !acceptedTerms) && { opacity: 0.4 },
              ]}
              onPress={handleRegister}
              disabled={loading}
              activeOpacity={0.85}
            >
              <Text style={styles.btnPrimaryText}>{loading ? tr('Création...') : tr('Créer mon compte')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.footer}>
            <Text style={[styles.footerText, { color: theme.textSecondary }]}>{tr('Déjà un compte ? ')}</Text>
            <TouchableOpacity onPress={() => router.replace('/auth/login')}>
              <Text style={[styles.footerLink, { color: theme.accent }]}>{tr('Se connecter')}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  orb: { position: 'absolute', bottom: 40, left: -80, width: 220, height: 220, borderRadius: 110, opacity: 0.10 },
  scroll: { flexGrow: 1, padding: 24 },
  backBtn: { width: 42, height: 42, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  header: { marginBottom: 36 },
  brand: { fontSize: 13, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 12 },
  title: { fontSize: 30, fontWeight: '800', marginBottom: 6, letterSpacing: -0.5 },
  subtitle: { fontSize: 15, lineHeight: 22 },
  form: { gap: 18 },
  field: { gap: 8 },
  label: { fontSize: 13, fontWeight: '600', letterSpacing: 0.3 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 16, paddingVertical: 14 },
  input: { flex: 1, fontSize: 16 },

  checkboxRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  checkbox: {
    width: 22, height: 22, borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
    flexShrink: 0, marginTop: 1,
  },
  checkboxLabel: { flex: 1, fontSize: 13, lineHeight: 20 },
  checkboxLink: { fontWeight: '600' },

  btnPrimary: { borderRadius: Radius.md, paddingVertical: 17, alignItems: 'center', marginTop: 6, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.45, shadowRadius: 14, elevation: 7 },
  btnPrimaryText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 32 },
  footerText: { fontSize: 15 },
  footerLink: { fontSize: 15, fontWeight: '700' },
});
