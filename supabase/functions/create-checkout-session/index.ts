// Web wallet deposit: creates a Stripe Checkout session and returns its URL.
// The wallet is credited by stripe-webhook on checkout.session.completed.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import Stripe from 'npm:stripe@17.7.0';
import { corsHeaders, json, requireUser } from '../_shared/http.ts';

const MIN_CENTS = 100;
const MAX_CENTS = 1_000_000; // 10 000 €

/** Return URLs must point back to the app (no open redirect) */
function allowedReturnUrl(url: unknown, req: Request): string | null {
  if (typeof url !== 'string') return null;
  const allowed = (Deno.env.get('APP_ORIGINS') ?? '')
    .split(',').map((o) => o.trim()).filter(Boolean);
  const origin = req.headers.get('Origin');
  if (origin) allowed.push(origin);
  try {
    const parsed = new URL(url);
    return allowed.includes(parsed.origin) ? parsed.toString() : null;
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);

  try {
    const user = await requireUser(req);
    if (!user) return json({ error: 'Non authentifié' }, 401);

    const body = await req.json();
    const cents = Math.round(Number(body.amount));
    if (!Number.isInteger(cents) || cents < MIN_CENTS || cents > MAX_CENTS) {
      return json({ error: 'Montant invalide (1 € à 10 000 €)' }, 400);
    }
    const successUrl = allowedReturnUrl(body.success_url, req);
    const cancelUrl = allowedReturnUrl(body.cancel_url, req);
    if (!successUrl || !cancelUrl) return json({ error: 'Adresse de retour non autorisée' }, 400);

    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '');
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      // Card only (see create-payment-intent): no deferred or reversible methods.
      payment_method_types: ['card'],
      customer_email: user.email ?? undefined,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'eur',
          unit_amount: cents,
          product_data: { name: 'Crédit du portefeuille World Pub' },
        },
      }],
      // Only the session carries the metadata: payment_intent.succeeded for
      // this payment is therefore ignored by the webhook (no double credit).
      metadata: { kind: 'wallet_deposit', user_id: user.id },
      success_url: successUrl,
      cancel_url: cancelUrl,
    });

    return json({ url: session.url });
  } catch (err) {
    console.error('create-checkout-session', err);
    return json({ error: 'Erreur interne' }, 500);
  }
});
