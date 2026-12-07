import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { supabase } from '../lib/supabase';
import { logger } from '../lib/logger';

/** Every brand that finished onboarding, newest first: the category and boost sections miss new ones. */
export function useAllBrands() {
  const [brands, setBrands] = useState<any[]>([]);

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    supabase
      .from('profiles')
      .select('id, display_name, avatar_url, verified_badge, average_rating, review_count, bio, category, niche')
      .eq('role', 'merchant')
      .eq('onboarding_completed', true)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data, error }) => {
        if (error) logger.captureError('all_brands_load', error);
        else if (!cancelled) setBrands(data ?? []);
      });
    return () => { cancelled = true; };
  }, []));

  return brands;
}
