// AI explanations. A question is sent only when the reader asks one, to the AI
// service URL set in Settings or else the site's default: a small proxy in
// front of unfoldingWord's BT Servant that holds its own secret (worker/, or
// bt-servant-proxy.ts in development). A key typed in Settings is stored on
// this device only and sent as a Bearer token to that endpoint.
//
// Request:  POST <endpoint>  { message, reader, verse: { ref, text, translation }, context }
//           (reader: a random id for this device, so the service can keep each
//            reader's conversation apart; it identifies nothing else)
// Response: { reply: string }  (or { text: string })

export interface AiRequest {
  message: string;
  reader?: string;
  verse: { ref: string; text: string; translation: string };
  context: { selection?: string; notes?: string[]; words?: string[] };
}

export class AiError extends Error {
  constructor(public kind: 'noendpoint' | 'network' | 'http' | 'bad', msg: string) {
    super(msg);
  }
}

const READER_KEY = 'suvadi:ai-reader';

/** A random id for this device, made the first time the reader asks. */
export function readerId(): string {
  try {
    let id = localStorage.getItem(READER_KEY);
    if (!id || !/^[a-z0-9-]{8,64}$/i.test(id)) {
      id = crypto.randomUUID();
      localStorage.setItem(READER_KEY, id);
    }
    return id;
  } catch {
    return '';
  }
}

export async function ask(endpoint: string, key: string, req: AiRequest, timeoutMs = 30000): Promise<string> {
  const url = endpoint.trim();
  if (!url) throw new AiError('noendpoint', 'no AI endpoint set');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(key.trim() ? { Authorization: `Bearer ${key.trim()}` } : {}) },
      body: JSON.stringify({ ...req, reader: req.reader || readerId() || undefined }),
      signal: ctl.signal,
    });
  } catch {
    throw new AiError('network', 'AI endpoint unreachable');
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new AiError('http', `AI endpoint HTTP ${res.status}`);
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new AiError('bad', 'AI reply is not JSON');
  }
  const d = data as { reply?: unknown; text?: unknown };
  const reply = typeof d?.reply === 'string' ? d.reply : typeof d?.text === 'string' ? d.text : '';
  if (!reply.trim()) throw new AiError('bad', 'AI reply has no text');
  return reply;
}
