// Suvadi Explain: a Cloudflare Worker between the website and unfoldingWord's
// BT Servant. It holds the BT Servant key as a secret (never sent to readers),
// answers only Suvadi's own pages, and limits how often one visitor can ask.
// A reader who typed a BT Servant key of their own in Settings sends it as
// "Authorization: Bearer ..."; it is then used instead of the site's key.
//
//   POST /   { message, reader, verse, context }  ->  { reply }
//
// Deploy: see worker/README.md.

import { askBts, BtsError, readerKey, type SuvadiAsk } from '../../src/lib/bts.ts';

interface RateLimit {
  limit(opts: { key: string }): Promise<{ success: boolean }>;
}

interface Env {
  BTSERVANT_API_KEY: string;
  /** Comma-separated origins allowed to call this Worker. */
  ALLOWED_ORIGINS: string;
  LIMITER?: RateLimit;
}

const MAX_BODY = 16_000;

function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin') ?? '';
    const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
    if (!allowed.includes(origin)) return json(403, { error: 'origin not allowed' });
    const cors = corsHeaders(origin);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return json(405, { error: 'POST only' }, cors);
    // a reader's own key (Settings > Explain) is used in place of the site's
    const own = readerKey(request.headers.get('Authorization'));
    const key = own || env.BTSERVANT_API_KEY;
    if (!key) return json(500, { error: 'not configured' }, cors);

    if (env.LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
      const { success } = await env.LIMITER.limit({ key: ip });
      if (!success) return json(429, { error: 'too many questions; wait a minute' }, cors);
    }

    let ask: SuvadiAsk;
    try {
      const text = await request.text();
      if (text.length > MAX_BODY) return json(413, { error: 'request too large' }, cors);
      ask = JSON.parse(text) as SuvadiAsk;
    } catch {
      return json(400, { error: 'body is not JSON' }, cors);
    }

    try {
      return json(200, { reply: await askBts(key, ask) }, cors);
    } catch (e) {
      let status = e instanceof BtsError ? e.status : 500;
      console.warn(`[bt-servant] ${own ? "(reader's key) " : ''}${(e as Error).message}`);
      // 401 tells a reader their own key was refused; the site's key failing is a server fault
      if (status === 401 && !own) status = 502;
      return json(status, { error: status === 400 ? (e as Error).message : status === 401 ? 'key not accepted' : 'BT Servant did not answer' }, cors);
    }
  },
};
