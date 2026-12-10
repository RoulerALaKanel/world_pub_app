import {
  View, Text, StyleSheet, TouchableOpacity, Image, Platform, ActivityIndicator, ScrollView,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { useAppMode } from '../../src/context/AppModeContext';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius } from '../../src/lib/theme';
import { Users, Building2, MapPin } from 'lucide-react-native';
import { useMapProfiles, formatFollowers, type MapProfile } from '../../src/hooks/useMapProfiles';
// Web: mapcn (MapLibre GL). Native resolves components/WebMap.tsx (empty stub).
import WebMap from '../../components/WebMap';

import { tr } from '../../src/i18n/tr';
// The native MapLibre module is not part of Expo Go: requiring it there would crash
const NativeMap: typeof import('../../components/NativeMap').default | null =
  Platform.OS !== 'web' && Constants.executionEnvironment !== 'storeClient'
    ? require('../../components/NativeMap').default
    : null;

const openProfile = (p: MapProfile) => {
  if (p.demo) return;
  router.push({ pathname: '/screens/public-profile', params: { id: p.id } } as never);
};

// ── Screen ────────────────────────────────────────────────────────────────────

export default function MapScreen() {
  const { isInfluencerMode } = useAppMode();
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const kind = isInfluencerMode ? 'influencer' : 'merchant';
  const { profiles, unlocated, loading } = useMapProfiles(kind);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <View style={{ flex: 1 }}>
        {Platform.OS === 'web'
          ? <WebMap profiles={profiles} dark={isDark} kind={kind} />
          : NativeMap
          ? <NativeMap profiles={profiles} kind={kind} theme={theme} isDark={isDark} />
          : <Text style={[styles.unavailable, { color: theme.textSecondary }]}>{tr('La carte n’est pas encore disponible sur cet appareil.')}</Text>}

        <View style={[styles.countPill, { backgroundColor: theme.surface, borderColor: theme.border, top: 12 + insets.top }]} pointerEvents="none">
          {loading
            ? <ActivityIndicator size="small" color={theme.accent} />
            : isInfluencerMode
              ? <Users size={13} color={theme.accent} strokeWidth={2} />
              : <Building2 size={13} color={theme.accent} strokeWidth={2} />}
          <Text style={[styles.countText, { color: theme.textPrimary }]}>
            {isInfluencerMode
              ? (profiles.length === 1 ? tr('{0} influenceur sur la carte', { 0: profiles.length }) : tr('{0} influenceurs sur la carte', { 0: profiles.length }))
              : (profiles.length === 1 ? tr('{0} marque sur la carte', { 0: profiles.length }) : tr('{0} marques sur la carte', { 0: profiles.length }))}{unlocated > 0 ? tr(' · {0} sans ville reconnue', { 0: unlocated }) : ''}
          </Text>
        </View>
      </View>

      {/* Web: list of the profiles under the map, as in the original screen */}
      {Platform.OS === 'web' && (
        <View style={[styles.listSection, { borderTopColor: theme.border }]}>
          <Text style={[styles.listTitle, { color: theme.textPrimary }]}>
            {isInfluencerMode ? tr('Influenceurs') : tr('Marques')} ({profiles.length})
          </Text>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 100 }}>
            {profiles.map((p) => (
              <TouchableOpacity
                key={p.id}
                style={[styles.listCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
                onPress={() => openProfile(p)}
                activeOpacity={0.8}
                disabled={p.demo}
              >
                {p.avatar
                  ? <Image source={{ uri: p.avatar }} style={styles.listAvatar} />
                  : (
                    <View style={[styles.listAvatar, styles.listInitials, { backgroundColor: theme.surfaceSecondary }]}>
                      <Text style={[styles.markerInitials, { color: theme.textPrimary }]}>{p.name.slice(0, 2).toUpperCase()}</Text>
                    </View>
                  )}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.listName, { color: theme.textPrimary }]} numberOfLines={1}>{p.name}</Text>
                  {!!p.subtitle && <Text style={[styles.listSub, { color: theme.textSecondary }]} numberOfLines={1}>{tr(p.subtitle)}</Text>}
                  <View style={styles.listMeta}>
                    <MapPin size={11} color={theme.textMuted} strokeWidth={2} />
                    <Text style={[styles.listLocation, { color: theme.textMuted }]} numberOfLines={1}>{p.location}</Text>
                  </View>
                </View>
                {kind === 'influencer' && p.followers != null && (
                  <Text style={[styles.listFollowers, { color: theme.accent }]}>{formatFollowers(p.followers)}</Text>
                )}
              </TouchableOpacity>
            ))}
            {!loading && profiles.length === 0 && (
              <Text style={[styles.listSub, { color: theme.textSecondary }]}>
                {tr('Aucun profil avec une ville reconnue pour le moment.')}
              </Text>
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  unavailable: { textAlign: 'center', marginTop: 80, paddingHorizontal: 32, fontSize: 15 },
  container: { flex: 1 },
  markerInitials: { fontSize: 12, fontWeight: '800' },
  countPill: {
    position: 'absolute', top: 12, alignSelf: 'center',
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, borderWidth: 1,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15, shadowRadius: 8, elevation: 4,
  },
  countText: { fontSize: 13, fontWeight: '600' },

  // Web: list under the map
  listSection: { flex: 1, maxHeight: '45%', borderTopWidth: 1, paddingHorizontal: 16, paddingTop: 14 },
  listTitle: { fontSize: 16, fontWeight: '700', marginBottom: 12 },
  listCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderRadius: Radius.md, borderWidth: 1, padding: 12,
  },
  listAvatar: { width: 46, height: 46, borderRadius: 23 },
  listInitials: { alignItems: 'center', justifyContent: 'center' },
  listName: { fontSize: 14, fontWeight: '700' },
  listSub: { fontSize: 12, marginTop: 2 },
  listMeta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  listLocation: { fontSize: 11, flexShrink: 1 },
  listFollowers: { fontSize: 14, fontWeight: '800' },
});
