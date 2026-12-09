import { supabase } from './supabase';
import { logger } from './logger';
import { tr } from '../i18n/tr';

/**
 * Checks via Supabase RPC whether the current user can message otherUserId.
 * Requires a shared order (merchant_id + influencer_id) between the two users.
 * Returns false on error (fail-closed).
 */
export async function canMessageUser(otherUserId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('can_message', { other_user_id: otherUserId });
    if (error) {
      if (error.code === 'PGRST202') return false; // RPC absente, silencieux
      throw error;
    }
    return data === true;
  } catch (err) {
    return false;
  }
}

/**
 * Opens an existing conversation or creates a new one between currentUserId and otherUserId.
 * Returns { allowed: false, reason } if no shared order exists.
 * Conversations are keyed by (min(a,b), max(a,b)) to avoid duplicates.
 */
export async function getOrCreateConversation(
  currentUserId: string,
  otherUserId: string,
): Promise<{ allowed: true; conversationId: string } | { allowed: false; reason: string }> {
  try {
    const allowed = await canMessageUser(otherUserId);
    if (!allowed) {
      return {
        allowed: false,
        reason: tr('Vous pouvez envoyer un message uniquement après avoir effectué une transaction avec cet utilisateur.'),
      };
    }

    // participant_a is always the lexicographically smaller UUID to avoid duplicates
    const [pa, pb] = [currentUserId, otherUserId].sort();

    const { data: existing } = await supabase
      .from('conversations')
      .select('id')
      .eq('participant_a', pa)
      .eq('participant_b', pb)
      .maybeSingle();

    if (existing) return { allowed: true, conversationId: existing.id };

    const { data: created, error } = await supabase
      .from('conversations')
      .insert({ participant_a: pa, participant_b: pb })
      .select('id')
      .single();

    if (error) {
      if (error.code === '42501') {
        return {
          allowed: false,
          reason: tr('Une transaction complétée est requise pour démarrer une conversation.'),
        };
      }
      throw error;
    }

    return { allowed: true, conversationId: created.id };
  } catch (err) {
    logger.captureError('get_or_create_conversation', err);
    return { allowed: false, reason: tr('Une erreur est survenue. Réessayez.') };
  }
}
