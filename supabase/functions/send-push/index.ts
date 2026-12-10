// Sends a push notification when a row is added to `notifications`.
// Called by a Database Webhook (INSERT on public.notifications) with the service role key.
// The body only carries what is already in the row (title, short body, in-app link):
// the text of private messages is never included.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { adminClient, corsHeaders, json } from '../_shared/http.ts';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

interface NotificationRow { user_id?: string; title?: string; body?: string; link?: string; type?: string }

/** Constant-time comparison, so the key cannot be guessed byte by byte */
function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);

  // The anon key is public: only the service role key (the webhook's) may call this function
  const bearer = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!serviceKey || !sameSecret(bearer, serviceKey)) return json({ error: 'Non autorisé' }, 401);

  try {
    const payload = await req.json();
    const row: NotificationRow | undefined = payload?.record;
    if (payload?.type !== 'INSERT' || !row?.user_id) return json({ success: true, sent: 0 });

    const admin = adminClient();
    const { data: tokens, error } = await admin.from('push_tokens').select('token').eq('user_id', row.user_id);
    if (error) throw error;
    if (!tokens?.length) return json({ success: true, sent: 0 });

    const messages = tokens.map((t: { token: string }) => ({
      to: t.token,
      title: String(row.title ?? 'World Pub').slice(0, 100),
      body: String(row.body ?? '').slice(0, 200),
      data: { link: String(row.link ?? ''), type: String(row.type ?? '') },
      sound: 'default',
      channelId: 'default',
      priority: 'high',
    }));

    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
    const accessToken = Deno.env.get('EXPO_ACCESS_TOKEN');
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    const res = await fetch(EXPO_PUSH_URL, { method: 'POST', headers, body: JSON.stringify(messages) });
    if (!res.ok) throw new Error(`Expo push service answered ${res.status}`);
    const { data: tickets } = await res.json();

    // A phone that no longer exists (app removed): forget its token
    const dead: string[] = [];
    (tickets ?? []).forEach((t: { status?: string; details?: { error?: string } }, i: number) => {
      if (t?.status === 'error' && t.details?.error === 'DeviceNotRegistered') dead.push(messages[i].to);
    });
    if (dead.length) await admin.from('push_tokens').delete().in('token', dead);

    return json({ success: true, sent: messages.length - dead.length });
  } catch (err) {
    console.error('send-push', err);
    return json({ success: false, error: 'Erreur interne' }, 500);
  }
});
