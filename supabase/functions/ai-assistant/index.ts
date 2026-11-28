// AI assistant for World Pub users (pricing, matching, ROI, engagement advice).
// The Anthropic API key stays server-side: set it with
//   supabase secrets set ANTHROPIC_API_KEY=...
// The app falls back to its built-in keyword answers when this function is
// unavailable (local dev, key not set, quota reached).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import Anthropic from 'npm:@anthropic-ai/sdk';
import { adminClient, corsHeaders, json, requireUser } from '../_shared/http.ts';

const MODEL = 'claude-opus-5-5';
const DAILY_LIMIT = 30;          // questions per user per day (cost control)
const MAX_HISTORY = 12;          // messages kept from the conversation
const MAX_CHARS = 2_000;         // per message

const SYSTEM = `Tu es l'assistant de World Pub, une plateforme française qui met en relation des influenceurs et des marques.
Tu aides sur : les prix du marché des prestations, le choix d'influenceurs, le calcul et l'amélioration du ROI, l'engagement.
Réponds en français, de façon concrète et brève (quelques phrases ou une courte liste). Donne des fourchettes en euros quand on te parle de prix.
Fonctionnement de la plateforme : l'acheteur paie le prix affiché plus 10 % de frais de service ; l'argent reste en séquestre jusqu'à la validation de la livraison ;
une commission de 10 % (5 % en exclusif, réduite par des packs sur abonnement mensuel) est retenue sur le paiement du vendeur ;
une commande annulée est remboursée du prix et de la moitié des frais de service.
N'invente pas de chiffres sur un utilisateur précis : appuie-toi sur les données de marché fournies et dis-le quand une estimation est générale.`;

async function marketSnapshot(): Promise<string> {
  const db = adminClient();
  const [{ data: services }, { data: infs }] = await Promise.all([
    db.from('influencer_services').select('type, price').eq('is_active', true).gt('price', 0).limit(2000),
    db.from('profiles').select('niche, influencer_category, avg_engagement_rate')
      .eq('role', 'influencer').eq('onboarding_completed', true).limit(2000),
  ]);
  const byType: Record<string, number[]> = {};
  for (const s of services ?? []) (byType[s.type] ??= []).push(s.price);
  const priceLines = Object.entries(byType).map(([type, p]) => {
    p.sort((a, b) => a - b);
    const med = p[Math.floor(p.length / 2)];
    return `- ${type} : ${p.length} offres, min ${p[0] / 100} €, médiane ${med / 100} €, max ${p[p.length - 1] / 100} €`;
  });
  const rates = (infs ?? []).map((i) => Number(i.avg_engagement_rate)).filter((r) => r > 0);
  const avgEngagement = rates.length ? (rates.reduce((a, b) => a + b, 0) / rates.length).toFixed(1) : null;
  return [
    `Données de marché World Pub (centimes convertis en euros) :`,
    priceLines.length ? priceLines.join('\n') : '- pas encore assez d’offres publiées',
    `Influenceurs actifs : ${(infs ?? []).length}${avgEngagement ? `, engagement moyen ${avgEngagement} %` : ''}.`,
  ].join('\n');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);

  const user = await requireUser(req);
  if (!user) return json({ error: 'Non authentifié' }, 401);
  if (!Deno.env.get('ANTHROPIC_API_KEY')) return json({ error: 'Assistant non configuré' }, 503);

  const body = await req.json().catch(() => ({}));
  const history: Anthropic.MessageParam[] = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m: { role?: string; content?: unknown }) =>
      (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-MAX_HISTORY)
    .map((m: { role: 'user' | 'assistant'; content: string }) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
  // The API expects the conversation to start with the user and end with the new question
  while (history.length && history[0].role !== 'user') history.shift();
  if (!history.length || history[history.length - 1].role !== 'user') {
    return json({ error: 'Question manquante' }, 400);
  }

  const db = adminClient();
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { count } = await db.from('ai_sessions').select('id', { count: 'exact', head: true })
    .eq('user_id', user.id).gte('created_at', since);
  if ((count ?? 0) >= DAILY_LIMIT) {
    return json({ error: `Limite de ${DAILY_LIMIT} questions par jour atteinte. Réessayez demain.` }, 429);
  }

  const client = new Anthropic();
  let answer: string;
  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4_000,
      // Chat: short answers, low effort keeps latency and cost down
      output_config: { effort: 'low' },
      // On a safety decline, the API re-runs the request on a fallback model
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: [
        { type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: await marketSnapshot() },
      ],
      messages: history,
    });

    if (response.stop_reason === 'refusal') {
      answer = 'Je ne peux pas répondre à cette demande. Posez-moi une question sur vos collaborations, vos prix ou vos campagnes.';
    } else {
      answer = response.content
        .flatMap((block) => (block.type === 'text' ? [block.text] : []))
        .join('\n').trim() || 'Je n’ai pas de réponse à proposer. Reformulez votre question ?';
    }
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      return json({ error: 'Assistant très sollicité, réessayez dans un instant.' }, 429);
    }
    if (error instanceof Anthropic.APIError) {
      console.error(`ai-assistant API error ${error.status}`, error.message);
    } else {
      console.error('ai-assistant', error);
    }
    return json({ error: 'Assistant indisponible' }, 502);
  }

  await db.from('ai_sessions').insert({
    user_id: user.id,
    context_type: 'pricing',
    input: { query: history[history.length - 1].content },
    output: { response: answer, model: MODEL },
  });

  return json({ answer });
});
