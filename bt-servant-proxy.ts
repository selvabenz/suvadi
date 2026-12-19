// Dev-only proxy from Suvadi's Explain box to unfoldingWord's BT Servant.
//
// The browser POSTs Suvadi's AI request ({ message, verse, context }, see
// src/lib/ai.ts) to <base>api/explain on the Vite dev server. This plugin adds
// the secret BTSERVANT_API_KEY (from .env.local, never bundled: no VITE_
// prefix), forwards the question to BT Servant's chat API and answers
// { reply }. It runs only under `vite` (npm run dev): built sites never see
// the key or this route.
//
// BT Servant API (bt-servant-engine, POST /api/v1/chat):
//   Authorization: Bearer bts_...
//   { client_id, user_id, message }  ->  { responses: string[], ... }

import type { Plugin } from 'vite';

const BTS_CHAT_URL = 'https://api.btservant.ai/api/v1/chat';
const TIMEOUT_MS = 90_000;

interface SuvadiAsk {
  message?: string;
  verse?: { ref?: string; text?: string; translation?: string };
  context?: { selection?: string; notes?: string[]; words?: string[] };
}

/** One plain-language question for BT Servant, carrying the verse the reader is on. */
export function btsMessage(req: SuvadiAsk): string {
  const v = req.verse ?? {};
  const lines: string[] = [];
  if (v.ref) lines.push(`${v.ref}${v.translation ? ` (${v.translation})` : ''}: "${(v.text ?? '').trim()}"`);
  const sel = req.context?.selection?.trim();
  if (sel) lines.push(`The words I am asking about: "${sel}"`);
  const words = req.context?.words ?? [];
  if (words.length) lines.push(`Original words: ${words.slice(0, 12).join('; ')}`);
  lines.push('', (req.message ?? '').trim());
  return lines.join('\n').trim();
}

/** Suvadi shows replies as plain text: drop Markdown emphasis, headings and rules. */
export function plainReply(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/(^|[^\w*])\*(?!\s)(.+?)\*(?!\w)/g, '$1$2')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*([-*_])\1{2,}\s*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function btServantProxy(opts: { key: string; route: string; userId?: string }): Plugin {
  return {
    name: 'suvadi-bt-servant-proxy',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(opts.route, async (req, res) => {
        const send = (status: number, body: unknown) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return send(405, { error: 'POST only' });
        let ask: SuvadiAsk;
        try {
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          ask = JSON.parse(Buffer.concat(chunks).toString('utf8')) as SuvadiAsk;
        } catch {
          return send(400, { error: 'body is not JSON' });
        }
        const message = btsMessage(ask);
        if (!ask.message?.trim()) return send(400, { error: 'empty question' });
        try {
          const r = await fetch(BTS_CHAT_URL, {
            method: 'POST',
            headers: { Authorization: `Bearer ${opts.key}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ client_id: 'suvadi', user_id: opts.userId ?? 'suvadi-dev', message }),
            signal: AbortSignal.timeout(TIMEOUT_MS),
          });
          const data = (await r.json().catch(() => ({}))) as { responses?: unknown; error?: string };
          if (!r.ok) {
            server.config.logger.warn(`[bt-servant] HTTP ${r.status}: ${data.error ?? ''}`);
            return send(502, { error: `BT Servant HTTP ${r.status}` });
          }
          const parts = Array.isArray(data.responses) ? data.responses.filter((x): x is string => typeof x === 'string') : [];
          send(200, { reply: plainReply(parts.join('\n\n')) });
        } catch (e) {
          server.config.logger.warn(`[bt-servant] ${(e as Error).message}`);
          send(504, { error: 'BT Servant unreachable' });
        }
      });
    },
  };
}
