import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { useSkipVerificationForRole } from '../../src/hooks/useSkipVerificationForRole'; // CLIENT_BYPASS:
import { HAS_SOCIAL_VERIFICATION } from '../../src/lib/socialPlatforms';
import { NICHES_INFLUENCER, NICHES_MERCHANT, OBJECTIVES_INFLUENCER, OBJECTIVES_MERCHANT, UserRole } from '../../src/lib/database.types';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius } from '../../src/lib/theme';
import { Star, Store, Check, User, Building2, Lock } from 'lucide-react-native';

import { tr } from '../../src/i18n/tr';
// Merchant flow has an extra account-type step (step 2), pushing niche to 3 and objectives to 4
const STEPS_INFLUENCER = 4;
const STEPS_MERCHANT = 5;

export default function OnboardingScreen() {
  const { user, refreshProfile } = useAuth();
  const { theme, isDark } = useTheme();
  const [step, setStep] = useState(0);
  const [role, setRole] = useState<UserRole | ''>('');
  const [name, setName] = useState('');
  const [niche, setNiche] = useState('');
  const [objectives, setObjectives] = useState<string[]>([]);
  const [bio, setBio] = useState('');
  const [accountType, setAccountType] = useState<'individual' | 'professional' | null>(null);
  const [siret, setSiret] = useState('');
  const [saving, setSaving] = useState(false);

  const { shouldSkipVerification } = useSkipVerificationForRole(role ? { role: role as 'influencer' | 'client' } : null); // CLIENT_BYPASS: ligne unique

  const isMerchant = role === 'merchant';
  const totalSteps = isMerchant ? STEPS_MERCHANT : STEPS_INFLUENCER;

  const niches = role === 'influencer' ? NICHES_INFLUENCER : NICHES_MERCHANT;
  const objectivesList = role === 'influencer' ? OBJECTIVES_INFLUENCER : OBJECTIVES_MERCHANT;

  const toggleObjective = (o: string) => {
    setObjectives((prev) => prev.includes(o) ? prev.filter((x) => x !== o) : prev.length < 3 ? [...prev, o] : prev);
  };

  const isNextDisabled = () => {
    if (saving) return true;
    // Merchant account-type step
    if (isMerchant && step === 2) {
      if (!accountType) return true;
      if (accountType === 'professional' && siret.length !== 14) return true;
    }
    return false;
  };

  const next = () => {
    if (step === 0 && !role) return Alert.alert(tr('Choisissez un rôle'));
    if (step === 1 && !name.trim()) return Alert.alert(tr('Entrez votre nom'));
    if (step < totalSteps - 1) setStep((s) => s + 1);
    else finalize();
  };

  const finalize = async () => {
    if (!user) return;
    setSaving(true);

    const { error } = await supabase.from('profiles').upsert({
      id: user.id, role, display_name: name.trim(), niche, objectives, bio: bio.trim(), onboarding_completed: true,
    });

    if (!error && isMerchant && accountType) {
      await supabase.from('profiles').update({
        account_type: accountType,
        siret: accountType === 'professional' ? siret : null,
      }).eq('id', user.id);
    }

    setSaving(false);
    if (error) { Alert.alert(tr('Erreur'), error.message); return; }
    await refreshProfile();

    if (shouldSkipVerification || !HAS_SOCIAL_VERIFICATION) {
      router.replace('/(tabs)'); // CLIENT_BYPASS: les clients passent directement à l'app
    } else {
      router.replace('/auth/verify-identity');
    }
  };

  // Niche step index differs between roles
  const nicheStep = isMerchant ? 3 : 2;
  const objectivesStep = isMerchant ? 4 : 3;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={[styles.orb, { backgroundColor: theme.accent }]} />

      {/* Progress */}
      <View style={styles.progressWrap}>
        <View style={[styles.progressTrack, { backgroundColor: theme.surface }]}>
          <View style={[styles.progressFill, { width: `${((step + 1) / totalSteps) * 100}%` as any, backgroundColor: theme.accent }]} />
        </View>
        <Text style={[styles.stepCount, { color: theme.textMuted }]}>{step + 1} / {totalSteps}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

        {/* ── Step 0 : Rôle ── */}
        {step === 0 && (
          <View style={styles.stepContent}>
            <Text style={[styles.stepTitle, { color: theme.textPrimary }]}>{tr('Quel est votre profil ?')}</Text>
            <Text style={[styles.stepSub, { color: theme.textSecondary }]}>{tr('Choisissez votre rôle sur World Pub')}</Text>
            <View style={styles.roleGrid}>
              {([
                { value: 'influencer', Icon: Star,  title: tr('Créateur / Influenceur'), desc: tr('Proposez vos services et monétisez votre audience') },
                { value: 'merchant',   Icon: Store, title: tr('Marque / Annonceur'),     desc: tr('Trouvez des créateurs et lancez vos campagnes') },
              ] as const).map(({ value, Icon, title, desc }) => (
                <TouchableOpacity
                  key={value}
                  style={[styles.roleCard, { borderColor: theme.border, backgroundColor: theme.surface }, role === value && { borderColor: theme.accent, backgroundColor: theme.accent + '15' }]}
                  onPress={() => setRole(value)}
                  activeOpacity={0.8}
                >
                  <View style={[styles.roleIconBox, { backgroundColor: theme.surfaceSecondary }, role === value && { backgroundColor: theme.accent }]}>
                    <Icon size={26} color={role === value ? '#fff' : theme.textSecondary} strokeWidth={1.8} />
                  </View>
                  <Text style={[styles.roleTitle, { color: theme.textPrimary }, role === value && { color: theme.accent }]}>{title}</Text>
                  <Text style={[styles.roleDesc, { color: theme.textSecondary }]}>{desc}</Text>
                  {role === value && (
                    <View style={[styles.roleCheck, { backgroundColor: theme.accent }]}>
                      <Check size={14} color="#fff" strokeWidth={2.5} />
                    </View>
                  )}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* ── Step 1 : Nom / Bio ── */}
        {step === 1 && (
          <View style={styles.stepContent}>
            <Text style={[styles.stepTitle, { color: theme.textPrimary }]}>{tr('Comment vous appelez-vous ?')}</Text>
            <Text style={[styles.stepSub, { color: theme.textSecondary }]}>{tr('Ce nom sera visible sur votre profil public')}</Text>
            <TextInput
              style={[styles.inputLarge, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]}
              value={name}
              onChangeText={setName}
              placeholder={role === 'influencer' ? tr('Votre nom ou pseudo') : tr('Nom de votre marque')}
              placeholderTextColor={theme.textMuted}
              autoFocus
            />
            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Bio courte (optionnel)')}</Text>
            <TextInput
              style={[styles.inputBase, { height: 90, textAlignVertical: 'top', backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]}
              value={bio}
              onChangeText={setBio}
              placeholder={tr('Présentez-vous en quelques mots...')}
              placeholderTextColor={theme.textMuted}
              multiline
            />
          </View>
        )}

        {/* ── Step 2 (merchant only) : Type de compte ── */}
        {isMerchant && step === 2 && (
          <View style={styles.stepContent}>
            <Text style={[styles.stepTitle, { color: theme.textPrimary }]}>{tr('Tu es...')}</Text>
            <Text style={[styles.stepSub, { color: theme.textSecondary }]}>{tr('Choisissez votre type de compte')}</Text>

            {/* Particulier */}
            <TouchableOpacity
              onPress={() => setAccountType('individual')}
              style={[
                styles.accountCard,
                { borderColor: accountType === 'individual' ? theme.accent : theme.border, backgroundColor: accountType === 'individual' ? theme.accent + '15' : theme.surface },
              ]}
              activeOpacity={0.8}
            >
              <View style={[styles.accountIconBox, { backgroundColor: accountType === 'individual' ? theme.accent : theme.surfaceSecondary }]}>
                <User size={22} color={accountType === 'individual' ? '#fff' : theme.textSecondary} strokeWidth={1.8} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.accountTitle, { color: theme.textPrimary }, accountType === 'individual' && { color: theme.accent }]}>{tr('Particulier')}</Text>
                <Text style={[styles.accountDesc, { color: theme.textSecondary }]}>{tr('Je représente ma propre marque personnelle')}</Text>
              </View>
              {accountType === 'individual' && (
                <View style={[styles.accountCheck, { backgroundColor: theme.accent }]}>
                  <Check size={13} color="#fff" strokeWidth={2.5} />
                </View>
              )}
            </TouchableOpacity>

            {/* Professionnel */}
            <TouchableOpacity
              onPress={() => setAccountType('professional')}
              style={[
                styles.accountCard,
                { borderColor: accountType === 'professional' ? theme.accent : theme.border, backgroundColor: accountType === 'professional' ? theme.accent + '15' : theme.surface },
              ]}
              activeOpacity={0.8}
            >
              <View style={[styles.accountIconBox, { backgroundColor: accountType === 'professional' ? theme.accent : theme.surfaceSecondary }]}>
                <Building2 size={22} color={accountType === 'professional' ? '#fff' : theme.textSecondary} strokeWidth={1.8} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.accountTitle, { color: theme.textPrimary }, accountType === 'professional' && { color: theme.accent }]}>{tr('Professionnel')}</Text>
                <Text style={[styles.accountDesc, { color: theme.textSecondary }]}>{tr('Entreprise, agence ou auto-entrepreneur')}</Text>
              </View>
              {accountType === 'professional' && (
                <View style={[styles.accountCheck, { backgroundColor: theme.accent }]}>
                  <Check size={13} color="#fff" strokeWidth={2.5} />
                </View>
              )}
            </TouchableOpacity>

            {/* SIRET field (professional only) */}
            {accountType === 'professional' && (
              <View style={styles.siretWrap}>
                <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Numéro SIRET')}</Text>
                <TextInput
                  value={siret}
                  onChangeText={(v) => setSiret(v.replace(/\D/g, '').slice(0, 14))}
                  keyboardType="numeric"
                  maxLength={14}
                  placeholder="12345678901234"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.siretInput,
                    {
                      backgroundColor: theme.surface,
                      borderColor: siret.length === 14 ? theme.success : theme.border,
                      color: theme.textPrimary,
                    },
                  ]}
                />
                <View style={styles.siretNote}>
                  <Lock size={12} color={theme.textMuted} strokeWidth={2} />
                  <Text style={[styles.siretNoteText, { color: theme.textMuted }]}>{tr('Confidentiel — non affiché sur ton profil public')}</Text>
                </View>
                {siret.length > 0 && siret.length < 14 && (
                  <Text style={[styles.siretError, { color: theme.danger }]}>
                    {tr('Le SIRET doit contenir 14 chiffres (')}{14 - siret.length} {tr(' restants)')}</Text>
                )}
              </View>
            )}
          </View>
        )}

        {/* ── Niche / Secteur ── */}
        {step === nicheStep && (
          <View style={styles.stepContent}>
            <Text style={[styles.stepTitle, { color: theme.textPrimary }]}>{role === 'influencer' ? tr('Votre niche') : tr('Votre secteur')}</Text>
            <Text style={[styles.stepSub, { color: theme.textSecondary }]}>{tr('Sélectionnez votre domaine principal')}</Text>
            <View style={styles.tagGrid}>
              {niches.map((n) => (
                <TouchableOpacity key={n} style={[styles.tag, { borderColor: theme.border, backgroundColor: theme.surface }, niche === n && { borderColor: theme.accent, backgroundColor: theme.accent + '20' }]} onPress={() => setNiche(n)} activeOpacity={0.75}>
                  <Text style={[styles.tagText, { color: theme.textSecondary }, niche === n && { color: theme.accent, fontWeight: '700' }]}>{tr(n)}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* ── Objectifs ── */}
        {step === objectivesStep && (
          <View style={styles.stepContent}>
            <Text style={[styles.stepTitle, { color: theme.textPrimary }]}>{tr('Vos objectifs')}</Text>
            <Text style={[styles.stepSub, { color: theme.textSecondary }]}>{tr('Sélectionnez jusqu\'à 3 objectifs principaux')}</Text>
            <View style={styles.tagGrid}>
              {objectivesList.map((o) => (
                <TouchableOpacity key={o} style={[styles.tag, { borderColor: theme.border, backgroundColor: theme.surface }, objectives.includes(o) && { borderColor: theme.accent, backgroundColor: theme.accent + '20' }]} onPress={() => toggleObjective(o)} activeOpacity={0.75}>
                  <Text style={[styles.tagText, { color: theme.textSecondary }, objectives.includes(o) && { color: theme.accent, fontWeight: '700' }]}>{tr(o)}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

      </ScrollView>

      <View style={[styles.footer, { borderTopColor: theme.border }]}>
        {step > 0 && (
          <TouchableOpacity style={[styles.btnBack, { borderColor: theme.border, backgroundColor: theme.surface }]} onPress={() => setStep((s) => s - 1)}>
            <Text style={[styles.btnBackText, { color: theme.textSecondary }]}>{tr('Retour')}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.btnNext, { backgroundColor: theme.accent, shadowColor: theme.accent }, isNextDisabled() && { opacity: 0.4 }]}
          onPress={next}
          disabled={isNextDisabled()}
          activeOpacity={0.85}
        >
          <Text style={styles.btnNextText}>
            {step === totalSteps - 1 ? (saving ? tr('Enregistrement...') : tr('Terminer')) : tr('Continuer')}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  orb: { position: 'absolute', top: -60, right: -80, width: 240, height: 240, borderRadius: 120, opacity: 0.12 },

  progressWrap: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 24, paddingTop: 16, paddingBottom: 8 },
  progressTrack: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 2 },
  stepCount: { fontSize: 12, fontWeight: '600', width: 32, textAlign: 'right' },

  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 20 },
  stepContent: { paddingTop: 28, gap: 4 },
  stepTitle: { fontSize: 28, fontWeight: '800', marginBottom: 6, letterSpacing: -0.5 },
  stepSub: { fontSize: 15, marginBottom: 28, lineHeight: 22 },

  roleGrid: { gap: 14 },
  roleCard: { borderWidth: 1.5, borderRadius: Radius.lg, padding: 20, alignItems: 'center', gap: 10, position: 'relative' },
  roleIconBox: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  roleTitle: { fontSize: 17, fontWeight: '700' },
  roleDesc: { fontSize: 13, textAlign: 'center', lineHeight: 18 },
  roleCheck: { position: 'absolute', top: 12, right: 12, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },

  // Account type step
  accountCard: {
    borderWidth: 1.5, borderRadius: 14, padding: 18, marginBottom: 10,
    flexDirection: 'row', alignItems: 'center', gap: 14, position: 'relative',
  },
  accountIconBox: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  accountTitle: { fontSize: 16, fontWeight: '700', marginBottom: 2 },
  accountDesc: { fontSize: 13, lineHeight: 18 },
  accountCheck: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },

  siretWrap: { marginTop: 20, gap: 8 },
  siretInput: {
    borderWidth: 1, borderRadius: 12, padding: 14,
    fontSize: 16, letterSpacing: 2,
  },
  siretNote: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  siretNoteText: { fontSize: 12 },
  siretError: { fontSize: 13, marginTop: 2 },

  fieldLabel: { fontSize: 13, fontWeight: '600', marginBottom: 8, marginTop: 16 },
  inputBase: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 16, paddingVertical: 14, fontSize: 15 },
  inputLarge: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 16, paddingVertical: 16, fontSize: 20, fontWeight: '600', marginBottom: 16 },

  tagGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tag: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1.5 },
  tagText: { fontSize: 13, fontWeight: '500' },

  footer: { flexDirection: 'row', gap: 12, padding: 24, paddingTop: 12, borderTopWidth: 1 },
  btnBack: { flex: 1, borderRadius: Radius.md, paddingVertical: 15, alignItems: 'center', borderWidth: 1 },
  btnBackText: { fontSize: 16, fontWeight: '600' },
  btnNext: { flex: 2, borderRadius: Radius.md, paddingVertical: 15, alignItems: 'center', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 12, elevation: 6 },
  btnNextText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
