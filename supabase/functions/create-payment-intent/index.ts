// Native (iOS/Android) wallet deposit: creates the PaymentIntent shown in the
// Stripe payment sheet. The wallet is credited by stripe-webhook once Stripe
// confirms the payment (payment_intent.succeeded), never by the app.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import Stripe from 'npm:stripe@17.7.0';
import { corsHeaders, json, requireUser } from '../_shared/http.ts';

const MIN_CENTS = 100;
const MAX_CENTS = 1_000_000; // 10 000 €

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);

  try {
    const user = await requireUser(req);
    if (!user) return json({ error: 'Non authentifié' }, 401);

    const { amount, currency = 'eur' } = await req.json();
    const cents = Math.round(Number(amount));
    if (!Number.isInteger(cents) || cents < MIN_CENTS || cents > MAX_CENTS) {
      return json({ error: 'Montant invalide (1 € à 10 000 €)' }, 400);
    }
    if (currency !== 'eur') return json({ error: 'Devise non prise en charge' }, 400);

    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '');
    const paymentIntent = await stripe.paymentIntents.create({
      amount: cents,
      currency,
      metadata: { kind: 'wallet_deposit', user_id: user.id },
      // Card only: a wallet credit must not come from a reversible or deferred method
      // (SEPA debit, Klarna…) — the money could be spent before the payment fails.
      payment_method_types: ['card'],
    });

    return json({ clientSecret: paymentIntent.client_secret });
  } catch (err) {
    console.error('create-payment-intent', err);
    return json({ error: 'Erreur interne' }, 500);
  }
});
