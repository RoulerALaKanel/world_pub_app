// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SERVICE_FEE_RATE, BASE_COMMISSION_EXCLUSIVE, COMMISSION_PACKS, computeCommissionRate, activePackOf,
  BUYER_FEE_RATE, computeBuyerFee, buyerTotal, cancellationRefund,
} from '../commission.ts';

// Must match get_effective_commission_rate() / buyer_fee_rate() in
// supabase/migrations/20261127130000_fees_10_percent_each_side.sql
test('base rates match the server', () => {
  assert.equal(SERVICE_FEE_RATE, 0.10);
  assert.equal(BASE_COMMISSION_EXCLUSIVE, 0.05);
  assert.equal(BUYER_FEE_RATE, 0.10);
  assert.equal(computeCommissionRate(false, null), 0.10);
  assert.equal(computeCommissionRate(true, null), 0.05);
});

test('packs match the commission_packs seed', () => {
  assert.deepEqual(
    COMMISSION_PACKS.map((p) => [p.id, p.price, p.discount]),
    [[1, 250, 0.015], [2, 500, 0.03], [3, 1000, 0.06], [4, 1500, 0.085]],
  );
});

test('pack discounts apply and never go below zero', () => {
  assert.deepEqual([1, 2, 3, 4].map((id) => computeCommissionRate(false, id)), [0.085, 0.07, 0.04, 0.015]);
  assert.equal(computeCommissionRate(true, 4), 0);
});

// Packs are monthly subscriptions: mirrors get_effective_commission_rate() in
// supabase/migrations/20261127120000_commission_pack_subscriptions.sql
test('a pack only applies until the end of its paid month', () => {
  const now = Date.parse('2026-11-27T12:00:00Z');
  assert.equal(activePackOf({ active_pack_id: 3, pack_expires_at: '2026-12-27T12:00:00Z' }, now), 3);
  assert.equal(activePackOf({ active_pack_id: 3, pack_expires_at: '2026-11-27T11:59:59Z' }, now), null);
  assert.equal(activePackOf({ active_pack_id: 3, pack_expires_at: null }, now), null);
  assert.equal(activePackOf({ active_pack_id: null, pack_expires_at: '2026-12-27T12:00:00Z' }, now), null);
  assert.equal(activePackOf(null, now), null);
});

test('buyer pays the price + 10 %, a cancellation refunds the price + half the fee', () => {
  assert.equal(computeBuyerFee(45_000), 4_500);
  assert.equal(buyerTotal(45_000), 49_500);
  assert.equal(computeBuyerFee(0), 0);
  assert.equal(cancellationRefund(45_000, 4_500), 47_250);
  assert.equal(cancellationRefund(1_005, 101), 1_005 + 51); // odd fee: World Pub keeps the lower half (50)
  assert.equal(cancellationRefund(10_000, 0), 10_000);      // orders before the new grid
});
