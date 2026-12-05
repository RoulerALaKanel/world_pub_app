// Profiles to show on the map (web: mapcn, native: react-native-maps).
// Coordinates come from the profile's free-text city (src/data/frCities.ts).
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { logger } from '../lib/logger';
import { geocodeCity, spread } from '../data/frCities';
import { SHOW_DEMO_DATA } from '../lib/demoData';
import { SEED_INFLUENCERS, FAKE_BRANDS } from '../data/seedData';

import { useBlockedIds } from '../lib/safety';
import { tr } from '../i18n/tr';
export interface MapProfile {
  id: string;
  name: string;
  avatar: string | null;
  subtitle: string;
  location: string;
  followers: number | null;
  latitude: number;
  longitude: number;
  demo: boolean;
}

export function useMapProfiles(kind: 'influencer' | 'merchant') {
  const blockedIds = useBlockedIds();
  const [profiles, setProfiles] = useState<MapProfile[]>([]);
  const [unlocated, setUnlocated] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, display_name, avatar_url, location, niche, category, total_followers')
          .eq('role', kind)
          .eq('onboarding_completed', true)
          .limit(500);
        if (error) throw error;

        let missing = 0;
        const located: MapProfile[] = [];
        for (const p of data ?? []) {
          const point = geocodeCity(p.location);
          if (!point) { missing++; continue; }
          const { lat, lng } = spread(point, p.id);
          located.push({
            id: p.id,
            name: p.display_name || tr('Profil'),
            avatar: p.avatar_url || null,
            subtitle: (kind === 'influencer' ? p.niche : p.category || p.niche) || '',
            location: p.location ?? '',
            followers: kind === 'influencer' ? p.total_followers ?? null : null,
            latitude: lat,
            longitude: lng,
            demo: false,
          });
        }

        if (SHOW_DEMO_DATA) {
          const demos = kind === 'influencer'
            ? SEED_INFLUENCERS.map((i) => ({
                id: i.id, name: i.name, avatar: i.avatar, subtitle: i.niche, location: i.location,
                followers: i.followers_raw, latitude: i.latitude, longitude: i.longitude, demo: true,
              }))
            : FAKE_BRANDS.map((b) => ({
                id: b.id, name: b.name, avatar: b.avatar, subtitle: b.sector, location: b.location,
                followers: null, latitude: b.latitude, longitude: b.longitude, demo: true,
              }));
          located.push(...demos);
        }

        if (!cancelled) { setProfiles(located); setUnlocated(missing); }
      } catch (err) {
        logger.captureError('map_profiles_load', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [kind]);

  return { profiles: profiles.filter((p) => !blockedIds.has(p.id)), unlocated, loading };
}

export function formatFollowers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.', ',')} M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)} k`;
  return String(n);
}
