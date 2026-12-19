// Dev-only proxy from Suvadi's Explain box to unfoldingWord's BT Servant.
//
// The browser POSTs Suvadi's AI request ({ message, verse, context }, see
// src/lib/ai.ts) to <base>api/explain on the Vite dev server. This plugin adds
// the secret BTSERVANT_API_KEY (from .env.local, never bundled: no VITE_
// prefix) and answers { reply }. It runs only under `vite` (npm run dev); the
// deployed site uses the Cloudflare Worker in worker/ instead.

import type { Plugin } from 'vite';
import { askBts, BtsError, readerKey, type SuvadiAsk } from './src/lib/bts.ts';

export function btServantProxy(opts: { key: string; route: string }): Plugin {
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
        // a key the reader typed in Settings is used in place of .env.local's
        const own = readerKey(req.headers.authorization);
        let ask: SuvadiAsk;
        try {
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          ask = JSON.parse(Buffer.concat(chunks).toString('utf8')) as SuvadiAsk;
        } catch {
          return send(400, { error: 'body is not JSON' });
        }
        try {
          send(200, { reply: await askBts(own || opts.key, ask) });
        } catch (e) {
          let status = e instanceof BtsError ? e.status : 500;
          if (status === 401 && !own) status = 502;
          server.config.logger.warn(`[bt-servant] ${(e as Error).message}`);
          send(status, { error: (e as Error).message });
        }
      });
    },
  };
}
