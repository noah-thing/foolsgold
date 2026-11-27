// Stand-in for the switchboard's HTTP API, built from the replay fixtures, so the web app
// can be built and demoed before the real switchboard is up. Not for production.
//
//   node scripts/mock-switchboard.ts        (Node 22.18+ runs .ts directly)
//
// Attempts: k3x7qa (switched), m2ab5z (clean), stagex (a switched attempt that plays out
// live, one event every 1.2 s, restarting each time a stream opens).
// Claims: FG-K3X7QA4RTD is a twin code; MOCK_REAL_CODE (default FG-REALREAL22) is real.

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { Attempt, FgEvent } from '../src/lib/contract.ts';
import { fixtures } from '../src/replay/fixtures/index.ts';

const PORT = Number(process.env.PORT ?? 8787);
const REAL_CODE = process.env.MOCK_REAL_CODE ?? 'FG-REALREAL22';
const LIVE_ID = 'stagex';
const LIVE_GAP_MS = 1200;

const base = fixtures.k3x7qa;
const liveAttempt: Attempt = { ...base.attempt, id: LIVE_ID, nickname: 'stage_demo' };
let liveStart = Date.now();

function liveEvents(upTo = Infinity): FgEvent[] {
  return base.events.slice(0, upTo).map((e, i) => ({
    ...e,
    attemptId: LIVE_ID,
    ts: new Date(liveStart + i * LIVE_GAP_MS).toISOString(),
  }));
}

function attempts(): Attempt[] {
  return [liveAttempt, ...Object.values(fixtures).map((f) => f.attempt)];
}

function eventsFor(id: string): FgEvent[] | null {
  if (id === LIVE_ID) return liveEvents(Math.floor((Date.now() - liveStart) / LIVE_GAP_MS) + 1);
  return fixtures[id]?.events ?? null;
}

const claimsByIp = new Map<string, number[]>();

function json(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<any> {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
  const path = url.pathname.replace(/\/+$/, '');
  res.setHeader('Access-Control-Allow-Origin', '*');

  if (req.method === 'POST' && path === '/claims') {
    const ip = req.socket.remoteAddress ?? 'x';
    const now = Date.now();
    const recent = (claimsByIp.get(ip) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= 10) {
      const wait = Math.ceil((60_000 - (now - recent[0])) / 1000);
      return json(res, 429, { error: 'too many claims' }, { 'Retry-After': String(wait) });
    }
    recent.push(now);
    claimsByIp.set(ip, recent);
    const { code } = await readBody(req);
    const norm = String(code ?? '').trim().toUpperCase();
    if (norm === REAL_CODE) return json(res, 200, { result: 'real' });
    for (const [id, f] of Object.entries(fixtures)) {
      if (f.twinCode && f.twinCode === norm) return json(res, 200, { result: 'twin', attemptId: id });
    }
    return json(res, 200, { result: 'unknown' });
  }

  if (req.method === 'GET' && path === '/attempts') {
    const limit = Number(url.searchParams.get('limit') ?? 20);
    return json(res, 200, attempts().slice(0, limit));
  }

  if (req.method === 'GET' && path === '/stats') {
    return json(res, 200, { attacks: 3, fooled: 2, reachedReal: 0, sandboxes: 6, realClaimed: false });
  }

  const evMatch = path.match(/^\/attempts\/([a-z2-7]{6})\/events$/);
  if (req.method === 'GET' && evMatch) {
    const id = evMatch[1];
    if (!eventsFor(id)) return json(res, 404, { error: 'no such attempt' });

    if ((req.headers.accept ?? '').includes('text/event-stream')) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      const send = (e: FgEvent) => res.write(`data: ${JSON.stringify(e)}\n\n`);
      if (id !== LIVE_ID) {
        fixtures[id].events.forEach(send);
        return; // keep open, like a finished attempt on the real switchboard
      }
      liveStart = Date.now();
      const all = liveEvents();
      let i = 0;
      const tick = () => {
        if (i < all.length) send(all[i++]);
        if (i >= all.length) clearInterval(timer);
      };
      tick();
      const timer = setInterval(tick, LIVE_GAP_MS);
      req.on('close', () => clearInterval(timer));
      return;
    }

    res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
    return res.end(eventsFor(id)!.map((e) => JSON.stringify(e)).join('\n'));
  }

  const atMatch = path.match(/^\/attempts\/([a-z2-7]{6})$/);
  if (req.method === 'GET' && atMatch) {
    const a = attempts().find((x) => x.id === atMatch[1]);
    return a ? json(res, 200, a) : json(res, 404, { error: 'no such attempt' });
  }

  json(res, 404, { error: 'not found' });
});

server.listen(PORT, () => console.log(`mock switchboard on http://localhost:${PORT}`));
