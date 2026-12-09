// Run with: npm test   (node --test, native TypeScript type stripping)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ORDER_TRANSITIONS, availableActions, canTransition, actorFor, canNegotiate, canReview, sellerNet, offerImpact,
} from '../orders.ts';

// Mirror of the SQL whitelist in update_order_status()
const SQL_WHITELIST = [
  ['seller', 'pending', 'accepted'],
  ['seller', 'pending', 'cancelled'],
  ['seller', 'accepted', 'in_progress'],
  ['seller', 'accepted', 'delivered'],
  ['seller', 'in_progress', 'delivered'],
  ['buyer', 'pending', 'cancelled'],
  ['buyer', 'delivered', 'completed'],
  ['buyer', 'delivered', 'in_progress'],
] as const;

test('UI transitions match the SQL whitelist exactly', () => {
  const ui: string[] = [];
  for (const [actor, byStatus] of Object.entries(ORDER_TRANSITIONS)) {
    for (const [from, actions] of Object.entries(byStatus)) {
      for (const a of actions ?? []) ui.push(`${actor}:${from}:${a.to}`);
    }
  }
  assert.deepEqual(ui.sort(), SQL_WHITELIST.map((t) => t.join(':')).sort());
});

test('only the buyer can release the payment', () => {
  assert.equal(canTransition('buyer', 'delivered', 'completed'), true);
  assert.equal(canTransition('seller', 'delivered', 'completed'), false);
  assert.equal(canTransition('seller', 'in_progress', 'completed'), false);
});

test('finished orders have no actions', () => {
  for (const actor of ['buyer', 'seller'] as const) {
    assert.deepEqual(availableActions(actor, 'completed'), []);
    assert.deepEqual(availableActions(actor, 'cancelled'), []);
  }
});

test('actorFor resolves buyer and seller', () => {
  const order = { merchant_id: 'b', influencer_id: 's' };
  assert.equal(actorFor(order, 'b'), 'buyer');
  assert.equal(actorFor(order, 's'), 'seller');
  assert.equal(actorFor(order, 'x'), null);
});

test('negotiation and reviews are gated by status', () => {
  assert.equal(canNegotiate('pending'), true);
  assert.equal(canNegotiate('accepted'), false);
  assert.equal(canReview('completed'), true);
  assert.equal(canReview('delivered'), false);
});

test('seller net never goes negative', () => {
  assert.equal(sellerNet(30000, 5250), 24750);
  assert.equal(sellerNet(100, 500), 0);
});

test('accepting an offer moves the price and fee difference, like the server', () => {
  const order = { total_price: 10000, buyer_fee_rate: 0.1, buyer_fee_amount: 1000, commission_rate: 0.085 };
  assert.deepEqual(offerImpact(order, 12000), { buyerDebit: 2200, sellerNet: 10980 });
  assert.deepEqual(offerImpact(order, 8000), { buyerDebit: -2200, sellerNet: 7320 });
  assert.equal(offerImpact(order, 10000).buyerDebit, 0);
  // 8.5% of 17.00 € is 144.5 cents: half cents round up, as ROUND() does in SQL
  assert.equal(offerImpact(order, 1700).sellerNet, 1700 - 145);
});
