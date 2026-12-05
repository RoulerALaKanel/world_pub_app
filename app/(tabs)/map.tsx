import { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Image, Platform, ActivityIndicator, ScrollView,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { useAppMode } from '../../src/context/AppModeContext';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius } from '../../src/lib/theme';
import { Navigation, Users, Building2, MapPin } from 'lucide-react-native';
import { useMapProfiles, formatFollowers, type MapProfile } from '../../src/hooks/useMapProfiles';
// Web: mapcn (MapLibre GL). Native resolves components/WebMap.tsx (empty stub).
import WebMap from '../../components/WebMap';

import { tr } from '../../src/i18n/tr';
// react-native-maps is native only
let MapView: any = null;
let Marker: any = null;
let Callout: any = null;
if (Platform.OS !== 'web') {
  const maps = require('react-native-maps');
  MapView = maps.default;
  Marker = maps.Marker;
  Callout = maps.Callout;
}

let Location: any = null;
if (Platform.OS !== 'web') {
  Location = require('expo-location');
}

const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#1a1a2e' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8a8aaa' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1a1a2e' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2a2a4a' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#17172e' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0d0d20' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#1f1f38' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#1a1a2e' }] },
  { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: '#3a3a5c' }] },
];

const FRANCE_REGION = {
  latitude: 46.6034,
  longitude: 2.3488,
  latitudeDelta: 8,
  longitudeDelta: 8,
};

// Without its API key, Google Maps crashes the app on Android (see app.config.js)
const MAP_UNAVAILABLE = Platform.OS === 'android' && !Constants.expoConfig?.extra?.hasAndroidMapsKey
  && Constants.executionEnvironment !== 'storeClient'; // Expo Go ships its own key

const openProfile = (p: MapProfile) => {
  if (p.demo) return;
  router.push({ pathname: '/screens/public-profile', params: { id: p.id } } as never);
};

// ── Native map ────────────────────────────────────────────────────────────────

function NativeMap({ profiles, kind, theme, isDark }: { profiles: MapProfile[]; kind: 'influencer' | 'merchant'; theme: any; isDark: boolean }) {
  const mapRef = useRef<any>(null);
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locationLoading, setLocationLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({});
          setUserLocation(loc.coords);
        }
      } catch (_) {}
      setLocationLoading(false);
    })();
  }, []);

  const recenter = () => {
    mapRef.current?.animateToRegion({
      latitude: userLocation?.latitude ?? FRANCE_REGION.latitude,
      longitude: userLocation?.longitude ?? FRANCE_REGION.longitude,
      latitudeDelta: userLocation ? 0.15 : 8,
      longitudeDelta: userLocation ? 0.15 : 8,
    }, 600);
  };

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={mapRef}
        style={{ flex: 1 }}
        initialRegion={FRANCE_REGION}
        mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
        customMapStyle={isDark ? DARK_MAP_STYLE : []}
        showsUserLocation
        showsMyLocationButton={false}
        showsCompass={false}
      >
        {profiles.map((p) => (
          <Marker key={p.id} coordinate={{ latitude: p.latitude, longitude: p.longitude }} onCalloutPress={() => openProfile(p)}>
            <View style={[styles.markerWrap, { borderColor: theme.accent, backgroundColor: theme.surface }]}>
              {p.avatar
                ? <Image source={{ uri: p.avatar }} style={styles.markerAvatar} />
                : <Text style={[styles.markerInitials, { color: theme.textPrimary }]}>{p.name.slice(0, 2).toUpperCase()}</Text>}
            </View>
            <Callout tooltip onPress={() => openProfile(p)}>
              <View style={[styles.callout, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.calloutName, { color: theme.textPrimary }]} numberOfLines={1}>{p.name}</Text>
                {!!p.subtitle && <Text style={[styles.calloutSub, { color: theme.textSecondary }]} numberOfLines={1}>{p.subtitle}</Text>}
                {kind === 'influencer' && p.followers != null && (
                  <Text style={[styles.calloutFollowers, { color: theme.accent }]}>{formatFollowers(p.followers)} {tr(' abonnés')}</Text>
                )}
                <Text style={[styles.calloutCta, { color: theme.accent }]}>
                  {p.demo ? tr('Profil de démonstration') : tr('Voir le profil →')}
                </Text>
              </View>
            </Callout>
          </Marker>
        ))}
      </MapView>

      <TouchableOpacity
        style={[styles.recenterBtn, { backgroundColor: theme.accent, shadowColor: theme.accent }]}
        onPress={recenter}
        activeOpacity={0.85}
      >
        {locationLoading ? <ActivityIndicator size="small" color="#fff" /> : <Navigation size={20} color="#fff" strokeWidth={2} />}
      </TouchableOpacity>
    </View>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────

export default function MapScreen() {
  const { isInfluencerMode } = useAppMode();
  const { theme, isDark } = useTheme();
  const kind = isInfluencerMode ? 'influencer' : 'merchant';
  const { profiles, unlocated, loading } = useMapProfiles(kind);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <View style={{ flex: 1 }}>
        {Platform.OS === 'web'
          ? <WebMap profiles={profiles} dark={isDark} kind={kind} />
          : MAP_UNAVAILABLE
          ? <Text style={[styles.unavailable, { color: theme.textSecondary }]}>{tr('La carte n’est pas encore disponible sur cet appareil.')}</Text>
          : <NativeMap profiles={profiles} kind={kind} theme={theme} isDark={isDark} />}

        <View style={[styles.countPill, { backgroundColor: theme.surface, borderColor: theme.border }]} pointerEvents="none">
          {loading
            ? <ActivityIndicator size="small" color={theme.accent} />
            : isInfluencerMode
              ? <Users size={13} color={theme.accent} strokeWidth={2} />
              : <Building2 size={13} color={theme.accent} strokeWidth={2} />}
          <Text style={[styles.countText, { color: theme.textPrimary }]}>
            {isInfluencerMode ? tr('{0} influenceurs sur la carte', { 0: profiles.length }) : tr('{0} marques sur la carte', { 0: profiles.length })}{unlocated > 0 ? tr(' · {0} sans ville reconnue', { 0: unlocated }) : ''}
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
  markerWrap: {
    width: 38, height: 38, borderRadius: 19,
    borderWidth: 2.5, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3, shadowRadius: 4, elevation: 4,
  },
  markerAvatar: { width: '100%', height: '100%' },
  markerInitials: { fontSize: 12, fontWeight: '800' },
  callout: {
    width: 200, borderRadius: Radius.md, padding: 12,
    borderWidth: 1, gap: 4,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2, shadowRadius: 8, elevation: 6,
  },
  calloutName: { fontSize: 13, fontWeight: '700' },
  calloutSub: { fontSize: 11 },
  calloutFollowers: { fontSize: 13, fontWeight: '700' },
  calloutCta: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  recenterBtn: {
    position: 'absolute', bottom: 60, right: 16,
    width: 48, height: 48, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center',
    shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 10, elevation: 6,
  },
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
