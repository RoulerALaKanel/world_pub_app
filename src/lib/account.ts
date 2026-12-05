// Account deletion goes through the `delete-account` edge function: only the
// server can erase the data and close the auth user.
import { supabase } from './supabase';
import { logger } from './logger';
import { tr } from '../i18n/tr';

export type DeleteAccountResult =
  | { status: 'deleted' }
  | { status: 'forfeit'; amount: number }  // cents left, below the withdrawal minimum
  | { status: 'error'; message: string };

export async function deleteAccount(password: string, forfeitBalance: boolean): Promise<DeleteAccountResult> {
  try {
    const { data, error } = await supabase.functions.invoke('delete-account', {
      body: { password, forfeit_balance: forfeitBalance },
    });
    if (error) throw error;
    if (data?.success) return { status: 'deleted' };
    if (data?.forfeit_required) return { status: 'forfeit', amount: data.forfeit_required };
    return { status: 'error', message: tr(String(data?.error ?? 'Une erreur est survenue. Réessayez.')) };
  } catch (err) {
    logger.captureError('account_delete', err);
    return { status: 'error', message: tr('Une erreur est survenue. Réessayez.') };
  }
}
