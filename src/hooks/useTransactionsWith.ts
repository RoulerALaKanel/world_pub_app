import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { logger } from '../lib/logger';

/**
 * Retourne un Set des user_id avec lesquels l'utilisateur courant
 * a effectué au moins une transaction complétée.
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
        const { data } = await supabase
          .from('transactions')
          .select('user_id, recipient_id')
          .eq('status', 'completed')
          .or(`user_id.eq.${user.id},recipient_id.eq.${user.id}`);

        const ids = new Set<string>();
        (data || []).forEach((t: any) => {
          if (t.user_id !== user.id) ids.add(t.user_id);
          if (t.recipient_id && t.recipient_id !== user.id) ids.add(t.recipient_id);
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
