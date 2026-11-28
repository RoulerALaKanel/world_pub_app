import { useState, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, Image, Switch, ActivityIndicator, Alert, Platform,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { Radius, Space, FontSize } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { NICHES_INFLUENCER, NICHES_MERCHANT } from '../../src/lib/database.types';
import { Camera, X, ChevronRight, Check } from 'lucide-react-native';
import { BackHeader } from '../../src/components/BackHeader';

import { tr } from '../../src/i18n/tr';
const LANGUAGES = ['Français', 'English', 'Español', 'Deutsch', 'Italiano', 'Arabic', 'Portugais'];
const DELIVERY_OPTIONS = [1, 2, 3, 5, 7, 14, 30];

export default function EditProfileScreen() {
  const { user, profile, refreshProfile } = useAuth();
  const { theme } = useTheme();
  const p = profile as any;
  const isInfluencer = profile?.role === 'influencer';

  const NICHES = isInfluencer ? NICHES_INFLUENCER : NICHES_MERCHANT;

  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [username, setUsername] = useState(p?.username || '');
  const [usernameError, setUsernameError] = useState('');
  const [bio, setBio] = useState(profile?.bio || '');
  const [location, setLocation] = useState(p?.location_display || '');

  const [selectedNiches, setSelectedNiches] = useState<string[]>(
    profile?.niche ? profile.niche.split(',').map((n: string) => n.trim()).filter(Boolean) : []
  );
  const [priceMin, setPriceMin] = useState(String(p?.price_min || ''));
  const [priceMax, setPriceMax] = useState(String(p?.price_max || ''));
  const [deliveryDays, setDeliveryDays] = useState<number>(p?.delivery_days || 3);
  const [isAvailable, setIsAvailable] = useState<boolean>(p?.is_available !== false);
  const [languages, setLanguages] = useState<string[]>(p?.languages || [tr('Français')]);

  const [instagram, setInstagram] = useState(p?.instagram_handle || '');
  const [tiktok, setTiktok] = useState(p?.tiktok_handle || '');
  const [youtube, setYoutube] = useState(p?.youtube_handle || '');
  const [twitch, setTwitch] = useState(p?.twitch_handle || '');
  const [snapchat, setSnapchat] = useState(p?.snapchat_handle || '');
  const [kick, setKick] = useState(p?.kick_handle || '');

  const [profilePublic, setProfilePublic] = useState<boolean>(p?.profile_public !== false);
  const [showLocation, setShowLocation] = useState<boolean>(p?.show_location !== false);
  const [showPrices, setShowPrices] = useState<boolean>(p?.show_prices !== false);

  const [avatarUri, setAvatarUri] = useState<string>(p?.avatar_url || '');
  const [coverUri, setCoverUri] = useState<string>(p?.cover_url || '');

  const [saving, setSaving] = useState(false);

  const pickImage = useCallback(async (type: 'avatar' | 'cover') => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(tr('Permission requise'), tr('Autorise l\'accès à ta galerie dans les réglages.'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images' as any,
      allowsEditing: true,
      aspect: type === 'avatar' ? [1, 1] : [16, 9],
      quality: 0.85,
    });
    if (!result.canceled) {
      const uri = result.assets[0].uri;
      if (type === 'avatar') setAvatarUri(uri);
      else setCoverUri(uri);
    }
  }, []);

  const toggleNiche = useCallback((niche: string) => {
    setSelectedNiches(prev =>
      prev.includes(niche) ? prev.filter(n => n !== niche) : [...prev, niche]
    );
  }, []);

  const toggleLanguage = useCallback((lang: string) => {
    setLanguages(prev =>
      prev.includes(lang) ? prev.filter(l => l !== lang) : [...prev, lang]
    );
  }, []);

  const validateUsername = useCallback((value: string) => {
    const clean = value.replace(/^@/, '');
    if (clean.length > 0 && !/^[a-z0-9_.]{1,30}$/.test(clean)) {
      setUsernameError(tr('Lettres minuscules, chiffres, . et _ uniquement (max 30)'));
    } else {
      setUsernameError('');
    }
    setUsername(clean);
  }, []);

  const handleSave = useCallback(async () => {
    if (!user || !profile) return;
    if (usernameError) return;

    setSaving(true);
    try {
      const updates: Record<string, unknown> = {
        display_name: displayName.trim() || profile.display_name,
        bio: bio.trim(),
        username: username.trim() || null,
        location_display: location.trim() || null,
        niche: selectedNiches.join(', ') || null,
        instagram_handle: instagram.trim() || null,
        tiktok_handle: tiktok.trim() || null,
        youtube_handle: youtube.trim() || null,
        twitch_handle: twitch.trim() || null,
        snapchat_handle: snapchat.trim() || null,
        kick_handle: kick.trim() || null,
        profile_public: profilePublic,
        show_location: showLocation,
        show_prices: showPrices,
      };

      if (avatarUri && avatarUri !== p?.avatar_url) updates.avatar_url = avatarUri;
      if (coverUri && coverUri !== p?.cover_url) updates.cover_url = coverUri;

      if (isInfluencer) {
        updates.price_min = priceMin ? parseInt(priceMin, 10) : null;
        updates.price_max = priceMax ? parseInt(priceMax, 10) : null;
        updates.delivery_days = deliveryDays;
        updates.is_available = isAvailable;
        updates.languages = languages;
      }

      const { error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', user.id);

      if (error) throw error;
      await refreshProfile();
      router.back();
    } catch (err: any) {
      Alert.alert(tr('Erreur'), err?.message || tr('Impossible de sauvegarder les modifications.'));
    } finally {
      setSaving(false);
    }
  }, [
    user, profile, displayName, bio, username, usernameError, location,
    selectedNiches, priceMin, priceMax, deliveryDays, isAvailable, languages,
    instagram, tiktok, youtube, twitch, snapchat, kick,
    profilePublic, showLocation, showPrices, avatarUri, coverUri, isInfluencer,
    p, refreshProfile,
  ]);

  if (!profile) return null;

  const verifiedPlatform = p?.verified_platform;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader
        title={tr('Modifier le profil')}
        rightElement={
          <TouchableOpacity
            onPress={handleSave}
            style={[styles.saveBtn, { backgroundColor: theme.accent }, saving && styles.saveBtnDisabled]}
            activeOpacity={0.8}
            disabled={saving}
          >
            {saving
              ? <ActivityIndicator size="small" color="#fff" />
              : <Text style={styles.saveBtnText}>{tr('Enregistrer')}</Text>
            }
          </TouchableOpacity>
        }
      />

      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        {/* Photo section */}
        <View style={styles.photoSection}>
          <TouchableOpacity onPress={() => pickImage('cover')} activeOpacity={0.85} style={styles.coverWrap}>
            {coverUri
              ? <Image source={{ uri: coverUri }} style={styles.coverImg} resizeMode="cover" />
              : <View style={[styles.coverPlaceholder, { backgroundColor: theme.accent + '33' }]} />
            }
            <View style={styles.coverEditOverlay}>
              <Camera size={22} color="#fff" strokeWidth={2} />
              <Text style={styles.photoEditLabel}>{tr('Changer la couverture')}</Text>
            </View>
          </TouchableOpacity>

          <View style={styles.avatarContainer}>
            <TouchableOpacity onPress={() => pickImage('avatar')} activeOpacity={0.85} style={[styles.avatarWrap, { borderColor: theme.background, backgroundColor: theme.surface }]}>
              {avatarUri
                ? <Image source={{ uri: avatarUri }} style={styles.avatarImg} resizeMode="cover" />
                : <View style={[styles.avatarFallback, { backgroundColor: theme.accent + '33' }]}>
                    <Text style={[styles.avatarInitial, { color: theme.accent }]}>
                      {(profile.display_name || '?')[0].toUpperCase()}
                    </Text>
                  </View>
              }
              <View style={[styles.avatarEditBtn, { backgroundColor: theme.accent, borderColor: theme.background }]}>
                <Camera size={14} color="#fff" strokeWidth={2.5} />
              </View>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.formBody}>

          {/* Infos de base */}
          <View style={[styles.sectionHeaderWrap, { marginTop: Space.lg, marginBottom: Space.sm }]}>
            <Text style={[styles.sectionHeaderText, { color: theme.textMuted }]}>{tr('Informations de base')}</Text>
            <View style={[styles.sectionHeaderLine, { backgroundColor: theme.border }]} />
          </View>

          <View style={styles.fieldWrap}>
            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Nom affiché')}</Text>
            <TextInput
              style={[styles.input, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border, color: theme.textPrimary }]}
              value={displayName}
              onChangeText={setDisplayName}
              placeholder={tr('Ton nom ou pseudo')}
              placeholderTextColor={theme.textMuted}
              maxLength={60}
            />
          </View>

          <View style={styles.fieldWrap}>
            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Nom d\'utilisateur')}</Text>
            <View style={styles.usernameWrap}>
              <Text style={[styles.usernameAt, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textSecondary }]}>@</Text>
              <TextInput
                style={[styles.input, styles.usernameInput, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border, color: theme.textPrimary }, usernameError ? { borderColor: theme.danger } : null]}
                value={username}
                onChangeText={validateUsername}
                placeholder="username"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
                maxLength={30}
              />
            </View>
            {usernameError ? <Text style={[styles.errorText, { color: theme.danger }]}>{usernameError}</Text> : null}
          </View>

          <View style={styles.fieldWrap}>
            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Bio ({0}/200)', { 0: bio.length })}</Text>
            <TextInput
              style={[styles.input, styles.textArea, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border, color: theme.textPrimary }]}
              value={bio}
              onChangeText={text => setBio(text.slice(0, 200))}
              placeholder={tr('Parle de toi en quelques mots...')}
              placeholderTextColor={theme.textMuted}
              multiline
              numberOfLines={4}
              maxLength={200}
              textAlignVertical="top"
            />
          </View>

          <View style={styles.fieldWrap}>
            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Localisation')}</Text>
            <TextInput
              style={[styles.input, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border, color: theme.textPrimary }]}
              value={location}
              onChangeText={setLocation}
              placeholder={tr('Paris, France')}
              placeholderTextColor={theme.textMuted}
            />
          </View>

          {/* Niches */}
          <View style={[styles.sectionHeaderWrap, { marginTop: Space.lg, marginBottom: Space.sm }]}>
            <Text style={[styles.sectionHeaderText, { color: theme.textMuted }]}>{isInfluencer ? tr('Niches / Thématiques') : tr('Secteur d\'activité')}</Text>
            <View style={[styles.sectionHeaderLine, { backgroundColor: theme.border }]} />
          </View>

          <View style={styles.chipsGrid}>
            {NICHES.map(niche => {
              const active = selectedNiches.includes(niche);
              return (
                <TouchableOpacity
                  key={niche}
                  style={[styles.chip, { borderColor: theme.border, backgroundColor: theme.surface }, active && { borderColor: theme.accent, backgroundColor: theme.accent + '18' }]}
                  onPress={() => toggleNiche(niche)}
                  activeOpacity={0.75}
                >
                  {active && <Check size={12} color={theme.accent} strokeWidth={3} />}
                  <Text style={[styles.chipText, { color: theme.textSecondary }, active && { color: theme.accent, fontWeight: '600' }]}>{tr(niche)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Influencer specifics */}
          {isInfluencer && (
            <>
              <View style={[styles.sectionHeaderWrap, { marginTop: Space.lg, marginBottom: Space.sm }]}>
                <Text style={[styles.sectionHeaderText, { color: theme.textMuted }]}>{tr('Tarification & Disponibilité')}</Text>
                <View style={[styles.sectionHeaderLine, { backgroundColor: theme.border }]} />
              </View>

              <View style={styles.priceRow}>
                <View style={[styles.fieldWrap, { flex: 1 }]}>
                  <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Tarif min (€)')}</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border, color: theme.textPrimary }]}
                    value={priceMin}
                    onChangeText={setPriceMin}
                    placeholder="50"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="number-pad"
                  />
                </View>
                <Text style={[styles.priceSep, { color: theme.textSecondary }]}>–</Text>
                <View style={[styles.fieldWrap, { flex: 1 }]}>
                  <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Tarif max (€)')}</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border, color: theme.textPrimary }]}
                    value={priceMax}
                    onChangeText={setPriceMax}
                    placeholder="500"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              <View style={styles.fieldWrap}>
                <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Délai de livraison (jours)')}</Text>
                <View style={styles.pillsRow}>
                  {DELIVERY_OPTIONS.map(d => (
                    <TouchableOpacity
                      key={d}
                      style={[styles.pill, { borderColor: theme.border, backgroundColor: theme.surface }, deliveryDays === d && { borderColor: theme.accent, backgroundColor: theme.accent }]}
                      onPress={() => setDeliveryDays(d)}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.pillText, { color: theme.textSecondary }, deliveryDays === d && styles.pillTextActive]}>{d}j</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.toggleRow}>
                <View>
                  <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>{tr('Disponible pour des collaborations')}</Text>
                  <Text style={[styles.toggleSub, { color: theme.textSecondary }]}>{isAvailable ? tr('Vous acceptez de nouvelles missions') : tr('Profil en pause')}</Text>
                </View>
                <Switch
                  value={isAvailable}
                  onValueChange={setIsAvailable}
                  trackColor={{ false: theme.border, true: theme.accent + '88' }}
                  thumbColor={isAvailable ? theme.accent : theme.textMuted}
                />
              </View>

              <View style={[styles.sectionHeaderWrap, { marginTop: Space.lg, marginBottom: Space.sm }]}>
                <Text style={[styles.sectionHeaderText, { color: theme.textMuted }]}>{tr('Langues')}</Text>
                <View style={[styles.sectionHeaderLine, { backgroundColor: theme.border }]} />
              </View>
              <View style={styles.chipsGrid}>
                {LANGUAGES.map(lang => {
                  const active = languages.includes(lang);
                  return (
                    <TouchableOpacity
                      key={lang}
                      style={[styles.chip, { borderColor: theme.border, backgroundColor: theme.surface }, active && { borderColor: theme.accent, backgroundColor: theme.accent + '18' }]}
                      onPress={() => toggleLanguage(lang)}
                      activeOpacity={0.75}
                    >
                      {active && <Check size={12} color={theme.accent} strokeWidth={3} />}
                      <Text style={[styles.chipText, { color: theme.textSecondary }, active && { color: theme.accent, fontWeight: '600' }]}>{tr(lang)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          {/* Réseaux sociaux */}
          <View style={[styles.sectionHeaderWrap, { marginTop: Space.lg, marginBottom: Space.sm }]}>
            <Text style={[styles.sectionHeaderText, { color: theme.textMuted }]}>{tr('Réseaux sociaux')}</Text>
            <View style={[styles.sectionHeaderLine, { backgroundColor: theme.border }]} />
          </View>

          <View style={[styles.socialList, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {[
              { icon: '📸', label: tr('Instagram'), placeholder: '@username', value: instagram, onChange: setInstagram, key: 'instagram' },
              { icon: '🎵', label: tr('TikTok'), placeholder: '@username', value: tiktok, onChange: setTiktok, key: 'tiktok' },
              { icon: '▶', label: tr('YouTube'), placeholder: tr('URL de la chaîne'), value: youtube, onChange: setYoutube, key: 'youtube' },
              { icon: '🎮', label: tr('Twitch'), placeholder: '@username', value: twitch, onChange: setTwitch, key: 'twitch' },
              { icon: '👻', label: tr('Snapchat'), placeholder: '@username', value: snapchat, onChange: setSnapchat, key: 'snapchat' },
              { icon: '🟢', label: tr('Kick'), placeholder: '@username', value: kick, onChange: setKick, key: 'kick' },
            ].map(row => (
              <View key={row.key} style={[styles.socialRow, { borderBottomColor: theme.border + '80' }]}>
                <Text style={styles.socialRowIcon}>{row.icon}</Text>
                <View style={styles.socialRowInner}>
                  <View style={styles.socialRowLabelRow}>
                    <Text style={[styles.socialRowLabel, { color: theme.textSecondary }]}>{row.label}</Text>
                    {verifiedPlatform === row.key && (
                      <View style={[styles.verifiedBadge, { backgroundColor: theme.accent }]}>
                        <Check size={9} color="#fff" strokeWidth={3} />
                        <Text style={styles.verifiedBadgeText}>{tr('Vérifié')}</Text>
                      </View>
                    )}
                  </View>
                  <TextInput
                    style={[styles.socialRowInput, { color: theme.textPrimary, borderBottomColor: theme.border + '60' }]}
                    value={row.value}
                    onChangeText={row.onChange}
                    placeholder={row.placeholder}
                    placeholderTextColor={theme.textMuted}
                    autoCapitalize="none"
                  />
                </View>
              </View>
            ))}
          </View>

          {/* Confidentialité */}
          <View style={[styles.sectionHeaderWrap, { marginTop: Space.lg, marginBottom: Space.sm }]}>
            <Text style={[styles.sectionHeaderText, { color: theme.textMuted }]}>{tr('Confidentialité')}</Text>
            <View style={[styles.sectionHeaderLine, { backgroundColor: theme.border }]} />
          </View>

          <View style={[styles.privacyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.toggleRow, styles.toggleRowBorder, { borderBottomColor: theme.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>{tr('Profil public')}</Text>
                <Text style={[styles.toggleSub, { color: theme.textSecondary }]}>{tr('Visible par tous dans l\'explorateur')}</Text>
              </View>
              <Switch
                value={profilePublic}
                onValueChange={setProfilePublic}
                trackColor={{ false: theme.border, true: theme.accent + '88' }}
                thumbColor={profilePublic ? theme.accent : theme.textMuted}
              />
            </View>

            <View style={[styles.toggleRow, styles.toggleRowBorder, { borderBottomColor: theme.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>{tr('Afficher la localisation')}</Text>
                <Text style={[styles.toggleSub, { color: theme.textSecondary }]}>{tr('Montrer ta ville sur le profil')}</Text>
              </View>
              <Switch
                value={showLocation}
                onValueChange={setShowLocation}
                trackColor={{ false: theme.border, true: theme.accent + '88' }}
                thumbColor={showLocation ? theme.accent : theme.textMuted}
              />
            </View>

            {isInfluencer && (
              <View style={styles.toggleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>{tr('Afficher les tarifs')}</Text>
                  <Text style={[styles.toggleSub, { color: theme.textSecondary }]}>{tr('Visible par les marchands sur ton profil')}</Text>
                </View>
                <Switch
                  value={showPrices}
                  onValueChange={setShowPrices}
                  trackColor={{ false: theme.border, true: theme.accent + '88' }}
                  thumbColor={showPrices ? theme.accent : theme.textMuted}
                />
              </View>
            )}
          </View>

          {/* Save button (bottom) */}
          <TouchableOpacity
            style={[styles.saveBottomBtn, { backgroundColor: theme.accent, shadowColor: theme.accent }, saving && styles.saveBtnDisabled]}
            onPress={handleSave}
            activeOpacity={0.8}
            disabled={saving}
          >
            {saving
              ? <ActivityIndicator size="small" color="#fff" />
              : <Text style={styles.saveBottomBtnText}>{tr('Enregistrer les modifications')}</Text>
            }
          </TouchableOpacity>

          <View style={{ height: 48 }} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  saveBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.sm,
    minWidth: 100,
    alignItems: 'center',
  },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },

  photoSection: { position: 'relative', marginBottom: 52 },
  coverWrap: { height: 160, position: 'relative' },
  coverImg: { width: '100%', height: '100%' },
  coverPlaceholder: { width: '100%', height: '100%' },
  coverEditOverlay: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  photoEditLabel: { color: '#fff', fontSize: 13, fontWeight: '600' },
  avatarContainer: { position: 'absolute', bottom: -48, left: Space.md },
  avatarWrap: {
    width: 90, height: 90, borderRadius: 45,
    borderWidth: 3,
    overflow: 'hidden',
    position: 'relative',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarFallback: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  avatarInitial: { fontSize: 32, fontWeight: '800' },
  avatarEditBtn: {
    position: 'absolute', bottom: 0, right: 0,
    width: 28, height: 28, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2,
  },

  formBody: { paddingHorizontal: Space.md },

  sectionHeaderWrap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionHeaderText: { fontSize: 11, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  sectionHeaderLine: { flex: 1, height: 1 },

  fieldWrap: { marginBottom: 12 },
  fieldLabel: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 12 : 10,
    fontSize: 15,
  },
  textArea: { minHeight: 90, paddingTop: 12 },
  errorText: { fontSize: 12, marginTop: 4 },

  usernameWrap: { flexDirection: 'row', alignItems: 'center' },
  usernameAt: {
    borderWidth: 1,
    borderRightWidth: 0,
    paddingHorizontal: 12, paddingVertical: Platform.OS === 'ios' ? 12 : 10,
    fontSize: 15,
    borderTopLeftRadius: Radius.sm, borderBottomLeftRadius: Radius.sm,
  },
  usernameInput: {
    flex: 1,
    borderTopLeftRadius: 0, borderBottomLeftRadius: 0,
    borderTopRightRadius: Radius.sm, borderBottomRightRadius: Radius.sm,
  },

  chipsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 12, paddingVertical: 7,
    borderRadius: Radius.full, borderWidth: 1,
  },
  chipText: { fontSize: 13 },

  priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  priceSep: { fontSize: 18, paddingBottom: 12 },

  pillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    paddingHorizontal: 14, paddingVertical: 7,
    borderRadius: Radius.full, borderWidth: 1,
  },
  pillText: { fontSize: 13, fontWeight: '500' },
  pillTextActive: { color: '#fff', fontWeight: '700' },

  toggleRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    gap: Space.md,
  },
  toggleRowBorder: { borderBottomWidth: 1 },
  toggleLabel: { fontSize: 15, fontWeight: '500' },
  toggleSub: { fontSize: 12, marginTop: 2 },

  socialList: {
    borderRadius: Radius.md,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 4,
  },
  socialRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: Space.md, paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  socialRowIcon: { fontSize: 20, width: 28, textAlign: 'center' },
  socialRowInner: { flex: 1, gap: 4 },
  socialRowLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  socialRowLabel: { fontSize: 12, fontWeight: '600' },
  socialRowInput: {
    fontSize: 14,
    paddingVertical: 2,
    borderBottomWidth: 1,
  },
  verifiedBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    borderRadius: 20,
    paddingHorizontal: 7, paddingVertical: 2,
  },
  verifiedBadgeText: { fontSize: 10, fontWeight: '700', color: '#fff' },

  privacyCard: {
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Space.md,
    marginBottom: 4,
  },

  saveBottomBtn: {
    borderRadius: Radius.md,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: Space.lg,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 10,
  },
  saveBottomBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
