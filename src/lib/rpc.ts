// Calls one of the server actions (SECURITY DEFINER RPCs) that return
// { success: boolean, error?: string, ... } and normalises the outcome.
import { supabase } from './supabase';
import { logger } from './logger';

import { tr } from '../i18n/tr';
export type ActionResult<T = Record<string, unknown>> =
  | { ok: true; data: T }
  | { ok: false; message: string };

export type ServerAction =
  | 'checkout_cart' | 'purchase_flash_offer' | 'update_order_status'
  | 'propose_order_price' | 'respond_order_offer' | 'submit_review'
  | 'activate_boost' | 'activate_commission_pack' | 'cancel_commission_pack' | 'request_withdrawal'
  | 'generate_invoice' | 'register_push_token' | 'unregister_push_token'
  | 'admin_list_reports' | 'resolve_report'
  | 'admin_list_withdrawals' | 'complete_withdrawal' | 'reject_withdrawal' | 'set_rib_verified';

const GENERIC = tr('Une erreur est survenue. Réessayez.');

export async function callAction<T = Record<string, unknown>>(
  fn: ServerAction,
  args: Record<string, unknown> = {},
): Promise<ActionResult<T>> {
  try {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) {
      logger.captureError(`rpc_${fn}`, error);
      return { ok: false, message: GENERIC };
    }
    if (data && typeof data === 'object' && 'success' in data && !data.success) {
      return { ok: false, message: tr(String((data as { error?: string }).error ?? GENERIC)) };
    }
    return { ok: true, data: data as T };
  } catch (err) {
    logger.captureError(`rpc_${fn}`, err);
    return { ok: false, message: GENERIC };
  }
}
