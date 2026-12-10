// Account deletion and moderation rules, run against the JavaScript mirror of the SQL RPCs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRpcs } from '../../../local-db/rpcs.mjs';

function setup() {
  const tables = new Map();
  const table = (t) => tables.get(t) ?? tables.set(t, new Map()).get(t);
  const store = {
    all: (t) => [...table(t).values()],
    get: (t, id) => table(t).get(String(id)) ?? null,
    put: (t, row) => { table(t).set(String(row.id), row); return row; },
    del: (t, id) => table(t).delete(String(id)),
  };
  let n = 0;
  const now = () => new Date().toISOString();
  const insertRow = (t, row) => store.put(t, { id: `${t}-${++n}`, created_at: now(), ...row });
  const rpc = createRpcs({ store, insertRow, now, nextCounter: () => ++n });
  const user = (id, wallet = {}, profile = {}) => {
    insertRow('profiles', { id, display_name: id, location: 'Lyon', ...profile });
    insertRow('wallets', { user_id: id, balance: 0, pending_balance: 0, ...wallet });
  };
  return { store, insertRow, rpc, user };
}

const order = (buyer, seller, status) => ({
  merchant_id: buyer, influencer_id: seller, status, total_price: 1000,
  commission_rate: 0.1, commission_amount: 100, buyer_fee_amount: 100, items: [],
});

test('delete_account is refused while an order is open', () => {
  const { rpc, user, insertRow, store } = setup();
  user('a'); user('b');
  insertRow('orders', order('a', 'b', 'delivered'));
  assert.equal(rpc.delete_account({ p_user_id: 'b' }).success, false);
  assert.equal(store.get('profiles', 'profiles-0')?.deleted_at, undefined);
});

test('delete_account is refused with a withdrawable balance or a pending withdrawal', () => {
  const { rpc, user, insertRow } = setup();
  user('rich', { balance: 1000 }); user('waiting');
  insertRow('transactions', { user_id: 'waiting', type: 'withdrawal', status: 'pending' });
  assert.equal(rpc.delete_account({ p_user_id: 'rich', p_forfeit_balance: true }).success, false);
  assert.equal(rpc.delete_account({ p_user_id: 'waiting' }).success, false);
});

test('delete_account asks before forfeiting a small balance, then anonymises and keeps invoices', () => {
  const { rpc, user, insertRow, store } = setup();
  user('a'); user('b', { balance: 300 });
  const profile = store.all('profiles').find((p) => p.display_name === 'b');
  store.put('profiles', { ...profile, id: 'b' });
  insertRow('orders', order('a', 'b', 'completed'));
  insertRow('user_personal_data', { user_id: 'b', iban: 'FR76' });

  assert.equal(rpc.delete_account({ p_user_id: 'b' }).forfeit_required, 300);
  assert.equal(rpc.delete_account({ p_user_id: 'b', p_forfeit_balance: true }).success, true);

  assert.equal(store.all('user_personal_data').length, 0);
  assert.equal(store.all('orders').length, 1);
  assert.equal(store.all('invoices')[0].influencer_snapshot.display_name, 'b');
  assert.equal(store.get('profiles', 'b').display_name, 'Compte supprimé');
});

test('only administrators list and resolve reports', () => {
  const { rpc, insertRow, store } = setup();
  insertRow('profiles', { id: 'admin', is_admin: true });
  insertRow('profiles', { id: 'user', is_admin: false });
  const report = insertRow('content_reports', { reporter_id: 'user', reported_user_id: 'admin', status: 'open' });
  assert.equal(rpc.admin_list_reports({}, 'user').success, false);
  assert.equal(rpc.resolve_report({ p_report_id: report.id, p_status: 'resolved' }, 'user').success, false);
  assert.equal(rpc.admin_list_reports({}, 'admin').reports.length, 1);
  assert.equal(rpc.resolve_report({ p_report_id: report.id, p_status: 'resolved' }, 'admin').success, true);
  assert.equal(store.get('content_reports', report.id).status, 'resolved');
  assert.equal(rpc.resolve_report({ p_report_id: report.id, p_status: 'dismissed' }, 'admin').success, false);
});

test('push tokens: a phone follows whoever signs in on it, and only valid tokens are kept', () => {
  const { rpc, store } = setup();
  const token = 'ExponentPushToken[abc123]';
  assert.equal(rpc.register_push_token({ p_token: token, p_platform: 'android' }, null).success, false);
  assert.equal(rpc.register_push_token({ p_token: 'not-a-token' }, 'a').success, false);
  assert.equal(rpc.register_push_token({ p_token: token, p_platform: 'android' }, 'a').success, true);
  assert.equal(rpc.register_push_token({ p_token: token, p_platform: 'android' }, 'b').success, true);
  const rows = store.all('push_tokens');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].user_id, 'b');
  // Another account cannot remove a token that is not theirs
  rpc.unregister_push_token({ p_token: token }, 'a');
  assert.equal(store.all('push_tokens').length, 1);
  rpc.unregister_push_token({ p_token: token }, 'b');
  assert.equal(store.all('push_tokens').length, 0);
});
