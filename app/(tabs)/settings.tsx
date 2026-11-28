import { useCallback, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, Image, Alert, Modal,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ChevronRight, Check as CheckIcon, X } from 'lucide-react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius, Space, FontSize } from '../../src/lib/theme';
import { useTranslation } from 'react-i18next';
import { changeLanguage } from '../../src/i18n';

import { tr } from '../../src/i18n/tr';
const LANGUAGES = [
  { code: 'fr', label: tr('Français'),  flag: '🇫🇷' },
  { code: 'en', label: tr('English'),   flag: '🇬🇧' },
];

// ── Reusable components ───────────────────────────────────────────────────────

function SectionTitle({ children, danger }: { children: string; danger?: boolean }) {
  const { theme } = useTheme();
  return (
    <Text style={[styles.sectionTitle, { color: danger ? theme.danger : theme.textSecondary }]}>
      {children}
    </Text>
  );
}

function SettingsCard({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  return <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>{children}</View>;
}

interface RowProps {
  ionicon: string;
  iconColor?: string;
  label: string;
  value?: string;
  valueBadge?: { text: string; color: string };
  onPress?: () => void;
  danger?: boolean;
  last?: boolean;
}

function SettingsRow({ ionicon, iconColor, label, value, valueBadge, onPress, danger, last }: RowProps) {
  const { theme } = useTheme();
  const color = iconColor ?? (danger ? theme.danger : theme.textSecondary);
  return (
    <TouchableOpacity
      style={[styles.row, !last && { borderBottomWidth: 1, borderBottomColor: theme.border }]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Ionicons name={ionicon as any} size={22} color={color} style={styles.rowIcon} />
      <Text style={[styles.rowLabel, { color: danger ? theme.danger : theme.textPrimary }]}>{label}</Text>
      <View style={styles.rowRight}>
        {valueBadge ? (
          <View style={[styles.badge, { borderColor: valueBadge.color + '44', backgroundColor: valueBadge.color + '18' }]}>
            <Text style={[styles.badgeText, { color: valueBadge.color }]}>{valueBadge.text}</Text>
          </View>
        ) : value ? (
          <Text style={[styles.rowValue, { color: theme.textSecondary }]}>{value}</Text>
        ) : null}
        {!danger && <ChevronRight size={16} color={theme.textMuted} strokeWidth={2} />}
      </View>
    </TouchableOpacity>
  );
}

// ── Theme picker ──────────────────────────────────────────────────────────────

function ThemePicker() {
  const { mode, setMode, theme } = useTheme();

  const options = [
    { id: 'dark' as const,       icon: '🌙', label: tr('Sombre'),      desc: tr('Thème violet foncé (par défaut)') },
    { id: 'blackwhite' as const, icon: '🤍', label: tr('Noir & Blanc'), desc: tr('Thème monochrome, sans couleur') },
  ];

  return (
    <View style={[styles.themePickerCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      {options.map((opt, i) => {
        const active = mode === opt.id;
        return (
          <TouchableOpacity
            key={opt.id}
            style={[
              styles.themeOption,
              active && { backgroundColor: theme.accentLight },
              i < options.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.border },
            ]}
            onPress={() => setMode(opt.id)}
            activeOpacity={0.7}
          >
            <Text style={styles.themeOptionIcon}>{opt.icon}</Text>
            <View style={styles.themeOptionText}>
              <Text style={[styles.themeOptionLabel, { color: active ? theme.accent : theme.textPrimary }]}>
                {opt.label}
              </Text>
              <Text style={[styles.themeOptionDesc, { color: theme.textSecondary }]}>{opt.desc}</Text>
            </View>
            {active && (
              <View style={[styles.themeCheckBadge, { backgroundColor: theme.accent }]}>
                <Text style={styles.themeCheckText}>✓</Text>
              </View>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────

export default function SettingsScreen() {
  const { user, profile, signOut } = useAuth();
  const { theme, isDark } = useTheme();
  const { t, i18n } = useTranslation();
  const [langModalVisible, setLangModalVisible] = useState(false);
  const p = profile as any;
  const isVerified = !!p?.is_identity_verified;
  const currentLang = LANGUAGES.find(l => l.code === i18n.language) ?? LANGUAGES[0];

  const handleSignOut = useCallback(() => {
    Alert.alert(
      tr('Se déconnecter'),
      tr('Voulez-vous vraiment vous déconnecter ?'),
      [
        { text: tr('Annuler'), style: 'cancel' },
        {
          text: tr('Déconnecter'),
          style: 'destructive',
          onPress: async () => {
            await signOut();
            router.replace('/auth/landing');
          },
        },
      ]
    );
  }, [signOut]);

  const handleDeleteAccount = useCallback(() => {
    Alert.alert(
      tr('Supprimer mon compte'),
      tr('Cette action est irréversible. Toutes vos données, services et transactions seront définitivement supprimés.'),
      [
        { text: tr('Annuler'), style: 'cancel' },
        { text: tr('Supprimer'), style: 'destructive', onPress: () => {} },
      ]
    );
  }, []);

  const goto = (route: string) => () => router.push(route as any);

  // sub-screen routes live in /screens/ (Stack navigation, not Tabs)

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        <Text style={[styles.header, { color: theme.textPrimary }]}>{t('settings')}</Text>

        {/* ── Profile card ── */}
        <TouchableOpacity
          style={[styles.profileCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={goto('/(tabs)/profile')}
          activeOpacity={0.8}
        >
          <View style={styles.profileCardLeft}>
            {p?.avatar_url
              ? <Image source={{ uri: p.avatar_url }} style={styles.profileAvatar} resizeMode="cover" />
              : <View style={[styles.profileAvatarFallback, { backgroundColor: theme.accentLight }]}>
                  <Text style={[styles.profileAvatarInitial, { color: theme.accent }]}>
                    {(profile?.display_name || '?')[0].toUpperCase()}
                  </Text>
                </View>
            }
            <View style={styles.profileCardInfo}>
              <Text style={[styles.profileCardName, { color: theme.textPrimary }]} numberOfLines={1}>{profile?.display_name || tr('Utilisateur')}</Text>
              {p?.username
                ? <Text style={[styles.profileCardUsername, { color: theme.textSecondary }]}>@{p.username}</Text>
                : <Text style={[styles.profileCardUsername, { color: theme.textSecondary }]}>{profile?.role === 'influencer' ? tr('Influenceur') : tr('Marque')}</Text>
              }
            </View>
          </View>
          <ChevronRight size={18} color={theme.textMuted} strokeWidth={2} />
        </TouchableOpacity>
        <TouchableOpacity onPress={goto('/screens/edit-profile')} activeOpacity={0.75}>
          <Text style={[styles.editProfileLink, { color: theme.accent }]}>{tr('Modifier le profil →')}</Text>
        </TouchableOpacity>

        {/* ── Finances ── */}
        <SectionTitle>{t('finances')}</SectionTitle>
        <SettingsCard>
          <SettingsRow ionicon="receipt-outline" label={tr('Mes commandes')} onPress={goto('/orders')} />
          {profile?.role === 'merchant' && (
            <SettingsRow ionicon="megaphone-outline" label={tr('Mes campagnes')} onPress={goto('/campaigns')} />
          )}
          <SettingsRow ionicon="wallet-outline" label={tr('Portefeuille')} onPress={goto('/wallet')} />
          <SettingsRow ionicon="swap-horizontal-outline" label={tr('Transactions')} onPress={goto('/transactions')} />
          <SettingsRow ionicon="document-text-outline" label={t('invoices')} onPress={goto('/screens/invoices')} last />
        </SettingsCard>

        {/* ── Plateforme ── */}
        <SectionTitle>{t('platform')}</SectionTitle>
        <SettingsCard>
          <SettingsRow ionicon="notifications-outline" label={t('notifications')} onPress={goto('/screens/notifications')} />
          <SettingsRow ionicon="globe-outline" label={t('language')} value={`${currentLang.flag} ${currentLang.label}`} onPress={() => setLangModalVisible(true)} last />
        </SettingsCard>

        {/* ── Language modal ── */}
        <Modal visible={langModalVisible} transparent animationType="slide" onRequestClose={() => setLangModalVisible(false)}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setLangModalVisible(false)}>
            <TouchableOpacity activeOpacity={1} style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
                <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>{t('language')}</Text>
                <TouchableOpacity onPress={() => setLangModalVisible(false)} activeOpacity={0.7}>
                  <X size={20} color={theme.textSecondary} strokeWidth={2} />
                </TouchableOpacity>
              </View>
              {LANGUAGES.map((lang, i) => (
                <TouchableOpacity
                  key={lang.code}
                  style={[
                    styles.langRow,
                    i < LANGUAGES.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.border },
                    i18n.language === lang.code && { backgroundColor: theme.accentLight },
                  ]}
                  onPress={async () => {
                    await changeLanguage(lang.code);
                    setLangModalVisible(false);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.langFlag}>{lang.flag}</Text>
                  <Text style={[styles.langLabel, { color: i18n.language === lang.code ? theme.accent : theme.textPrimary }]}>{lang.label}</Text>
                  {i18n.language === lang.code && <CheckIcon size={18} color={theme.accent} strokeWidth={2.5} />}
                </TouchableOpacity>
              ))}
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>

        {/* ── Apparence ── */}
        <SectionTitle>{tr('Thème')}</SectionTitle>
        <ThemePicker />

        {/* ── Mon compte ── */}
        <SectionTitle>{t('account')}</SectionTitle>
        <SettingsCard>
          <SettingsRow
            ionicon="shield-checkmark-outline"
            label={t('identity_verification')}
            valueBadge={isVerified
              ? { text: tr('Vérifié ✓'), color: theme.success }
              : { text: tr('En attente'), color: theme.warning }
            }
            onPress={isVerified ? () => {} : goto('/auth/verify-identity')}
          />
          <SettingsRow ionicon="gift-outline" label={tr('Parrainage')} value={tr('10% des commissions')} onPress={goto('/screens/referral')} />
          <SettingsRow ionicon="star-outline" label={t('packs')} onPress={goto('/(tabs)/wallet')} />
          <SettingsRow ionicon="key-outline" label={t('security')} onPress={goto('/screens/security')} />
          <SettingsRow ionicon="folder-outline" label={t('personal_data')} onPress={goto('/screens/personal-data')} />
          <SettingsRow ionicon="help-circle-outline" label={t('help')} onPress={goto('/screens/help')} last />
        </SettingsCard>

        {/* ── Outils (influencer) ── */}
        {profile?.role === 'influencer' && (
          <>
            <SectionTitle>{tr('Outils créateur')}</SectionTitle>
            <SettingsCard>
              <SettingsRow ionicon="trophy-outline" label={tr('Classement')} onPress={goto('/screens/ranking')} />
              <SettingsRow ionicon="telescope-outline" label={tr('Prédictions')} onPress={goto('/screens/predictions')} last />
            </SettingsCard>
          </>
        )}

        {/* ── Outils (merchant) ── */}
        {profile?.role === 'merchant' && (
          <>
            <SectionTitle>{tr('Outils marque')}</SectionTitle>
            <SettingsCard>
              <SettingsRow ionicon="hardware-chip-outline" label={tr('Assistant IA')} onPress={goto('/screens/ai-assistant')} />
              <SettingsRow ionicon="trending-up-outline" label="ROI" onPress={goto('/screens/roi')} />
              <SettingsRow ionicon="git-network-outline" label={tr('Matching')} onPress={goto('/screens/matching')} />
              <SettingsRow ionicon="trophy-outline" label={tr('Classement')} onPress={goto('/screens/ranking')} last />
            </SettingsCard>
          </>
        )}

        {/* ── Légal ── */}
        <SectionTitle>{tr('Légal')}</SectionTitle>
        <SettingsCard>
          <SettingsRow
            ionicon="document-text-outline"
            label={tr('Conditions d\'utilisation')}
            onPress={goto('/screens/terms')}
          />
          <SettingsRow
            ionicon="shield-outline"
            label={tr('Politique de confidentialité')}
            onPress={goto('/screens/privacy')}
            last
          />
        </SettingsCard>

        {/* ── Administration (profiles.is_admin, set server-side only) ── */}
        {profile?.is_admin && (
          <>
            <SectionTitle>{tr('Administration')}</SectionTitle>
            <SettingsCard>
              <SettingsRow ionicon="cash-outline" label={tr('Retraits à traiter')} onPress={goto('/admin-withdrawals')} last />
            </SettingsCard>
          </>
        )}

        {/* ── Danger zone ── */}
        <SectionTitle danger>{tr('Zone sensible')}</SectionTitle>
        <SettingsCard>
          <TouchableOpacity
            style={[styles.row, { borderBottomWidth: 1, borderBottomColor: theme.border }]}
            onPress={handleSignOut}
            activeOpacity={0.7}
          >
            <Ionicons name="log-out-outline" size={22} color={theme.warning} style={styles.rowIcon} />
            <Text style={[styles.dangerRowWarning, { color: theme.warning }]}>{t('logout')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.row} onPress={handleDeleteAccount} activeOpacity={0.7}>
            <Ionicons name="trash-outline" size={22} color={theme.danger} style={styles.rowIcon} />
            <Text style={[styles.dangerRowError, { color: theme.danger }]}>{t('delete_account')}</Text>
          </TouchableOpacity>
        </SettingsCard>

        <Text style={[styles.version, { color: theme.border }]}>{tr('Version 1.0.0 • Fait avec ♥')}</Text>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: Space.md, paddingBottom: 100 },

  header: { fontSize: FontSize.xxl, fontWeight: '700', marginTop: Space.md, marginBottom: Space.lg },

  profileCard: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', borderRadius: 14, borderWidth: 1, padding: 14,
  },
  profileCardLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  profileAvatar: { width: 44, height: 44, borderRadius: 22 },
  profileAvatarFallback: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  profileAvatarInitial: { fontSize: 18, fontWeight: '800' },
  profileCardInfo: { flex: 1, gap: 2 },
  profileCardName: { fontSize: 15, fontWeight: '700' },
  profileCardUsername: { fontSize: 13 },
  editProfileLink: { fontSize: 13, fontWeight: '600', marginTop: 8, marginBottom: 4, paddingHorizontal: 4 },

  sectionTitle: { fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8, marginTop: Space.lg },

  card: { borderRadius: Radius.md, borderWidth: 1, overflow: 'hidden' },

  row: { height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: Space.md, gap: 12 },
  rowIcon: { width: 26, textAlign: 'center' },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: '500' },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowValue: { fontSize: 13 },

  badge: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '700' },

  dangerRowWarning: { flex: 1, fontSize: 15, fontWeight: '600' },
  dangerRowError: { flex: 1, fontSize: 15, fontWeight: '600' },

  version: { fontSize: 12, textAlign: 'center', marginTop: Space.xl, marginBottom: Space.md },

  themePickerCard: { borderRadius: Radius.md, borderWidth: 1, overflow: 'hidden' },
  themeOption: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Space.md, paddingVertical: 14, gap: 12 },
  themeOptionIcon: { fontSize: 22, width: 30, textAlign: 'center' },
  themeOptionText: { flex: 1, gap: 2 },
  themeOptionLabel: { fontSize: 15, fontWeight: '600' },
  themeOptionDesc: { fontSize: 12 },
  themeCheckBadge: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  themeCheckText: { color: '#fff', fontSize: 13, fontWeight: '700' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalSheet: {
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
    borderWidth: 1, borderBottomWidth: 0,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 16, fontWeight: '700' },
  langRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingHorizontal: 20, paddingVertical: 16,
  },
  langFlag: { fontSize: 24, width: 32, textAlign: 'center' },
  langLabel: { flex: 1, fontSize: 16, fontWeight: '500' },
});
