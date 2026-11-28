import { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, Alert, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { ShieldCheck, User, MapPin, CreditCard, TriangleAlert as AlertTriangle, Clock, CircleCheck } from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { logger } from '../../src/lib/logger';
import { Radius } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';

import { tr } from '../../src/i18n/tr';
interface PersonalData {
  first_name: string;
  last_name: string;
  email_contact: string;
  address_line1: string;
  address_line2: string;
  postal_code: string;
  city: string;
  country: string;
  iban: string;
  bic: string;
  bank_name: string;
  account_holder: string;
  rib_verified: boolean;
}

const EMPTY: PersonalData = {
  first_name: '', last_name: '', email_contact: '',
  address_line1: '', address_line2: '', postal_code: '', city: '', country: tr('France'),
  iban: '', bic: '', bank_name: '', account_holder: '', rib_verified: false,
};

function formatIBAN(value: string): string {
  const clean = value.replace(/\s/g, '').toUpperCase();
  return clean.match(/.{1,4}/g)?.join(' ') ?? clean;
}

interface InputFieldProps {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  keyboardType?: 'default' | 'email-address' | 'number-pad';
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  maxLength?: number;
  note?: string;
  icon?: React.ComponentType<{ size: number; color: string; strokeWidth: number }>;
}

function InputField({
  label, value, onChangeText, placeholder,
  keyboardType = 'default', autoCapitalize = 'sentences',
  maxLength, note, icon: Icon,
}: InputFieldProps) {
  const { theme } = useTheme();
  return (
    <View style={styles.fieldContainer}>
      <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{label}</Text>
      <View style={[styles.inputWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {Icon && <Icon size={16} color={theme.textMuted} strokeWidth={1.8} />}
        <TextInput
          style={[styles.input, { color: theme.textPrimary }]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.textMuted}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          maxLength={maxLength}
        />
      </View>
      {note && <Text style={[styles.fieldNote, { color: theme.textMuted }]}>{note}</Text>}
    </View>
  );
}

function SectionHeader({
  icon: Icon, title, color,
}: {
  icon: React.ComponentType<{ size: number; color: string; strokeWidth: number }>;
  title: string;
  color?: string;
}) {
  const { theme } = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <Icon size={16} color={color ?? theme.accent} strokeWidth={2} />
      <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>{title}</Text>
    </View>
  );
}

export default function PersonalDataScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [form, setForm] = useState<PersonalData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from('user_personal_data')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();
      if (data) setForm(data as PersonalData);
      setLoading(false);
    })();
  }, [user]);

  const set = (field: keyof PersonalData) => (value: string) =>
    setForm(prev => ({ ...prev, [field]: value }));

  const save = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('user_personal_data')
        .upsert({ ...form, user_id: user.id }, { onConflict: 'user_id' });
      if (error) throw error;
      Alert.alert(tr('Enregistré'), tr('Vos données ont été sauvegardées.'));
    } catch (err) {
      logger.captureError('personal_data_save', err);
      Alert.alert(tr('Erreur'), tr('Impossible de sauvegarder vos données.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.loadingWrap, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Données personnelles')} />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >

          {/* Security banner */}
          <View style={[styles.securityBanner, { backgroundColor: theme.accent + '12', borderColor: theme.accent + '25' }]}>
            <ShieldCheck size={18} color={theme.accent} strokeWidth={2} />
            <Text style={[styles.securityText, { color: theme.textSecondary }]}>
              {tr('Vos données sont chiffrées et uniquement utilisées pour la facturation et les virements. Elles ne sont jamais partagées avec des tiers.')}</Text>
          </View>

          {/* ── Section 1: Identité ── */}
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <SectionHeader icon={User} title={tr('Identité')} />
            <View style={styles.fields}>
              <InputField
                label={tr('Prénom')}
                value={form.first_name}
                onChangeText={set('first_name')}
                placeholder={tr('Jean')}
                autoCapitalize="words"
              />
              <InputField
                label={tr('Nom')}
                value={form.last_name}
                onChangeText={set('last_name')}
                placeholder={tr('Dupont')}
                autoCapitalize="words"
              />
              <InputField
                label={tr('Email de contact')}
                value={form.email_contact}
                onChangeText={set('email_contact')}
                placeholder="jean.dupont@email.com"
                keyboardType="email-address"
                autoCapitalize="none"
                note={tr('Peut être différent de votre email de connexion. Utilisé pour les factures.')}
              />
            </View>
          </View>

          {/* ── Section 2: Adresse ── */}
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <SectionHeader icon={MapPin} title={tr('Adresse')} color={theme.gold} />
            <View style={styles.fields}>
              <InputField
                label={tr('Adresse')}
                value={form.address_line1}
                onChangeText={set('address_line1')}
                placeholder={tr('12 rue de la Paix')}
                autoCapitalize="words"
              />
              <InputField
                label={tr('Complément')}
                value={form.address_line2}
                onChangeText={set('address_line2')}
                placeholder={tr('Appartement, étage… (optionnel)')}
                autoCapitalize="words"
              />
              <View style={styles.twoCol}>
                <View style={styles.twoColLeft}>
                  <InputField
                    label={tr('Code postal')}
                    value={form.postal_code}
                    onChangeText={set('postal_code')}
                    placeholder="75001"
                    keyboardType="number-pad"
                    maxLength={5}
                  />
                </View>
                <View style={styles.twoColRight}>
                  <InputField
                    label={tr('Ville')}
                    value={form.city}
                    onChangeText={set('city')}
                    placeholder={tr('Paris')}
                    autoCapitalize="words"
                  />
                </View>
              </View>
              <InputField
                label={tr('Pays')}
                value={form.country}
                onChangeText={set('country')}
                placeholder={tr('France')}
                autoCapitalize="words"
              />
            </View>
          </View>

          {/* ── Section 3: RIB / Coordonnées bancaires ── */}
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <SectionHeader icon={CreditCard} title={tr('Coordonnées bancaires')} color={theme.success} />

            {/* Warning banner */}
            <View style={[styles.warnBanner, { backgroundColor: theme.gold + '10', borderColor: theme.gold + '25' }]}>
              <AlertTriangle size={15} color={theme.gold} strokeWidth={2} />
              <Text style={[styles.warnText, { color: theme.textSecondary }]}>
                {tr('Ces informations sont utilisées uniquement pour recevoir vos paiements. Vérifiez bien chaque champ avant de sauvegarder.')}</Text>
            </View>

            <View style={styles.fields}>
              <InputField
                label={tr('Titulaire du compte')}
                value={form.account_holder}
                onChangeText={set('account_holder')}
                placeholder={tr('Jean Dupont')}
                autoCapitalize="words"
              />
              <InputField
                label="IBAN"
                value={form.iban}
                onChangeText={v => setForm(prev => ({ ...prev, iban: formatIBAN(v) }))}
                placeholder={tr('FR76 3000 6000 0112 3456 7890 189')}
                autoCapitalize="characters"
              />
              <InputField
                label={tr('BIC / SWIFT')}
                value={form.bic}
                onChangeText={set('bic')}
                placeholder="BNPAFRPP"
                autoCapitalize="characters"
                maxLength={11}
              />
              <InputField
                label={tr('Nom de la banque')}
                value={form.bank_name}
                onChangeText={set('bank_name')}
                placeholder={tr('BNP Paribas')}
                autoCapitalize="words"
              />
            </View>

            {/* RIB verification badge */}
            <View style={styles.ribStatusRow}>
              {form.rib_verified ? (
                <View style={[styles.ribBadge, { backgroundColor: theme.success + '18', borderColor: theme.success + '40' }]}>
                  <CircleCheck size={13} color={theme.success} strokeWidth={2} />
                  <Text style={[styles.ribBadgeText, { color: theme.success }]}>{tr('Vérifié')}</Text>
                </View>
              ) : (
                <View style={[styles.ribBadge, { backgroundColor: theme.gold + '15', borderColor: theme.gold + '35' }]}>
                  <Clock size={13} color={theme.gold} strokeWidth={2} />
                  <Text style={[styles.ribBadgeText, { color: theme.gold }]}>{tr('Non vérifié')}</Text>
                </View>
              )}
              <Text style={[styles.ribNote, { color: theme.textMuted }]}>
                {tr('La vérification est effectuée par notre équipe sous 48h.')}</Text>
            </View>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>

      {/* Sticky footer */}
      <View style={[styles.stickyFooter, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.saveBtn, { backgroundColor: theme.accent, shadowColor: theme.accent }, saving && { opacity: 0.5 }]}
          onPress={save}
          disabled={saving}
          activeOpacity={0.85}
        >
          {saving
            ? <ActivityIndicator color={theme.buttonText} size="small" />
            : <Text style={[styles.saveBtnText, { color: theme.buttonText }]}>{tr('Enregistrer')}</Text>
          }
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  scroll: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 100 },

  securityBanner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    borderRadius: Radius.md, borderWidth: 1, padding: 14, marginBottom: 16,
  },
  securityText: { flex: 1, fontSize: 13, lineHeight: 19 },

  card: {
    borderRadius: Radius.md, borderWidth: 1, padding: 16, marginBottom: 14,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  sectionTitle: { fontSize: 15, fontWeight: '700' },

  fields: { gap: 14 },

  fieldContainer: { gap: 6 },
  fieldLabel: { fontSize: 13, fontWeight: '600' },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderWidth: 1,
    borderRadius: Radius.md, paddingHorizontal: 14, paddingVertical: 13,
  },
  input: { flex: 1, fontSize: 15 },
  fieldNote: { fontSize: 11, lineHeight: 16 },

  twoCol: { flexDirection: 'row', gap: 10 },
  twoColLeft: { width: 100 },
  twoColRight: { flex: 1 },

  warnBanner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    borderRadius: 12, borderWidth: 1, padding: 12, marginBottom: 14,
  },
  warnText: { flex: 1, fontSize: 12, lineHeight: 18 },

  ribStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  ribBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    borderRadius: 20, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5,
  },
  ribBadgeText: { fontSize: 12, fontWeight: '700' },
  ribNote: { flex: 1, fontSize: 11, lineHeight: 16 },

  stickyFooter: {
    padding: 16,
    paddingBottom: Platform.OS === 'ios' ? 24 : 16,
    borderTopWidth: 1,
  },
  saveBtn: {
    borderRadius: Radius.md,
    paddingVertical: 16,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 6,
  },
  saveBtnText: { fontSize: 16, fontWeight: '700' },
});
