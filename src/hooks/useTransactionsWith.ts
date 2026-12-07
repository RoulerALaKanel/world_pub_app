import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { logger } from '../lib/logger';

/**
 * Retourne un Set des user_id avec lesquels l'utilisateur courant
 * a au moins une commande terminée.
 * Utilisé pour décider si un nom de marque doit être masqué.
 */
export function useTransactionsWith(): { transactedWith: Set<string>; loading: boolean } {
  const { user } = useAuth();
  const [transactedWith, setTransactedWith] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) { setLoading(false); return; }

    const load = async () => {
      try {
        const { data, error } = await supabase
          .from('orders')
          .select('merchant_id, influencer_id')
          .eq('status', 'completed')
          .or(`merchant_id.eq.${user.id},influencer_id.eq.${user.id}`);
        if (error) throw error;

        const ids = new Set<string>();
        (data || []).forEach((o) => {
          ids.add(o.merchant_id === user.id ? o.influencer_id : o.merchant_id);
        });
        setTransactedWith(ids);
      } catch (err) {
        logger.captureError('use_transactions_with', err);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [user]);

  return { transactedWith, loading };
}
