// ─── Commission system ────────────────────────────────────────────────────────
//
// World Pub takes 10 % on each side of an order
// (supabase/migrations/20261127130000_fees_10_percent_each_side.sql):
//   Seller : 10 % deducted from the payout (5 % exclusive — wallet.is_exclusive),
//            reduced by the pack subscription; never below 0 %.
//   Buyer  : 10 % service fee ADDED to the listed price at checkout.
//   Cancelled order: the buyer gets the price + half of the buyer fee back.

/** Taux vendeur de référence — modifier uniquement ici */
export const SERVICE_FEE_RATE = 0.10; // 10 %

export const BASE_COMMISSION_STANDARD  = SERVICE_FEE_RATE;       // 10 %
export const BASE_COMMISSION_EXCLUSIVE = SERVICE_FEE_RATE / 2;   // 5 %

/** Frais de service payés par l'acheteur, en plus du prix affiché */
export const BUYER_FEE_RATE = 0.10; // 10 %

/** Buyer fee for one order (cents), rounded like the server (per order). */
export function computeBuyerFee(priceCents: number): number {
  return priceCents > 0 ? Math.round(priceCents * BUYER_FEE_RATE) : 0;
}

/** What the buyer pays for one order: listed price + buyer fee (cents). */
export function buyerTotal(priceCents: number): number {
  return priceCents + computeBuyerFee(priceCents);
}

/** Refunded to the buyer when an order is cancelled: price + half the buyer fee. */
export function cancellationRefund(priceCents: number, buyerFeeCents: number): number {
  return priceCents + buyerFeeCents - Math.floor(buyerFeeCents / 2);
}

export interface CommissionPack {
  id: number;
  label: string;
  price: number;        // in euros
  discount: number;     // absolute reduction e.g. 0.025 = −2.5 pp
  displayDiscount: string; // "−2,5 %"
}

// Réductions absolues en points de pourcentage (commission vendeur uniquement).
// Résultats avec le taux standard de 10 % :
//   Starter   : 10 − 1,5 = 8,5 %
//   Essentiel : 10 − 3   = 7 %
//   Business  : 10 − 6   = 4 %
//   Premium   : 10 − 8,5 = 1,5 %
export const COMMISSION_PACKS: CommissionPack[] = [
  { id: 1, label: 'Pack Starter',     price: 250,  discount: 0.015, displayDiscount: '−1,5 %' },
  { id: 2, label: 'Pack Essentiel',   price: 500,  discount: 0.03,  displayDiscount: '−3 %'   },
  { id: 3, label: 'Pack Business',    price: 1000, discount: 0.06,  displayDiscount: '−6 %'   },
  { id: 4, label: 'Pack Premium',     price: 1500, discount: 0.085, displayDiscount: '−8,5 %' },
];

// ─── Pack subscriptions ───────────────────────────────────────────────────────
// Packs are monthly subscriptions paid from the wallet (price = per month).
// Mirrors wallets.pack_expires_at / pack_auto_renew and
// supabase/migrations/20261127120000_commission_pack_subscriptions.sql:
// a pack whose period has ended gives no discount, even before renewal runs.

export interface PackSubscriptionFields {
  active_pack_id: number | null;
  pack_expires_at?: string | null;
  pack_auto_renew?: boolean | null;
}

/** The pack whose discount currently applies, or null (none or period ended). */
export function activePackOf(wallet: PackSubscriptionFields | null | undefined, now = Date.now()): number | null {
  if (!wallet?.active_pack_id || !wallet.pack_expires_at) return null;
  return new Date(wallet.pack_expires_at).getTime() > now ? wallet.active_pack_id : null;
}

/**
 * Compute the effective commission rate (déduit des revenus de l'influenceur).
 *
 * @param isExclusive  Whether the wallet has exclusive status
 * @param packId       Optional active pack id (1–4). Pass null/undefined for no pack.
 * @returns            A rate between 0 and 1 (e.g. 0.10 = 10 %)
 */
export function computeCommissionRate(isExclusive: boolean, packId?: number | null): number {
  const base = isExclusive ? BASE_COMMISSION_EXCLUSIVE : BASE_COMMISSION_STANDARD;
  const pack = packId ? COMMISSION_PACKS.find((p) => p.id === packId) : null;
  const discount = pack?.discount ?? 0;
  return Math.max(0, Math.round((base - discount) * 10000) / 10000);
}

/**
 * Compute the commission amount for a given order total (in cents).
 * montant_net = totalCents * (1 − rate)
 *
 * @param totalCents   Order total in cents
 * @param isExclusive  Wallet exclusive status
 * @param packId       Active pack id (optional)
 * @returns            Commission amount in cents (integer, rounded)
 */
export function computeCommissionAmount(
  totalCents: number,
  isExclusive: boolean,
  packId?: number | null,
): number {
  if (totalCents <= 0) return 0;
  const rate = computeCommissionRate(isExclusive, packId);
  return Math.round(totalCents * rate);
}

/**
 * Validate that a commission rate and pack combination is legitimate.
 * Use this server-side (or in Edge Functions) before persisting invoices.
 */
export function validateCommissionParams(
  isExclusive: boolean,
  packId: number | null | undefined,
  claimedRate: number,
): { valid: boolean; expectedRate: number; error?: string } {
  const expectedRate = computeCommissionRate(isExclusive, packId);

  // Allow a 0.001 floating-point tolerance
  if (Math.abs(claimedRate - expectedRate) > 0.001) {
    return {
      valid: false,
      expectedRate,
      error: `Taux revendiqué (${claimedRate}) ne correspond pas au taux attendu (${expectedRate})`,
    };
  }
  return { valid: true, expectedRate };
}

/** Format a rate as a readable percentage string: 0.085 → "8,5 %" */
export function formatRate(rate: number): string {
  const pct = Math.round(rate * 1000) / 10; // one decimal
  return `${pct.toString().replace('.', ',')} %`;
}
