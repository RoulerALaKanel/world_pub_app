import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, Alert, ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Lock, Eye, EyeOff, ShieldCheck, Clock, LogOut } from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius, Space, FontSize } from '../../src/lib/theme';
import { logger } from '../../src/lib/logger';
import { BackHeader } from '../../src/components/BackHeader';

import { tr } from '../../src/i18n/tr';
type Strength = 'none' | 'weak' | 'medium' | 'strong';

function getStrength(pwd: string): Strength {
  if (!pwd) return 'none';
  const hasUpper = /[A-Z]/.test(pwd);
  const hasDigit = /[0-9]/.test(pwd);
  const hasSpecial = /[^A-Za-z0-9]/.test(pwd);
  if (pwd.length < 8) return 'weak';
  if (hasUpper && hasDigit && hasSpecial) return 'strong';
  if (hasUpper || hasDigit) return 'medium';
  return 'weak';
}

function strengthLabel(s: Strength) {
  if (s === 'weak')   return tr('Faible');
  if (s === 'medium') return tr('Moyen');
  if (s === 'strong') return tr('Fort');
  return '';
}

function strengthColor(s: Strength, theme: any): string {
  if (s === 'weak')   return theme.danger;
  if (s === 'medium') return theme.warning;
  if (s === 'strong') return theme.success;
  return theme.border;
}

function strengthWidth(s: Strength): string {
  if (s === 'weak')   return '33%';
  if (s === 'medium') return '66%';
  if (s === 'strong') return '100%';
  return '0%';
}

function localizeError(msg: string): string {
  if (msg.includes('Invalid login credentials')) return tr('Mot de passe actuel incorrect.');
  if (msg.includes('New password should be different')) return tr('Le nouveau mot de passe doit être différent de l\'ancien.');
  if (msg.includes('Password should be at least')) return tr('Le mot de passe doit contenir au moins 8 caractères.');
  return msg;
}

export default function SecurityScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword]         = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent]   = useState(false);
  const [showNew, setShowNew]           = useState(false);
  const [showConfirm, setShowConfirm]   = useState(false);

  const [loading, setLoading]     = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);

  const strength = getStrength(newPassword);
  const sColor = strengthColor(strength, theme);

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      return Alert.alert(tr('Champs requis'), tr('Remplissez tous les champs.'));
    }
    if (newPassword.length < 8) {
      return Alert.alert(tr('Mot de passe trop court'), tr('Le mot de passe doit contenir au moins 8 caractères.'));
    }
    if (newPassword !== confirmPassword) {
      return Alert.alert(tr('Erreur'), tr('Les mots de passe ne correspondent pas.'));
    }
    if (newPassword === currentPassword) {
      return Alert.alert(tr('Erreur'), tr('Le nouveau mot de passe doit être différent de l\'ancien.'));
    }

    setLoading(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user!.email!,
        password: currentPassword,
      });
      if (signInError) {
        Alert.alert(tr('Erreur'), tr('Mot de passe actuel incorrect.'));
        setLoading(false);
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) {
        Alert.alert(tr('Erreur'), localizeError(updateError.message));
        setLoading(false);
        return;
      }

      // Revoke every other session (this device stays signed in)
      await supabase.auth.signOut({ scope: 'others' });

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert(tr('Mot de passe modifié'), tr('Vos autres appareils ont été déconnectés.'), [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (err: any) {
      logger.captureError('security_change_password', err);
      Alert.alert(tr('Erreur'), tr('Une erreur inattendue est survenue. Veuillez réessayer.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSignOutAll = () => {
    Alert.alert(
      tr('Déconnecter tous les appareils'),
      tr('Vous serez déconnecté de tous les appareils où vous êtes connecté. Continuer ?'),
      [
        { text: tr('Annuler'), style: 'cancel' },
        {
          text: tr('Déconnecter'),
          style: 'destructive',
          onPress: async () => {
            setLogoutLoading(true);
            try {
              await supabase.auth.signOut({ scope: 'global' });
              router.replace('/auth/landing');
            } catch (err: any) {
              logger.captureError('security_signout_all', err);
              Alert.alert(tr('Erreur'), tr('Impossible de déconnecter tous les appareils.'));
            } finally {
              setLogoutLoading(false);
            }
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Sécurité')} />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

          {/* ── Section 1 : Modifier le mot de passe ── */}
          <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>{tr('Modifier le mot de passe')}</Text>

          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>

            {/* Mot de passe actuel */}
            <View style={styles.fieldWrap}>
              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Mot de passe actuel')}</Text>
              <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Lock size={17} color={theme.textMuted} strokeWidth={1.8} />
                <TextInput
                  style={[styles.input, { color: theme.textPrimary }]}
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  placeholder="••••••••"
                  placeholderTextColor={theme.textMuted}
                  secureTextEntry={!showCurrent}
                  autoCapitalize="none"
                />
                <TouchableOpacity onPress={() => setShowCurrent(p => !p)} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  {showCurrent
                    ? <EyeOff size={17} color={theme.textMuted} strokeWidth={1.8} />
                    : <Eye    size={17} color={theme.textMuted} strokeWidth={1.8} />
                  }
                </TouchableOpacity>
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            {/* Nouveau mot de passe */}
            <View style={styles.fieldWrap}>
              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Nouveau mot de passe')}</Text>
              <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Lock size={17} color={theme.textMuted} strokeWidth={1.8} />
                <TextInput
                  style={[styles.input, { color: theme.textPrimary }]}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder={tr('Min. 8 caractères')}
                  placeholderTextColor={theme.textMuted}
                  secureTextEntry={!showNew}
                  autoCapitalize="none"
                />
                <TouchableOpacity onPress={() => setShowNew(p => !p)} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  {showNew
                    ? <EyeOff size={17} color={theme.textMuted} strokeWidth={1.8} />
                    : <Eye    size={17} color={theme.textMuted} strokeWidth={1.8} />
                  }
                </TouchableOpacity>
              </View>

              {/* Strength indicator */}
              {newPassword.length > 0 && (
                <View style={styles.strengthWrap}>
                  <View style={[styles.strengthTrack, { backgroundColor: theme.border }]}>
                    <View style={[styles.strengthBar, { width: strengthWidth(strength) as any, backgroundColor: sColor }]} />
                  </View>
                  <Text style={[styles.strengthLabel, { color: sColor }]}>
                    {strengthLabel(strength)}
                  </Text>
                </View>
              )}
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            {/* Confirmer */}
            <View style={styles.fieldWrap}>
              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Confirmer le nouveau mot de passe')}</Text>
              <View style={[
                styles.inputWrap,
                { backgroundColor: theme.surface, borderColor: theme.border },
                confirmPassword.length > 0 && confirmPassword !== newPassword && { borderColor: theme.danger + '80' },
              ]}>
                <Lock size={17} color={theme.textMuted} strokeWidth={1.8} />
                <TextInput
                  style={[styles.input, { color: theme.textPrimary }]}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="••••••••"
                  placeholderTextColor={theme.textMuted}
                  secureTextEntry={!showConfirm}
                  autoCapitalize="none"
                />
                <TouchableOpacity onPress={() => setShowConfirm(p => !p)} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  {showConfirm
                    ? <EyeOff size={17} color={theme.textMuted} strokeWidth={1.8} />
                    : <Eye    size={17} color={theme.textMuted} strokeWidth={1.8} />
                  }
                </TouchableOpacity>
              </View>
              {confirmPassword.length > 0 && confirmPassword !== newPassword && (
                <Text style={[styles.fieldError, { color: theme.danger }]}>{tr('Les mots de passe ne correspondent pas')}</Text>
              )}
            </View>

          </View>

          <TouchableOpacity
            style={[styles.btnPrimary, { backgroundColor: theme.accent, shadowColor: theme.accent }, loading && styles.btnDisabled]}
            onPress={handleChangePassword}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading
              ? <ActivityIndicator color="#fff" size="small" />
              : <Text style={[styles.btnPrimaryText, { color: theme.buttonText }]}>{tr('Modifier le mot de passe')}</Text>
            }
          </TouchableOpacity>

          {/* ── Section 2 : Informations de sécurité ── */}
          <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>{tr('Informations de sécurité')}</Text>

          {/* Card conseils */}
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.infoCardHeader}>
              <View style={[styles.infoCardIconBox, { backgroundColor: theme.accent + '20' }]}>
                <ShieldCheck size={20} color={theme.accent} strokeWidth={2} />
              </View>
              <Text style={[styles.infoCardTitle, { color: theme.textPrimary }]}>{tr('Conseils pour un mot de passe sécurisé')}</Text>
            </View>
            {[
              tr('Au moins 8 caractères'),
              tr('Mélanger majuscules, minuscules, chiffres et symboles'),
              tr('Ne pas utiliser un mot de passe déjà utilisé ailleurs'),
              tr('Ne jamais partager votre mot de passe'),
            ].map((tip, i) => (
              <View key={i} style={styles.tipRow}>
                <View style={[styles.tipDot, { backgroundColor: theme.accent }]} />
                <Text style={[styles.tipText, { color: theme.textSecondary }]}>{tip}</Text>
              </View>
            ))}
          </View>

          {/* Card activité */}
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.infoCardHeader}>
              <View style={[styles.infoCardIconBox, { backgroundColor: theme.warning + '20' }]}>
                <Clock size={20} color={theme.warning} strokeWidth={2} />
              </View>
              <Text style={[styles.infoCardTitle, { color: theme.textPrimary }]}>{tr('Activité du compte')}</Text>
            </View>
            <Text style={[styles.infoCardBody, { color: theme.textSecondary }]}>
              {tr('Après un changement de mot de passe, vos autres appareils sont déconnectés ; celui-ci reste connecté.')}</Text>
          </View>

          {/* ── Section 3 : Déconnexion globale ── */}
          <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>{tr('Sessions actives')}</Text>

          <TouchableOpacity
            style={[styles.btnDanger, { borderColor: theme.danger + '60' }]}
            onPress={handleSignOutAll}
            disabled={logoutLoading}
            activeOpacity={0.8}
          >
            {logoutLoading
              ? <ActivityIndicator color={theme.danger} size="small" />
              : (
                <>
                  <LogOut size={18} color={theme.danger} strokeWidth={2} />
                  <Text style={[styles.btnDangerText, { color: theme.danger }]}>{tr('Déconnecter tous les appareils')}</Text>
                </>
              )
            }
          </TouchableOpacity>

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  scroll: { paddingHorizontal: Space.md, paddingTop: Space.lg },

  sectionLabel: {
    fontSize: FontSize.xs, fontWeight: '600', textTransform: 'uppercase',
    letterSpacing: 1, marginBottom: 10, marginTop: Space.lg,
  },

  card: {
    borderRadius: Radius.md, borderWidth: 1, padding: Space.md, gap: 4, marginBottom: 4,
  },

  fieldWrap: { gap: 8, paddingVertical: 6 },
  fieldLabel: { fontSize: FontSize.sm, fontWeight: '600' },
  fieldError: { fontSize: 12, marginTop: 4 },

  inputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderWidth: 1, borderRadius: Radius.md,
    paddingHorizontal: Space.md, paddingVertical: 13,
  },
  input: { flex: 1, fontSize: FontSize.md },

  divider: { height: 1, marginVertical: 4 },

  strengthWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  strengthTrack: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
  strengthBar: { height: '100%', borderRadius: 2 },
  strengthLabel: { fontSize: 12, fontWeight: '600', width: 44, textAlign: 'right' },

  btnPrimary: {
    borderRadius: Radius.md, paddingVertical: 16, alignItems: 'center',
    marginTop: Space.md, marginBottom: 4,
    shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.4, shadowRadius: 14, elevation: 7,
  },
  btnDisabled: { opacity: 0.5 },
  btnPrimaryText: { fontSize: FontSize.md, fontWeight: '700' },

  infoCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: Space.sm },
  infoCardIconBox: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  infoCardTitle: { flex: 1, fontSize: FontSize.md, fontWeight: '700' },
  infoCardBody: { fontSize: FontSize.sm, lineHeight: 20 },

  tipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 3 },
  tipDot: { width: 6, height: 6, borderRadius: 3, marginTop: 6, flexShrink: 0 },
  tipText: { flex: 1, fontSize: FontSize.sm, lineHeight: 20 },

  btnDanger: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 10, borderWidth: 1.5, borderRadius: Radius.md,
    paddingVertical: 15, marginBottom: 4,
  },
  btnDangerText: { fontSize: FontSize.md, fontWeight: '700' },
});
