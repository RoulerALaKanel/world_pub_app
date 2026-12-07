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
