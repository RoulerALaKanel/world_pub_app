import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pushLinkToRoute } from '../pushLinks.ts';

test('accepts the in-app links the server writes', () => {
  assert.equal(pushLinkToRoute('/orders'), '/orders');
  assert.equal(pushLinkToRoute('/wallet'), '/wallet');
  assert.equal(
    pushLinkToRoute('/(tabs)/messages/0b6a9c52-1f27-4f6e-9d6a-1c5a9a1a2b3c'),
    '/(tabs)/messages/0b6a9c52-1f27-4f6e-9d6a-1c5a9a1a2b3c',
  );
});

test('refuses anything that could leave the app or climb out of it', () => {
  assert.equal(pushLinkToRoute('https://example.com'), null);
  assert.equal(pushLinkToRoute('//example.com/orders'), null);
  assert.equal(pushLinkToRoute('/orders/../admin-withdrawals'), null);
  assert.equal(pushLinkToRoute('/admin-withdrawals'), null);
  assert.equal(pushLinkToRoute('/orders://x'), null);
});

test('empty or odd values open nothing', () => {
  assert.equal(pushLinkToRoute(''), null);
  assert.equal(pushLinkToRoute(undefined), null);
  assert.equal(pushLinkToRoute(42), null);
});
