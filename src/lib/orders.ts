// Order lifecycle shared by the UI and the tests.
// Must match update_order_status() in
// supabase/migrations/20261126120000_secure_money_flows_and_orders.sql
//
// orders.merchant_id is the BUYER and orders.influencer_id the SELLER,
// whatever their profile role (an influencer can buy from another one).

import type { OrderStatus } from './database.types';

export type OrderActor = 'buyer' | 'seller';

export interface OrderAction {
  to: OrderStatus;
  label: string;
  /** Visual weight of the button */
  tone: 'primary' | 'secondary' | 'danger';
  /** Shown in a confirmation dialog before calling the RPC */
  confirm?: string;
}

export const ORDER_TRANSITIONS: Record<OrderActor, Partial<Record<OrderStatus, OrderAction[]>>> = {
  seller: {
    pending: [
      { to: 'accepted', label: 'Accepter', tone: 'primary' },
      { to: 'cancelled', label: 'Refuser', tone: 'danger', confirm: "L'acheteur sera remboursé du prix et de la moitié des frais de service." },
    ],
    accepted: [
      { to: 'in_progress', label: 'Commencer', tone: 'secondary' },
      { to: 'delivered', label: 'Marquer comme livrée', tone: 'primary' },
    ],
    in_progress: [{ to: 'delivered', label: 'Marquer comme livrée', tone: 'primary' }],
  },
  buyer: {
    pending: [
      { to: 'cancelled', label: 'Annuler', tone: 'danger', confirm: 'Vous serez remboursé du prix et de la moitié des frais de service sur votre portefeuille.' },
    ],
    delivered: [
      { to: 'completed', label: 'Valider la livraison', tone: 'primary', confirm: 'Le paiement sera libéré au vendeur. Cette action est définitive.' },
      { to: 'in_progress', label: 'Demander une retouche', tone: 'secondary' },
    ],
  },
};

export function availableActions(actor: OrderActor, status: OrderStatus): OrderAction[] {
  return ORDER_TRANSITIONS[actor][status] ?? [];
}

export function canTransition(actor: OrderActor, from: OrderStatus, to: OrderStatus): boolean {
  return availableActions(actor, from).some((a) => a.to === to);
}

export function actorFor(order: { merchant_id: string; influencer_id: string }, userId: string): OrderActor | null {
  if (order.influencer_id === userId) return 'seller';
  if (order.merchant_id === userId) return 'buyer';
  return null;
}

/** Only pending orders can still be renegotiated */
export const canNegotiate = (status: OrderStatus) => status === 'pending';
/** Reviews open once the buyer has validated the delivery */
export const canReview = (status: OrderStatus) => status === 'completed';

/** What the seller receives once the order is completed (cents) */
export function sellerNet(totalPrice: number, commissionAmount: number): number {
  return Math.max(0, totalPrice - commissionAmount);
}

/**
 * Money effect of accepting a price offer, computed like respond_order_offer()
 * with the rates frozen on the order (cents).
 */
export function offerImpact(
  order: { total_price: number; buyer_fee_rate: number; buyer_fee_amount: number; commission_rate: number },
  newPrice: number,
): { buyerDebit: number; sellerNet: number } {
  // Rates have 4 decimals: integer maths avoids float rounding on half cents
  const share = (rate: number) => Math.round((newPrice * Math.round(rate * 10000)) / 10000);
  return {
    // Negative: the difference is refunded to the buyer
    buyerDebit: newPrice + share(order.buyer_fee_rate) - (order.total_price + order.buyer_fee_amount),
    sellerNet: sellerNet(newPrice, share(order.commission_rate)),
  };
}
