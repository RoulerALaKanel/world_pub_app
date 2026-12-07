import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { logger } from '../lib/logger';

// Legacy in-memory item shape (used by marketplace service cards)
export interface CartItem {
  service_id?: string;
  pack_id?: string;
  title: string;
  price: number;
  type?: string;
  influencer_id?: string;
  influencer_name?: string;
}

// Supabase-backed annonce item (used by cart screen)
export interface CartAnnonceItem {
  id: string;
  annonce_id: string;
  seller_id: string;
  quantity: number;
  annonce: {
    title: string;
    price: number;
    price_type: string;
    category: string;
  };
  seller: {
    display_name: string;
    avatar_url: string | null;
  };
}

interface CartContextType {
  // Legacy in-memory items (services from influencer cards)
  items: CartItem[];
  count: number;
  total: number;
  addItem: (item: CartItem) => void;
  removeItem: (id: string) => void;

  // Supabase-backed annonce items
  annonceItems: CartAnnonceItem[];
  annonceCount: number;
  annonceLoading: boolean;
  /** Resolves false when the item could not be saved */
  addToCart: (annonceId: string, sellerId: string) => Promise<boolean>;
  removeFromCart: (cartItemId: string) => Promise<void>;
  isInCart: (annonceId: string) => boolean;
  clearAnnonceCart: () => Promise<void>;
  reloadCart: () => Promise<void>;

  // Combined count for header badge
  totalCount: number;

  // Full cart clear (used after checkout)
  clearCart: () => Promise<void>;
}

const CartContext = createContext<CartContextType>({} as CartContextType);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();

  // ── In-memory service items (legacy) ──────────────────────────────────────
  const [items, setItems] = useState<CartItem[]>([]);

  const addItem = (item: CartItem) => {
    const key = item.service_id || item.pack_id;
    setItems(prev => prev.some(i => (i.service_id || i.pack_id) === key) ? prev : [...prev, item]);
  };

  const removeItem = (id: string) => {
    setItems(prev => prev.filter(i => (i.service_id || i.pack_id) !== id));
  };

  const total = items.reduce((s, i) => s + i.price, 0);

  // ── Supabase-backed annonce items ──────────────────────────────────────────
  const [annonceItems, setAnnonceItems] = useState<CartAnnonceItem[]>([]);
  const [annonceLoading, setAnnonceLoading] = useState(false);

  const reloadCart = useCallback(async () => {
    if (!user) return;
    setAnnonceLoading(true);
    try {
      const { data } = await supabase
        .from('cart_items')
        .select(`
          id,
          annonce_id,
          seller_id,
          quantity,
          annonce:annonces(title, price, price_type, category),
          seller:profiles!cart_items_seller_id_fkey(display_name, avatar_url)
        `)
        .eq('buyer_id', user.id)
        .order('added_at', { ascending: false });
      setAnnonceItems((data as unknown as CartAnnonceItem[]) || []);
    } catch (err) {
      logger.captureError('cart_load', err);
    } finally {
      setAnnonceLoading(false);
    }
  }, [user]);

  useEffect(() => { reloadCart(); }, [reloadCart]);

  const addToCart = async (annonceId: string, sellerId: string) => {
    if (!user) return false;
    try {
      const { error } = await supabase.from('cart_items').upsert(
        { buyer_id: user.id, annonce_id: annonceId, seller_id: sellerId },
        { onConflict: 'buyer_id,annonce_id' }
      );
      if (error) throw error;
      await reloadCart();
      return true;
    } catch (err) {
      logger.captureError('cart_add', err);
      return false;
    }
  };

  const removeFromCart = async (cartItemId: string) => {
    try {
      await supabase.from('cart_items').delete().eq('id', cartItemId);
      setAnnonceItems(prev => prev.filter(i => i.id !== cartItemId));
    } catch (err) {
      logger.captureError('cart_remove', err);
    }
  };

  const isInCart = (annonceId: string) =>
    annonceItems.some(i => i.annonce_id === annonceId);

  const clearAnnonceCart = async () => {
    if (!user) return;
    try {
      await supabase.from('cart_items').delete().eq('buyer_id', user.id);
      setAnnonceItems([]);
    } catch (err) {
      logger.captureError('cart_clear', err);
    }
  };

  const clearCart = async () => {
    setItems([]);
    await clearAnnonceCart();
  };

  const totalCount = items.length + annonceItems.length;

  return (
    <CartContext.Provider value={{
      items,
      count: items.length,
      total,
      addItem,
      removeItem,
      annonceItems,
      annonceCount: annonceItems.length,
      annonceLoading,
      addToCart,
      removeFromCart,
      isInCart,
      clearAnnonceCart,
      reloadCart,
      totalCount,
      clearCart,
    }}>
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);
