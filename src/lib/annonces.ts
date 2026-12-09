// An influencer's services for sale are rows of `annonces`: cart_items and the
// checkout_cart RPC only know those. Only a fixed, non-zero price can be paid
// directly ('fixed' is the spelling of the local seed).
export interface SellerAnnonce {
  id: string;
  user_id: string;
  title: string;
  description?: string | null;
  price: number;
  price_type: string;
  image_url?: string | null;
}

export function isPurchasable(a: Pick<SellerAnnonce, 'price' | 'price_type'>): boolean {
  return a.price > 0 && (a.price_type === 'fixe' || a.price_type === 'fixed');
}

// ─── Ad types ─────────────────────────────────────────────────────────────────
// `annonces.category` is a comma-separated list of ad types (and networks); older
// rows hold one of five generic categories. Labels live in src/lib/adTypes.ts.

export const AD_TYPE_KEYS = [
  'video_longue', 'presence_sur_place', 'video_courte', 'video_30sec', 'video_10sec',
  'partage_photo', 'test_produit', 'autre',
] as const;
export type AdTypeKey = typeof AD_TYPE_KEYS[number];

/** Ad types of a listing; « autre » when it has none (older rows, free text « autre:… ») */
export function adTypesOf(category: string): AdTypeKey[] {
  const found = new Set<AdTypeKey>();
  for (const part of (category ?? '').split(',')) {
    if (part.startsWith('autre:')) found.add('autre');
    else if ((AD_TYPE_KEYS as readonly string[]).includes(part)) found.add(part as AdTypeKey);
  }
  return found.size ? [...found] : ['autre'];
}

export interface PriceStats { count: number; min: number; avg: number; max: number; median: number }

/** Min, average, median and max of prices (cents); null when there is none */
export function priceStats(prices: number[]): PriceStats | null {
  if (!prices.length) return null;
  const s = [...prices].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return {
    count: s.length, min: s[0], max: s[s.length - 1],
    avg: Math.round(s.reduce((a, b) => a + b, 0) / s.length),
    median: s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2),
  };
}
