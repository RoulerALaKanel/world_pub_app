// iOS / Android map: MapLibre with OpenFreeMap basemaps. Needs a native build
// (not available in Expo Go), so app/(tabs)/map.tsx requires this file lazily.
import { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import { Map, Camera, Marker, NativeUserLocation, type CameraRef } from '@maplibre/maplibre-react-native';
import { Navigation, X } from 'lucide-react-native';
import { Colors, Radius, Space, FontSize } from '../src/lib/theme';
import { MAP_STYLES, FRANCE_CENTER } from '../src/lib/mapStyles';
import { formatFollowers, type MapProfile } from '../src/hooks/useMapProfiles';

import { tr } from '../src/i18n/tr';

const FRANCE_ZOOM = 4.5;
const USER_ZOOM = 11;

interface Props {
  profiles: MapProfile[];
  kind: 'influencer' | 'merchant';
  theme: any;
  isDark: boolean;
}

export default function NativeMap({ profiles, kind, theme, isDark }: Props) {
  const cameraRef = useRef<CameraRef>(null);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [locationLoading, setLocationLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = profiles.find((p) => p.id === selectedId);

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const { coords } = await Location.getCurrentPositionAsync({});
          setUserLocation([coords.longitude, coords.latitude]);
        }
      } catch (_) {}
      setLocationLoading(false);
    })();
  }, []);

  const recenter = () => {
    cameraRef.current?.flyTo({
      center: userLocation ?? FRANCE_CENTER,
      zoom: userLocation ? USER_ZOOM : FRANCE_ZOOM,
      duration: 600,
    });
  };

  const openProfile = (p: MapProfile) => {
    if (p.demo) return;
    router.push({ pathname: '/screens/public-profile', params: { id: p.id } } as never);
  };

  return (
    <View style={styles.container}>
      <Map
        style={styles.container}
        mapStyle={isDark ? MAP_STYLES.dark : MAP_STYLES.light}
        logo={false}
        attribution
        attributionPosition={{ bottom: Space.sm, left: Space.sm }}
        compass={false}
        touchPitch={false}
      >
        <Camera ref={cameraRef} initialViewState={{ center: FRANCE_CENTER, zoom: FRANCE_ZOOM }} />
        {userLocation && <NativeUserLocation />}
        {profiles.map((p) => (
          <Marker key={p.id} id={p.id} lngLat={[p.longitude, p.latitude]} onPress={() => setSelectedId(p.id)}>
            <View style={[styles.marker, { borderColor: theme.accent, backgroundColor: theme.surface }]}>
              {p.avatar
                ? <Image source={{ uri: p.avatar }} style={styles.markerAvatar} />
                : <Text style={[styles.markerInitials, { color: theme.textPrimary }]}>{p.name.slice(0, 2).toUpperCase()}</Text>}
            </View>
          </Marker>
        ))}
      </Map>

      {selected && (
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <TouchableOpacity style={styles.cardBody} onPress={() => openProfile(selected)} disabled={selected.demo} activeOpacity={0.8}>
            <Text style={[styles.cardName, { color: theme.textPrimary }]} numberOfLines={1}>{selected.name}</Text>
            {!!selected.subtitle && <Text style={[styles.cardSub, { color: theme.textSecondary }]} numberOfLines={1}>{tr(selected.subtitle)}</Text>}
            {kind === 'influencer' && selected.followers != null && (
              <Text style={[styles.cardStrong, { color: theme.accent }]}>{formatFollowers(selected.followers)} {tr(' abonnés')}</Text>
            )}
            <Text style={[styles.cardStrong, { color: theme.accent }]}>
              {selected.demo ? tr('Profil de démonstration') : tr('Voir le profil →')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setSelectedId(null)} hitSlop={Space.md} accessibilityRole="button" accessibilityLabel={tr('Fermer')}>
            <X size={18} color={theme.textSecondary} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      )}

      <TouchableOpacity
        style={[styles.recenterBtn, { backgroundColor: theme.accent, shadowColor: theme.accent }]}
        onPress={recenter}
        activeOpacity={0.85}
      >
        {locationLoading
          ? <ActivityIndicator size="small" color={Colors.textPrimary} />
          : <Navigation size={20} color={Colors.textPrimary} strokeWidth={2} />}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  marker: {
    width: 38, height: 38, borderRadius: 19,
    borderWidth: 2.5, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
  },
  markerAvatar: { width: '100%', height: '100%' },
  markerInitials: { fontSize: FontSize.sm, fontWeight: '800' },
  card: {
    position: 'absolute', left: Space.lg, right: Space.lg, bottom: 120,
    flexDirection: 'row', alignItems: 'flex-start', gap: Space.md,
    borderRadius: Radius.md, borderWidth: 1, padding: Space.md, elevation: 6,
  },
  cardBody: { flex: 1, gap: Space.xs },
  cardName: { fontSize: FontSize.md, fontWeight: '700' },
  cardSub: { fontSize: FontSize.sm },
  cardStrong: { fontSize: FontSize.sm, fontWeight: '700' },
  recenterBtn: {
    position: 'absolute', bottom: 60, right: Space.lg,
    width: 48, height: 48, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center',
    shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 10, elevation: 6,
  },
});
