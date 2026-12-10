// ─────────────────────────────────────────────────────────────────────────────
// Local mock of the Supabase API, backed by SQLite (node:sqlite, no deps).
// DEV ONLY — no RLS, no realtime, minimal PostgREST subset.
//
//   npm run db:local     → starts this server on http://localhost:54321
//   npm run web:local    → starts Expo web pointed at it (EXPO_PUBLIC_LOCAL_SUPABASE_URL)
//
// Data lives in local-db/data.sqlite (gitignored). Delete it to reset;
// local-db/seed.mjs repopulates on next start.
// ─────────────────────────────────────────────────────────────────────────────
import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { seed } from './seed.mjs';
import { createRpcs, SERVER_ONLY_RPCS } from './rpcs.mjs';

const PORT = Number(process.env.LOCAL_DB_PORT || 54321);
const JWT_SECRET = 'local-dev-secret-not-for-production';
const DIR = path.dirname(fileURLToPath(import.meta.url));
const db = new DatabaseSync(path.join(DIR, 'data.sqlite'));

db.exec(`
  CREATE TABLE IF NOT EXISTS rows (
    tbl  TEXT NOT NULL,
    id   TEXT NOT NULL,
    data TEXT NOT NULL,
    seq  INTEGER PRIMARY KEY AUTOINCREMENT
  );
  CREATE UNIQUE INDEX IF NOT EXISTS rows_tbl_id ON rows(tbl, id);
  CREATE TABLE IF NOT EXISTS auth_users (
    id        TEXT PRIMARY KEY,
    email     TEXT UNIQUE NOT NULL,
    pass_hash TEXT NOT NULL,
    data      TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS refresh_tokens (token TEXT PRIMARY KEY, user_id TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
`);

// ─── Storage helpers ─────────────────────────────────────────────────────────
const now = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();

export const store = {
  all(tbl) {
    return db.prepare('SELECT data FROM rows WHERE tbl = ? ORDER BY seq').all(tbl).map((r) => JSON.parse(r.data));
  },
  get(tbl, id) {
    const r = db.prepare('SELECT data FROM rows WHERE tbl = ? AND id = ?').get(tbl, String(id));
    return r ? JSON.parse(r.data) : null;
  },
  put(tbl, row) {
    db.prepare(
      'INSERT INTO rows (tbl, id, data) VALUES (?, ?, ?) ON CONFLICT(tbl, id) DO UPDATE SET data = excluded.data',
    ).run(tbl, String(row.id), JSON.stringify(row));
    return row;
  },
  del(tbl, id) {
    db.prepare('DELETE FROM rows WHERE tbl = ? AND id = ?').run(tbl, String(id));
  },
  count() {
    return db.prepare('SELECT COUNT(*) AS n FROM rows').get().n;
  },
};

function nextCounter(name) {
  db.prepare('INSERT INTO counters (name, value) VALUES (?, 1) ON CONFLICT(name) DO UPDATE SET value = value + 1').run(name);
  return db.prepare('SELECT value FROM counters WHERE name = ?').get(name).value;
}

// Per-table defaults so screens don't crash on missing columns
const TABLE_DEFAULTS = {
  annonces: () => ({ status: 'active', price_type: 'fixe', accept_offers: false, image_url: null }),
  profiles: () => ({
    role: null, display_name: '', bio: '', avatar_url: '', location: '', niche: '',
    objectives: [], social_links: {}, social_stats: {}, onboarding_completed: false,
    verified_badge: false, is_identity_verified: false, followers_count: 0, total_followers: 0,
    total_avg_views: 0, avg_engagement_rate: 0, influencer_score: 0, influencer_category: null,
    platforms_connected: [], stats_last_updated: null, average_rating: 0, review_count: 0,
  }),
  wallets: () => ({
    balance: 0, pending_balance: 0, total_earned: 0, total_spent: 0, is_exclusive: false,
    active_pack_id: null, pack_expires_at: null, pack_auto_renew: false, referral_code: crypto.randomBytes(4).toString('hex').toUpperCase(), referred_by: null,
  }),
  notifications: () => ({ is_read: false, link: '', body: '' }),
  messages: () => ({ is_read: false }),
};

export function insertRow(tbl, input) {
  const ts = now();
  const row = {
    ...(TABLE_DEFAULTS[tbl]?.() ?? {}),
    created_at: ts,
    updated_at: ts,
    ...input,
  };
  if (row.id === undefined || row.id === null) row.id = uuid();
  return store.put(tbl, row);
}

// ─── Auth (GoTrue subset) ────────────────────────────────────────────────────
const b64url = (buf) => Buffer.from(buf).toString('base64url');
function signJwt(payload) {
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}
function verifyJwt(token) {
  try {
    const [h, b, s] = token.split('.');
    const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${h}.${b}`).digest('base64url');
    if (s !== expected) return null;
    const p = JSON.parse(Buffer.from(b, 'base64url').toString());
    if (p.exp && p.exp * 1000 < Date.now()) return null;
    return p;
  } catch {
    return null;
  }
}
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(pw, salt, 32).toString('hex')}`;
}
function checkPassword(pw, stored) {
  const [salt, hash] = stored.split(':');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), crypto.scryptSync(pw, salt, 32));
}

export function createAuthUser(email, password, metadata = {}) {
  const ts = now();
  const user = {
    id: uuid(), aud: 'authenticated', role: 'authenticated', email,
    email_confirmed_at: ts, phone: '', confirmed_at: ts, last_sign_in_at: ts,
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: metadata, identities: [], created_at: ts, updated_at: ts,
  };
  db.prepare('INSERT INTO auth_users (id, email, pass_hash, data) VALUES (?, ?, ?, ?)')
    .run(user.id, email, hashPassword(password), JSON.stringify(user));
  // Every account gets a wallet, like the production trigger
  insertRow('wallets', { user_id: user.id });
  return user;
}

function getAuthUser(id) {
  const r = db.prepare('SELECT data FROM auth_users WHERE id = ?').get(id);
  return r ? JSON.parse(r.data) : null;
}

function makeSession(user) {
  const expiresIn = 3600;
  const exp = Math.floor(Date.now() / 1000) + expiresIn;
  const access_token = signJwt({ sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated', exp });
  const refresh_token = crypto.randomBytes(24).toString('hex');
  db.prepare('INSERT INTO refresh_tokens (token, user_id) VALUES (?, ?)').run(refresh_token, user.id);
  return { access_token, token_type: 'bearer', expires_in: expiresIn, expires_at: exp, refresh_token, user };
}

function authError(res, status, code, msg) {
  send(res, status, { code: status, error_code: code, msg, error: code, error_description: msg });
}

function currentUserId(req) {
  const auth = req.headers.authorization || '';
  const p = verifyJwt(auth.replace(/^Bearer\s+/i, ''));
  return p?.sub ?? null;
}

// Password reset codes, printed in this terminal instead of being emailed
const recoveryCodes = new Map(); // email → { code, expires, attempts }

async function handleAuth(req, res, url, body) {
  const route = url.pathname.replace('/auth/v1', '');
  if (route === '/signup' && req.method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    if (!email || !body.password) return authError(res, 400, 'validation_failed', 'Email and password required');
    if (db.prepare('SELECT 1 FROM auth_users WHERE email = ?').get(email)) {
      return authError(res, 422, 'user_already_exists', 'User already registered');
    }
    const user = createAuthUser(email, String(body.password), body.data || {});
    return send(res, 200, makeSession(user));
  }
  if (route === '/token' && req.method === 'POST') {
    const grant = url.searchParams.get('grant_type');
    if (grant === 'password') {
      const email = String(body.email || '').trim().toLowerCase();
      const r = db.prepare('SELECT * FROM auth_users WHERE email = ?').get(email);
      if (!r || !checkPassword(String(body.password || ''), r.pass_hash)) {
        return authError(res, 400, 'invalid_credentials', 'Invalid login credentials');
      }
      return send(res, 200, makeSession(JSON.parse(r.data)));
    }
    if (grant === 'refresh_token') {
      const r = db.prepare('SELECT user_id FROM refresh_tokens WHERE token = ?').get(String(body.refresh_token || ''));
      const user = r && getAuthUser(r.user_id);
      if (!user) return authError(res, 400, 'refresh_token_not_found', 'Invalid Refresh Token');
      db.prepare('DELETE FROM refresh_tokens WHERE token = ?').run(body.refresh_token);
      return send(res, 200, makeSession(user));
    }
    return authError(res, 400, 'unsupported_grant_type', `Unsupported grant_type ${grant}`);
  }
  if (route === '/recover' && req.method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    if (db.prepare('SELECT 1 FROM auth_users WHERE email = ?').get(email)) {
      const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
      recoveryCodes.set(email, { code, expires: Date.now() + 3_600_000, attempts: 0 });
      console.log(`[local-db] Code de réinitialisation pour ${email} : ${code}`);
    }
    return send(res, 200, {});
  }
  if (route === '/verify' && req.method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const entry = body.type === 'recovery' ? recoveryCodes.get(email) : null;
    if (!entry || entry.expires < Date.now() || ++entry.attempts > 5 || entry.code !== String(body.token)) {
      return authError(res, 403, 'otp_expired', 'Token has expired or is invalid');
    }
    recoveryCodes.delete(email);
    const r = db.prepare('SELECT data FROM auth_users WHERE email = ?').get(email);
    return send(res, 200, makeSession(JSON.parse(r.data)));
  }
  if (route === '/user') {
    const uid = currentUserId(req);
    const user = uid && getAuthUser(uid);
    if (!user) return authError(res, 401, 'bad_jwt', 'invalid JWT');
    if (req.method === 'PUT') {
      if (body.data) user.user_metadata = { ...user.user_metadata, ...body.data };
      if (body.email) user.email = String(body.email).toLowerCase();
      user.updated_at = now();
      db.prepare('UPDATE auth_users SET data = ?, email = ? WHERE id = ?').run(JSON.stringify(user), user.email, uid);
      if (body.password) db.prepare('UPDATE auth_users SET pass_hash = ? WHERE id = ?').run(hashPassword(String(body.password)), uid);
    }
    return send(res, 200, user);
  }
  if (route === '/logout') {
    res.writeHead(204, CORS);
    return res.end();
  }
  if (route === '/settings') {
    return send(res, 200, { external: { email: true }, disable_signup: false, mailer_autoconfirm: true });
  }
  return authError(res, 404, 'not_found', `Auth route ${route} not implemented in local mock`);
}

// ─── PostgREST subset ────────────────────────────────────────────────────────
const singular = (t) => t.replace(/ies$/, 'y').replace(/s$/, '');

function splitTopLevel(str, sep = ',') {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of str) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === sep && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}

// "alias:table!hint(cols)" | "col" | "alias:col" | "*"
function parseSelect(sel) {
  return splitTopLevel(sel || '*').map((part) => {
    const m = part.match(/^(?:([\w]+):)?([\w]+)(?:!([\w]+))?(?:!inner)?\((.*)\)$/s);
    if (m) return { embed: true, alias: m[1] || m[2], table: m[2], hint: m[3], select: m[4] };
    const [a, c] = part.includes(':') ? part.split(':') : [null, part];
    return { embed: false, alias: a, col: c.replace(/::\w+$/, '').trim() };
  });
}

function getCol(row, col) {
  const jm = col.match(/^(\w+)->>?(\w+)$/);
  if (jm) return row[jm[1]]?.[jm[2]];
  return row[col];
}

function cmp(a, b) {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  const na = Number(a), nb = Number(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && a !== '' && b !== '') return na - nb;
  return String(a) < String(b) ? -1 : 1;
}

function likeToRegex(pattern, flags) {
  const esc = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[%*]/g, '.*').replace(/_/g, '.');
  return new RegExp(`^${esc}$`, flags);
}

function parseList(v) {
  return v.replace(/^\(|\)$/g, '').split(',').map((s) => s.trim().replace(/^"|"$/g, ''));
}

function testOp(rowVal, op, val) {
  switch (op) {
    case 'eq': return rowVal !== null && rowVal !== undefined && String(rowVal) === val;
    case 'neq': return String(rowVal) !== val;
    case 'gt': return rowVal != null && cmp(rowVal, val) > 0;
    case 'gte': return rowVal != null && cmp(rowVal, val) >= 0;
    case 'lt': return rowVal != null && cmp(rowVal, val) < 0;
    case 'lte': return rowVal != null && cmp(rowVal, val) <= 0;
    case 'like': return rowVal != null && likeToRegex(val, '').test(String(rowVal));
    case 'ilike': return rowVal != null && likeToRegex(val, 'i').test(String(rowVal));
    case 'is':
      if (val === 'null') return rowVal === null || rowVal === undefined;
      if (val === 'true') return rowVal === true;
      if (val === 'false') return rowVal === false;
      return false;
    case 'in': return parseList(val).includes(String(rowVal));
    case 'cs': {
      const want = val.startsWith('{') ? parseList(val.replace(/^\{|\}$/g, '')) : JSON.parse(val);
      if (Array.isArray(rowVal)) return [].concat(want).every((w) => rowVal.map(String).includes(String(w)));
      if (rowVal && typeof rowVal === 'object') return Object.entries(want).every(([k, v]) => rowVal[k] === v);
      return false;
    }
    case 'ov': {
      const want = parseList(val.replace(/^\{|\}$/g, ''));
      return Array.isArray(rowVal) && rowVal.some((x) => want.includes(String(x)));
    }
    case 'fts': case 'plfts': case 'wfts':
      return rowVal != null && String(rowVal).toLowerCase().includes(val.toLowerCase());
    default: return true;
  }
}

// "col.op.value" with optional "not."
function evalCondition(row, expr) {
  const lm = expr.match(/^(not\.)?(and|or)\((.*)\)$/s);
  if (lm) {
    const parts = splitTopLevel(lm[3]);
    const r = lm[2] === 'and' ? parts.every((p) => evalCondition(row, p)) : parts.some((p) => evalCondition(row, p));
    return lm[1] ? !r : r;
  }
  const m = expr.match(/^([\w>-]+)\.(not\.)?(\w+)\.(.*)$/s);
  if (!m) return true;
  const r = testOp(getCol(row, m[1]), m[3], m[4]);
  return m[2] ? !r : r;
}

const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

function applyFilters(rows, params) {
  let out = rows;
  for (const [key, value] of params) {
    if (RESERVED.has(key) || key.includes('.')) continue; // embedded filters ignored
    if (key === 'or' || key === 'and' || key === 'not.or' || key === 'not.and') {
      out = out.filter((r) => evalCondition(r, `${key}${value}`));
      continue;
    }
    const m = value.match(/^(not\.)?(\w+)\.(.*)$/s);
    if (!m) continue;
    out = out.filter((r) => {
      const ok = testOp(getCol(r, key), m[2], m[3]);
      return m[1] ? !ok : ok;
    });
  }
  return out;
}

function applyOrder(rows, order) {
  if (!order) return rows;
  const specs = order.split(',').map((s) => {
    const [col, ...mods] = s.split('.');
    return { col, desc: mods.includes('desc'), nullsFirst: mods.includes('nullsfirst') };
  });
  return [...rows].sort((a, b) => {
    for (const { col, desc, nullsFirst } of specs) {
      const av = getCol(a, col), bv = getCol(b, col);
      const an = av == null, bn = bv == null;
      if (an || bn) {
        if (an && bn) continue;
        // Postgres default: NULLS LAST for ASC, NULLS FIRST for DESC
        const nullFirst = nullsFirst || (desc && !specsHasNullsLast(order, col));
        return an ? (nullFirst ? -1 : 1) : (nullFirst ? 1 : -1);
      }
      const c = cmp(av, bv);
      if (c !== 0) return desc ? -c : c;
    }
    return 0;
  });
}
const specsHasNullsLast = (order, col) => new RegExp(`(^|,)${col}\\.[\\w.]*nullslast`).test(order);

function resolveEmbed(row, parentTable, spec) {
  const target = store.all(spec.table);
  let toOne = null, toMany = null;
  if (spec.hint) {
    // FK names look like "<table>_<column>_fkey"; table names may contain "_"
    const fkCol = (t) => (spec.hint.startsWith(`${t}_`) && spec.hint.endsWith('_fkey')
      ? spec.hint.slice(t.length + 1, -'_fkey'.length) : null);
    if (fkCol(parentTable)) toOne = fkCol(parentTable);            // parent.col → target.id
    else if (fkCol(spec.table)) toMany = fkCol(spec.table);        // target.col → parent.id
    else toOne = spec.hint;                                       // hint given as column name
  } else if (row[`${singular(spec.table)}_id`] !== undefined) {
    toOne = `${singular(spec.table)}_id`;
  } else if (row[`${spec.alias}_id`] !== undefined) {
    toOne = `${spec.alias}_id`;
  } else {
    toMany = `${singular(parentTable)}_id`;
  }
  if (toOne) {
    const found = target.find((t) => String(t.id) === String(row[toOne]));
    return found ? project(found, spec.table, spec.select) : null;
  }
  return target.filter((t) => String(t[toMany]) === String(row.id)).map((t) => project(t, spec.table, spec.select));
}

function project(row, table, select) {
  const fields = parseSelect(select);
  const out = {};
  for (const f of fields) {
    if (f.embed) out[f.alias] = resolveEmbed(row, table, f);
    else if (f.col === '*') Object.assign(out, row);
    else if (f.col === 'count' && !f.alias) out.count = 1;
    else out[f.alias || f.col] = getCol(row, f.col) ?? null;
  }
  return out;
}

const WRITE_LOCKED_TABLES = new Set([
  'wallets', 'transactions', 'orders', 'negotiations', 'purchases', 'featured_boosts',
  'referrals', 'invoices', 'reviews',
]);
const PROTECTED_COLUMNS = {
  profiles: ['is_identity_verified', 'verified_badge', 'verified_platform', 'verified_username', 'verified_at',
    'influencer_score', 'referred_by', 'referral_code', 'is_admin', 'average_rating', 'review_count'],
  user_personal_data: ['rib_verified'],
};

// Mirror of the trigger in 20261207160000_profile_city.sql
const withLocation = (row) => ({ ...row, location: row.show_location === false ? '' : (row.location_display ?? '').trim() });
const setsCity = (o) => 'location_display' in o || 'show_location' in o;

// Mirror of the trigger in 20261208120000_private_siret.sql
const storeSiret = (row, previous) => {
  if (row.siret) store.put('profile_private', { id: row.id, user_id: row.id, siret: row.siret });
  else if (previous && row.account_type !== previous.account_type && row.account_type !== 'professional'
    && store.get('profile_private', row.id)) store.del('profile_private', row.id);
  return { ...row, siret: null };
};

function pgError(res, status, code, message, details = null) {
  send(res, status, { code, message, details, hint: null });
}

function handleRest(req, res, url, body) {
  const table = decodeURIComponent(url.pathname.replace('/rest/v1/', '')).split('/')[0];
  const params = [...url.searchParams.entries()];
  const prefer = String(req.headers.prefer || '');
  const wantsObject = String(req.headers.accept || '').includes('vnd.pgrst.object');
  const returnRep = prefer.includes('return=representation');
  const select = url.searchParams.get('select') || '*';

  if (table.startsWith('rpc')) return handleRpc(req, res, url, body);

  const finish = (rows, status = 200, total = null) => {
    const out = rows.map((r) => project(r, table, select));
    const headers = {};
    if (total !== null) headers['Content-Range'] = `${out.length ? `0-${out.length - 1}` : '*'}/${total}`;
    if (wantsObject) {
      if (out.length !== 1) {
        return pgError(res, 406, 'PGRST116', 'JSON object requested, multiple (or no) rows returned',
          `The result contains ${out.length} rows`);
      }
      return send(res, status, out[0], headers);
    }
    return send(res, status, out, headers);
  };

  if (req.method === 'GET' || req.method === 'HEAD') {
    let rows = applyOrder(applyFilters(store.all(table), params), url.searchParams.get('order'));
    const total = rows.length;
    const offset = Number(url.searchParams.get('offset') || 0);
    const limit = url.searchParams.get('limit');
    rows = rows.slice(offset, limit ? offset + Number(limit) : undefined);
    const withCount = prefer.includes('count=');
    if (req.method === 'HEAD') {
      res.writeHead(200, { ...CORS, 'Content-Range': `*/${total}` });
      return res.end();
    }
    return finish(rows, 200, withCount ? total : null);
  }

  // Mirror of the production RLS lockdown (migration 20261126120000):
  // money tables are written only through RPCs.
  if (WRITE_LOCKED_TABLES.has(table) && req.method !== 'GET' && req.method !== 'HEAD') {
    if (req.method === 'POST') {
      return pgError(res, 403, '42501', `new row violates row-level security policy for table "${table}"`);
    }
    // UPDATE / DELETE without a matching policy affect 0 rows, silently
    if (!returnRep) { res.writeHead(204, CORS); return res.end(); }
    return finish([]);
  }
  if (table in PROTECTED_COLUMNS && (req.method === 'POST' || req.method === 'PATCH')) {
    const strip = (o) => { for (const c of PROTECTED_COLUMNS[table]) delete o[c]; return o; };
    body = Array.isArray(body) ? body.map(strip) : strip(body);
  }

  if (req.method === 'POST') {
    const items = Array.isArray(body) ? body : [body];
    // Mirrors of the triggers in 20261207120000_reports_and_blocks.sql
    if (table === 'messages') {
      const blocks = store.all('user_blocks');
      for (const m of items) {
        const c = store.get('conversations', m.conversation_id);
        const pair = c ? [c.participant_a, c.participant_b] : [];
        if (blocks.some((b) => pair.includes(b.blocker_id) && pair.includes(b.blocked_id))) {
          return pgError(res, 400, 'P0001', 'blocked');
        }
      }
    }
    if (table === 'content_reports') {
      for (const r of items) {
        const m = r.target_type === 'message' ? store.get('messages', r.target_id) : null;
        if (r.target_type === 'message' && m?.sender_id !== r.reported_user_id) return pgError(res, 400, 'P0001', 'message not found');
        Object.assign(r, { status: 'open', snapshot: m?.content ?? null, resolution_note: null, resolved_by: null, resolved_at: null });
      }
    }
    const upsert = prefer.includes('resolution=merge-duplicates') || prefer.includes('resolution=ignore-duplicates');
    const ignore = prefer.includes('resolution=ignore-duplicates');
    const conflictCols = (url.searchParams.get('on_conflict') || 'id').split(',');
    const existing = upsert ? store.all(table) : [];
    const written = [];
    for (const item of items) {
      if (upsert) {
        const match = existing.find((e) => conflictCols.every((c) => item[c] !== undefined && String(e[c]) === String(item[c])));
        if (match) {
          if (ignore) continue;
          const merged = { ...match, ...item, id: match.id, updated_at: now() };
          const kept = table === 'profiles' ? storeSiret(merged, match) : merged;
          written.push(store.put(table, table === 'profiles' && setsCity(item) ? withLocation(kept) : kept));
          continue;
        }
      }
      const row = insertRow(table, table === 'profiles' && item.location_display != null ? withLocation(item) : item);
      written.push(table === 'profiles' ? store.put(table, storeSiret(row)) : row);
      // Mirror of notify_new_message() (20261210120000_push_notifications.sql): no message text
      if (table === 'messages') {
        const c = store.get('conversations', row.conversation_id);
        const to = c && (c.participant_a === row.sender_id ? c.participant_b : c.participant_a);
        const target = to ? store.get('profiles', to) : null;
        if (to && to !== row.sender_id && !target?.deleted_at) {
          const sender = store.get('profiles', row.sender_id);
          insertRow('notifications', {
            user_id: to, type: 'message', title: 'Nouveau message',
            body: sender?.display_name || 'World Pub', link: `/(tabs)/messages/${row.conversation_id}`, is_read: false,
          });
        }
      }
    }
    if (!returnRep) { res.writeHead(201, CORS); return res.end(); }
    return finish(written, 201);
  }

  if (req.method === 'PATCH') {
    const rows = applyFilters(store.all(table), params);
    const updated = rows.map((r) => {
      const merged = { ...r, ...body, id: r.id, updated_at: body.updated_at ?? now() };
      const kept = table === 'profiles' ? storeSiret(merged, r) : merged;
      return store.put(table, table === 'profiles' && setsCity(body) ? withLocation(kept) : kept);
    });
    if (!returnRep) { res.writeHead(204, CORS); return res.end(); }
    return finish(updated);
  }

  if (req.method === 'DELETE') {
    const rows = applyFilters(store.all(table), params);
    rows.forEach((r) => store.del(table, r.id));
    if (!returnRep) { res.writeHead(204, CORS); return res.end(); }
    return finish(rows);
  }

  return pgError(res, 405, 'PGRST000', `Method ${req.method} not supported`);
}

// ─── RPC functions (local-db/rpcs.mjs mirrors the SQL) ───────────────────────
const RPCS = createRpcs({ store, insertRow, now, nextCounter });
setInterval(() => RPCS.renew_commission_packs(), 60_000).unref();

function handleRpc(req, res, url, body) {
  const fn = url.pathname.split('/').pop();
  const impl = RPCS[fn];
  if (!impl) {
    return pgError(res, 404, 'PGRST202', `Could not find the function public.${fn} in the local mock`);
  }
  if (SERVER_ONLY_RPCS.has(fn)) {
    return pgError(res, 403, '42501', `permission denied for function ${fn}`);
  }
  const args = req.method === 'GET' ? Object.fromEntries(url.searchParams) : (body || {});
  db.exec('BEGIN');
  try {
    const result = impl(args, currentUserId(req));
    db.exec('COMMIT');
    return send(res, 200, result);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// ─── Edge functions (local stand-ins) ────────────────────────────────────────
function handleFunction(req, res, url, body) {
  const name = url.pathname.split('/').pop();
  const uid = currentUserId(req);
  if (name === 'create-checkout-session') {
    // No Stripe locally: simulate an immediately successful card payment,
    // credited the same way the webhook does in production.
    if (!uid) return send(res, 401, { error: 'Non authentifié' });
    const amount = Math.round(Number(body.amount));
    if (!Number.isInteger(amount) || amount < 100) return send(res, 400, { error: 'Montant minimum : 1 €' });
    db.exec('BEGIN');
    RPCS.credit_wallet_deposit({ p_user_id: uid, p_amount: amount, p_payment_ref: `local_${crypto.randomUUID()}` });
    db.exec('COMMIT');
    return send(res, 200, { url: body.success_url || null, simulated: true });
  }
  if (name === 'delete-account') {
    if (!uid) return send(res, 401, { success: false, error: 'Non authentifié' });
    const r = db.prepare('SELECT pass_hash FROM auth_users WHERE id = ?').get(uid);
    if (!r || !checkPassword(String(body.password || ''), r.pass_hash)) {
      return send(res, 200, { success: false, error: 'Mot de passe incorrect' });
    }
    db.exec('BEGIN');
    try {
      const result = RPCS.delete_account({ p_user_id: uid, p_forfeit_balance: body.forfeit_balance === true });
      if (result.success) {
        db.prepare('DELETE FROM refresh_tokens WHERE user_id = ?').run(uid);
        db.prepare('DELETE FROM auth_users WHERE id = ?').run(uid);
      }
      db.exec('COMMIT');
      return send(res, 200, result);
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
  return send(res, 501, { error: `Edge function ${name} non disponible en local` });
}

// ─── Storage (public bucket, files kept under local-db/uploads/) ─────────────
const UPLOADS = path.join(DIR, 'uploads');

function readBytes(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

async function handleStorage(req, res, url) {
  const isPublic = url.pathname.startsWith('/storage/v1/object/public/');
  const rel = decodeURIComponent(url.pathname.replace(/^\/storage\/v1\/object\/(public\/)?/, ''));
  const file = path.join(UPLOADS, rel);
  if (!file.startsWith(UPLOADS + path.sep)) return send(res, 400, { error: 'invalid path' });
  if (req.method === 'GET' && isPublic) {
    if (!fs.existsSync(file)) return send(res, 404, { error: 'not found' });
    const type = fs.existsSync(`${file}.type`) ? fs.readFileSync(`${file}.type`, 'utf8') : 'application/octet-stream';
    res.writeHead(200, { ...CORS, 'Content-Type': type });
    return res.end(fs.readFileSync(file));
  }
  if (req.method === 'POST') {
    const uid = currentUserId(req);
    // Same rule as the storage policy: users write only in their own folder
    if (!uid || rel.split('/')[1] !== uid) return send(res, 403, { error: 'new row violates row-level security policy' });
    const bytes = await readBytes(req);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
    fs.writeFileSync(`${file}.type`, String(req.headers['content-type'] || 'application/octet-stream'));
    return send(res, 200, { Key: rel });
  }
  if (req.method === 'DELETE') {
    const uid = currentUserId(req);
    const { prefixes = [] } = JSON.parse((await readBytes(req)).toString() || '{}');
    const removed = prefixes.filter((p) => uid && p.split('/')[0] === uid);
    for (const p of removed) {
      const target = path.join(file, p);
      if (target.startsWith(file + path.sep)) { fs.rmSync(target, { force: true }); fs.rmSync(`${target}.type`, { force: true }); }
    }
    return send(res, 200, removed.map((name) => ({ name })));
  }
  return send(res, 501, { error: 'storage operation not available locally' });
}

// ─── HTTP plumbing ───────────────────────────────────────────────────────────
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,HEAD,OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Expose-Headers': 'Content-Range, X-Total-Count',
};

function send(res, status, payload, extra = {}) {
  res.writeHead(status, { ...CORS, 'Content-Type': 'application/json', ...extra });
  res.end(payload === undefined ? 'null' : JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { resolve({}); }
    });
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    // "*" does not cover Authorization in browsers: echo the requested headers
    res.writeHead(204, {
      ...CORS,
      'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] || '*',
      'Access-Control-Max-Age': '600',
    });
    return res.end();
  }
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname.startsWith('/storage/v1/object/')) return handleStorage(req, res, url);
  const body = await readBody(req);
  try {
    if (url.pathname.startsWith('/auth/v1')) return await handleAuth(req, res, url, body);
    if (url.pathname.startsWith('/rest/v1/')) return handleRest(req, res, url, body);
    if (url.pathname.startsWith('/functions/v1/')) return handleFunction(req, res, url, body);
    if (url.pathname === '/' || url.pathname === '/health') return send(res, 200, { ok: true, rows: store.count() });
    return send(res, 404, { error: 'not found' });
  } catch (err) {
    console.error(`[local-db] ${req.method} ${req.url}`, err);
    return pgError(res, 500, 'LOCAL500', String(err?.message || err));
  }
});

// Realtime websocket is not implemented: refuse upgrades cleanly
server.on('upgrade', (_req, socket) => socket.destroy());

if (store.count() === 0) {
  seed({ insertRow, createAuthUser, store });
  console.log('[local-db] Base vide → données de test insérées');
}

server.listen(PORT, () => {
  console.log(`[local-db] Supabase local (SQLite) sur http://localhost:${PORT}`);
});
