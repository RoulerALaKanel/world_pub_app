// Identity verification through a social network.
// The app sends the OAuth authorization code; this function exchanges it with
// the platform (client secret stays server-side), reads the real account and
// marks the profile as verified. Clients cannot set these columns themselves
// (trigger profiles_protect_privileged).
//
// Secrets (supabase secrets set …), per platform you enable:
//   INSTAGRAM_CLIENT_ID / INSTAGRAM_CLIENT_SECRET   (Instagram API with Instagram Login)
//   TIKTOK_CLIENT_KEY   / TIKTOK_CLIENT_SECRET      (Login Kit v2)
//   GOOGLE_CLIENT_ID    / GOOGLE_CLIENT_SECRET      (YouTube Data API v3)
//   TWITCH_CLIENT_ID    / TWITCH_CLIENT_SECRET
//   SNAPCHAT_CLIENT_ID  / SNAPCHAT_CLIENT_SECRET    (Login Kit)
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { adminClient, corsHeaders, json, requireUser } from '../_shared/http.ts';

type Platform = 'instagram' | 'tiktok' | 'youtube' | 'twitch' | 'snapchat';
interface Account { username: string; followers: number | null }

const env = (k: string) => Deno.env.get(k) ?? '';

async function postForm(url: string, form: Record<string, string>, headers: Record<string, string> = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(form),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`token exchange failed (${res.status}): ${JSON.stringify(body).slice(0, 200)}`);
  return body;
}

async function getJson(url: string, headers: Record<string, string>) {
  const res = await fetch(url, { headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`profile request failed (${res.status}): ${JSON.stringify(body).slice(0, 200)}`);
  return body;
}

const PROVIDERS: Record<Platform, { configured: () => boolean; fetchAccount: (code: string, redirectUri: string) => Promise<Account> }> = {
  instagram: {
    configured: () => !!env('INSTAGRAM_CLIENT_ID') && !!env('INSTAGRAM_CLIENT_SECRET'),
    async fetchAccount(code, redirectUri) {
      const tok = await postForm('https://api.instagram.com/oauth/access_token', {
        client_id: env('INSTAGRAM_CLIENT_ID'), client_secret: env('INSTAGRAM_CLIENT_SECRET'),
        grant_type: 'authorization_code', redirect_uri: redirectUri, code,
      });
      const accessToken = tok.access_token ?? tok.data?.[0]?.access_token;
      const me = await getJson(
        `https://graph.instagram.com/me?fields=user_id,username,followers_count&access_token=${encodeURIComponent(accessToken)}`, {});
      return { username: me.username, followers: me.followers_count ?? null };
    },
  },
  tiktok: {
    configured: () => !!env('TIKTOK_CLIENT_KEY') && !!env('TIKTOK_CLIENT_SECRET'),
    async fetchAccount(code, redirectUri) {
      const tok = await postForm('https://open.tiktokapis.com/v2/oauth/token/', {
        client_key: env('TIKTOK_CLIENT_KEY'), client_secret: env('TIKTOK_CLIENT_SECRET'),
        grant_type: 'authorization_code', redirect_uri: redirectUri, code,
      });
      const info = await getJson('https://open.tiktokapis.com/v2/user/info/?fields=open_id,username,display_name,follower_count',
        { Authorization: `Bearer ${tok.access_token}` });
      const u = info.data?.user ?? {};
      return { username: u.username || u.display_name, followers: u.follower_count ?? null };
    },
  },
  youtube: {
    configured: () => !!env('GOOGLE_CLIENT_ID') && !!env('GOOGLE_CLIENT_SECRET'),
    async fetchAccount(code, redirectUri) {
      const tok = await postForm('https://oauth2.googleapis.com/token', {
        client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'),
        grant_type: 'authorization_code', redirect_uri: redirectUri, code,
      });
      const ch = await getJson('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true',
        { Authorization: `Bearer ${tok.access_token}` });
      const item = ch.items?.[0];
      if (!item) throw new Error('no YouTube channel on this Google account');
      const subs = Number(item.statistics?.subscriberCount);
      return { username: item.snippet?.customUrl || item.snippet?.title, followers: Number.isFinite(subs) ? subs : null };
    },
  },
  twitch: {
    configured: () => !!env('TWITCH_CLIENT_ID') && !!env('TWITCH_CLIENT_SECRET'),
    async fetchAccount(code, redirectUri) {
      const tok = await postForm('https://id.twitch.tv/oauth2/token', {
        client_id: env('TWITCH_CLIENT_ID'), client_secret: env('TWITCH_CLIENT_SECRET'),
        grant_type: 'authorization_code', redirect_uri: redirectUri, code,
      });
      const users = await getJson('https://api.twitch.tv/helix/users',
        { Authorization: `Bearer ${tok.access_token}`, 'Client-Id': env('TWITCH_CLIENT_ID') });
      const u = users.data?.[0];
      if (!u) throw new Error('no Twitch user');
      return { username: u.login, followers: null };
    },
  },
  snapchat: {
    configured: () => !!env('SNAPCHAT_CLIENT_ID') && !!env('SNAPCHAT_CLIENT_SECRET'),
    async fetchAccount(code, redirectUri) {
      const basic = btoa(`${env('SNAPCHAT_CLIENT_ID')}:${env('SNAPCHAT_CLIENT_SECRET')}`);
      const tok = await postForm('https://accounts.snapchat.com/login/oauth2/access_token', {
        grant_type: 'authorization_code', redirect_uri: redirectUri, code,
      }, { Authorization: `Basic ${basic}` });
      const res = await fetch('https://kit.snapchat.com/v1/me', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tok.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: '{me{displayName externalId}}' }),
      });
      const me = await res.json().catch(() => ({}));
      const name = me.data?.me?.displayName;
      if (!res.ok || !name) throw new Error('no Snapchat profile');
      return { username: name, followers: null };
    },
  },
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);

  const user = await requireUser(req);
  if (!user) return json({ error: 'Non authentifié' }, 401);

  const { platform, code, redirect_uri } = await req.json().catch(() => ({}));
  const provider = PROVIDERS[platform as Platform];
  if (!provider || typeof code !== 'string' || typeof redirect_uri !== 'string') {
    return json({ error: 'Requête invalide' }, 400);
  }
  if (!provider.configured()) {
    return json({ error: 'La vérification par ce réseau n’est pas encore disponible.' }, 503);
  }

  let account: Account;
  try {
    account = await provider.fetchAccount(code, redirect_uri);
    if (!account.username) throw new Error('empty username');
  } catch (err) {
    console.error(`verify-social ${platform}`, err);
    return json({ error: 'Impossible de vérifier ce compte. Réessaie.' }, 502);
  }

  const db = adminClient();
  const username = account.username.startsWith('@') ? account.username : `@${account.username}`;

  // One social account can only verify one World Pub profile
  const { data: taken } = await db.from('profiles').select('id')
    .eq('verified_platform', platform).eq('verified_username', username).neq('id', user.id).limit(1);
  if (taken?.length) {
    return json({ error: 'Ce compte est déjà utilisé pour vérifier un autre profil.' }, 409);
  }

  const { data: profile } = await db.from('profiles')
    .select('platforms_connected, social_stats').eq('id', user.id).maybeSingle();
  const platforms = new Set<string>(profile?.platforms_connected ?? []);
  platforms.add(platform);
  const stats = { ...(profile?.social_stats ?? {}) };
  if (account.followers !== null) stats[platform] = { ...(stats[platform] ?? {}), followers: account.followers };

  const { error } = await db.from('profiles').update({
    is_identity_verified: true,
    verified_badge: true,
    verified_platform: platform,
    verified_username: username,
    verified_at: new Date().toISOString(),
    platforms_connected: [...platforms],
    social_stats: stats,
    [`${platform}_handle`]: username,
  }).eq('id', user.id);

  if (error) {
    console.error('verify-social update', error);
    return json({ error: 'Impossible d’enregistrer la vérification. Réessaie.' }, 500);
  }
  return json({ username, followers: account.followers });
});
