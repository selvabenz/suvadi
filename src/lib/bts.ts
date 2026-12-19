// Talking to unfoldingWord's BT Servant on the server side: shared by the dev
// proxy (bt-servant-proxy.ts) and the Cloudflare Worker (worker/src/index.ts).
// Never imported by the app itself: the site's key must stay off readers'
// devices. A reader may send a key of their own (Settings), used instead.
//
// BT Servant API (bt-servant-engine, POST /api/v1/chat):
//   Authorization: Bearer bts_...
//   { client_id, user_id, message }  ->  { responses: string[], ... }

export const BTS_CHAT_URL = 'https://api.btservant.ai/api/v1/chat';
export const BTS_TIMEOUT_MS = 90_000;

/** Suvadi's AI request, as src/lib/ai.ts sends it. */
export interface SuvadiAsk {
  message?: string;
  reader?: string;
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
  return lines.join('\n').trim().slice(0, 4000);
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

/**
 * BT Servant keeps a chat history per user: each reader's device sends its own
 * random id, so one reader's questions never shape another's answers.
 */
export function btsUserId(reader: unknown): string {
  return typeof reader === 'string' && /^[a-z0-9-]{8,64}$/i.test(reader) ? `suvadi-${reader}` : `suvadi-anon-${crypto.randomUUID()}`;
}

/**
 * A reader's own BT Servant key, from the Authorization header the app sends
 * when one is typed in Settings; '' when there is none or it does not look
 * like a key. It is used for that reader's questions in place of the site's.
 */
export function readerKey(authorization: string | null | undefined): string {
  const m = /^Bearer\s+([\w.~+/=-]{8,256})$/i.exec((authorization ?? '').trim());
  return m ? m[1] : '';
}

export class BtsError extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}

/** Ask BT Servant; resolves to Suvadi's plain-text reply. */
export async function askBts(key: string, ask: SuvadiAsk): Promise<string> {
  if (!ask.message?.trim()) throw new BtsError(400, 'empty question');
  let r: Response;
  try {
    r = await fetch(BTS_CHAT_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: 'suvadi', user_id: btsUserId(ask.reader), message: btsMessage(ask) }),
      signal: AbortSignal.timeout(BTS_TIMEOUT_MS),
    });
  } catch {
    throw new BtsError(504, 'BT Servant unreachable');
  }
  const data = (await r.json().catch(() => ({}))) as { responses?: unknown; error?: string };
  if (r.status === 401 || r.status === 403) throw new BtsError(401, `BT Servant did not accept the key (HTTP ${r.status})`);
  if (!r.ok) throw new BtsError(502,`BT Servant HTTP ${r.status}${data.error ? `: ${data.error}` : ''}`);
  const parts = Array.isArray(data.responses) ? data.responses.filter((x): x is string => typeof x === 'string') : [];
  const reply = plainReply(parts.join('\n\n'));
  if (!reply) throw new BtsError(502, 'BT Servant sent no text');
  return reply;
}
