// Native stub: the mapcn web map (WebMap.web.tsx) relies on MapLibre GL, the
// DOM and Tailwind. iOS/Android use react-native-maps in app/(tabs)/map.tsx.
import type { MapProfile } from '../src/hooks/useMapProfiles';

export default function WebMap(_props: { profiles: MapProfile[]; dark: boolean; kind: 'influencer' | 'merchant' }) {
  return null;
}
