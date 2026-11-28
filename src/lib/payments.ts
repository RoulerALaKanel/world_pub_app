// Wallet deposits. The wallet is NEVER credited from the client: Stripe's
// webhook (supabase/functions/stripe-webhook) calls credit_wallet_deposit()
// once the payment has really succeeded.
import { Platform } from 'react-native';
import { supabase } from './supabase';

import { tr } from '../i18n/tr';
export const MIN_DEPOSIT_CENTS = 100;

export type DepositResult =
  | { status: 'redirected' }   // web: the browser is leaving for Stripe Checkout
  | { status: 'credited' }     // local mock: credited immediately
  | { status: 'error'; message: string };

/** Web: opens Stripe Checkout. Returns to /wallet?deposit=success|cancel */
export async function startWebDeposit(amountCents: number): Promise<DepositResult> {
  if (!Number.isInteger(amountCents) || amountCents < MIN_DEPOSIT_CENTS) {
    return { status: 'error', message: tr('Le montant minimum est de 1 €.') };
  }
  const origin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : '';
  const { data, error } = await supabase.functions.invoke('create-checkout-session', {
    body: {
      amount: amountCents,
      success_url: `${origin}/wallet?deposit=success`,
      cancel_url: `${origin}/wallet?deposit=cancel`,
    },
  });
  if (error || !data) return { status: 'error', message: tr('Impossible d\'ouvrir le paiement. Réessayez.') };
  if (data.simulated) return { status: 'credited' };
  if (!data.url) return { status: 'error', message: tr('Impossible d\'ouvrir le paiement. Réessayez.') };
  window.location.assign(data.url);
  return { status: 'redirected' };
}

/** Native: creates the PaymentIntent used by the Stripe payment sheet */
export async function createNativePaymentIntent(amountCents: number): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke('create-payment-intent', {
    body: { amount: amountCents, currency: 'eur' },
  });
  return error ? null : (data?.clientSecret ?? null);
}

/**
 * After a successful payment the webhook credits the wallet within a few
 * seconds. Polls until the balance moves (or gives up after ~15 s).
 */
export async function waitForWalletCredit(userId: string, previousBalance: number, timeoutMs = 15_000): Promise<number | null> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const { data } = await supabase.from('wallets').select('balance').eq('user_id', userId).maybeSingle();
    if (data && data.balance > previousBalance) return data.balance;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return null;
}
