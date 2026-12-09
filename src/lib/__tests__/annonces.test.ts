import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adTypesOf, priceStats, isPurchasable } from '../annonces.ts';

test('ad types come from the comma-separated category', () => {
  assert.deepEqual(adTypesOf('video_courte,instagram,test_produit'), ['video_courte', 'test_produit']);
  assert.deepEqual(adTypesOf('autre:Dédicace,tiktok'), ['autre']);
});

test('listings without an ad type count as « autre »', () => {
  assert.deepEqual(adTypesOf('collaboration'), ['autre']);
  assert.deepEqual(adTypesOf('instagram'), ['autre']);
  assert.deepEqual(adTypesOf(''), ['autre']);
});

test('price statistics', () => {
  assert.equal(priceStats([]), null);
  assert.deepEqual(priceStats([300, 100, 200]), { count: 3, min: 100, max: 300, avg: 200, median: 200 });
  assert.deepEqual(priceStats([100, 200, 300, 500]), { count: 4, min: 100, max: 500, avg: 275, median: 250 });
});

test('only fixed positive prices can be bought', () => {
  assert.equal(isPurchasable({ price: 1000, price_type: 'fixe' }), true);
  assert.equal(isPurchasable({ price: 1000, price_type: 'a_partir_de' }), false);
  assert.equal(isPurchasable({ price: 0, price_type: 'fixe' }), false);
});
