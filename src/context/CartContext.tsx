import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { logger } from '../lib/logger';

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

  const totalCount = annonceItems.length;

  return (
    <CartContext.Provider value={{
      annonceItems,
      annonceCount: annonceItems.length,
      annonceLoading,
      addToCart,
      removeFromCart,
      isInCart,
      clearAnnonceCart,
      reloadCart,
      totalCount,
      clearCart: clearAnnonceCart,
    }}>
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);
