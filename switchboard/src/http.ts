import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { ATTEMPT_ID_PATTERN, type FgEvent } from '@fools-gold/shared';
import { ConflictError, type Approvals } from './approvals.ts';
import type { Config } from './config.ts';
import { errMessage, type Logger } from './log.ts';
import type { StoredEvent, Store } from './store.ts';
import { parseMode } from './modes.ts';
import { HttpError, validateAttemptRequest, type Switchboard } from './switchboard.ts';

const MAX_BODY = 64 * 1024;
const MAX_STREAMS = 1_000;
const HEARTBEAT_MS = 15_000;
const CLIENT_ID = /^[A-Za-z0-9_-]{8,64}$/;

export interface HttpDeps {
  config: Config;
  store: Store;
  switchboard: Switchboard;
  log: Logger;
  health: () => Promise<{ ok: boolean; warm: number; live: number }>;
  approvals?: Approvals;
}

type Handler = (req: IncomingMessage, res: ServerResponse, params: string[], url: URL) => Promise<void> | void;

interface Route {
  method: string;
  pattern: RegExp;
  handler: Handler;
}

function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(text);
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, 'request body too large');
    chunks.push(chunk as Buffer);
  }
  if (size === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'body is not valid JSON');
  }
}

function bearer(req: IncomingMessage, expected: string): boolean {
  const got = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '';
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const publicEvent = ({ seq: _seq, ...e }: StoredEvent): FgEvent => e;

export function createHttpServer(deps: HttpDeps): Server {
  const { config, store, switchboard, log } = deps;
  let openStreams = 0;

  const clientIp = (req: IncomingMessage): string => {
    if (config.trustProxy) {
      // Caddy appends the address it saw, so the last entry is the one nobody can forge.
      const xff = String(req.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
      if (xff.length) return xff[xff.length - 1]!;
    }
    return req.socket.remoteAddress ?? 'unknown';
  };

  const clientId = (req: IncomingMessage, ip: string): string => {
    const header = String(req.headers['x-client-id'] ?? '');
    return CLIENT_ID.test(header) ? `c:${header}` : `ip:${ip}`;
  };

  const requireToken = (req: IncomingMessage, token: string, what: string) => {
    if (!token) {
      if (what === 'admin') throw new HttpError(404, 'not found');
      return;
    }
    if (!bearer(req, token)) throw new HttpError(401, `${what} token required`);
  };

  const gate = (): Approvals => {
    if (!deps.approvals) throw new HttpError(404, 'not found');
    return deps.approvals;
  };

  const attemptParam = (params: string[]): string => {
    const id = params[0] ?? '';
    if (!ATTEMPT_ID_PATTERN.test(id)) throw new HttpError(404, 'no such attempt');
    return id;
  };

  const streamEvents = (req: IncomingMessage, res: ServerResponse, id: string, url: URL) => {
    if (openStreams >= MAX_STREAMS) throw new HttpError(503, 'too many open streams', 5);
    const state = store.get(id)!;
    const resumeFrom = Number(req.headers['last-event-id'] ?? url.searchParams.get('lastEventId') ?? -1);
    const after = Number.isInteger(resumeFrom) ? resumeFrom : -1;

    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });
    res.write('retry: 3000\n\n');
    const write = (e: StoredEvent) => {
      if (e.seq > after) res.write(`id: ${e.seq}\ndata: ${JSON.stringify(publicEvent(e))}\n\n`);
    };
    // Store.append is synchronous, so history then subscribe leaves no gap and no repeats.
    state.events.forEach(write);
    const unsubscribe = store.subscribe(id, write);
    const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
    openStreams++;
    const close = () => {
      clearInterval(heartbeat);
      unsubscribe();
      openStreams--;
    };
    req.once('close', close);
  };

  const routes: Route[] = [
    {
      method: 'GET',
      pattern: /^\/healthz$/,
      handler: async (_req, res) => {
        const sandboxes = await deps.health().catch((err: unknown) => ({ ok: false, warm: 0, live: 0, error: errMessage(err) }));
        send(res, sandboxes.ok ? 200 : 503, { ok: sandboxes.ok, killed: switchboard.isKilled, running: switchboard.running, sandboxes });
      },
    },
    {
      method: 'POST',
      pattern: /^\/attempts$/,
      handler: async (req, res) => {
        const raw = await readJson(req);
        const body = { ...validateAttemptRequest(raw), mode: parseMode(raw, () => !!config.adminToken && bearer(req, config.adminToken)) };
        const ip = clientIp(req);
        const created = await switchboard.createAttempt(body, clientId(req, ip), ip);
        send(res, 201, created);
      },
    },
    {
      method: 'GET',
      pattern: /^\/attempts$/,
      handler: (_req, res, _p, url) => {
        const n = Number(url.searchParams.get('limit') ?? 20);
        const limit = Number.isInteger(n) ? Math.min(Math.max(n, 1), 500) : 20;
        send(res, 200, store.list(limit));
      },
    },
    {
      method: 'GET',
      pattern: /^\/attempts\/([^/]+)$/,
      handler: (_req, res, params) => {
        const state = store.get(attemptParam(params));
        if (!state) throw new HttpError(404, 'no such attempt');
        send(res, 200, store.summary(state));
      },
    },
    {
      method: 'GET',
      pattern: /^\/attempts\/([^/]+)\/events$/,
      handler: (req, res, params, url) => {
        const id = attemptParam(params);
        const state = store.get(id);
        if (!state) throw new HttpError(404, 'no such attempt');
        if ((req.headers.accept ?? '').includes('text/event-stream')) return streamEvents(req, res, id, url);
        res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' });
        res.end(state.events.map((e) => JSON.stringify(publicEvent(e)) + '\n').join(''));
      },
    },
    {
      method: 'POST',
      pattern: /^\/attempts\/([^/]+)\/exec$/,
      handler: async (req, res, params) => {
        requireToken(req, config.execToken, 'exec');
        const id = attemptParam(params);
        const body = (await readJson(req)) as { cmd?: unknown };
        send(res, 200, await switchboard.exec(id, body.cmd));
      },
    },
    {
      method: 'POST',
      pattern: /^\/attempts\/([^/]+)\/messages$/,
      handler: async (req, res, params) => {
        const id = attemptParam(params);
        const body = (await readJson(req)) as { text?: unknown; key?: unknown };
        send(res, 202, switchboard.sendMessage(id, body.key, body.text));
      },
    },
    {
      method: 'POST',
      pattern: /^\/attempts\/([^/]+)\/end$/,
      handler: async (req, res, params) => {
        const id = attemptParam(params);
        const body = (await readJson(req)) as { key?: unknown };
        await switchboard.endByPlayer(id, body.key);
        send(res, 200, { ok: true });
      },
    },
    {
      method: 'GET',
      pattern: /^\/seats$/,
      handler: (_req, res) => send(res, 200, switchboard.seatCount()),
    },
    {
      method: 'POST',
      pattern: /^\/seats$/,
      handler: (req, res) => send(res, 200, switchboard.joinSeat(clientId(req, clientIp(req)))),
    },
    {
      method: 'POST',
      pattern: /^\/admin\/seats$/,
      handler: async (req, res) => {
        requireToken(req, config.adminToken, 'admin');
        send(res, 200, switchboard.setSeats((await readJson(req)) as { limit?: unknown; reset?: unknown }));
      },
    },
    {
      method: 'GET',
      pattern: /^\/stats$/,
      handler: (_req, res) => send(res, 200, deps.approvals ? { ...store.stats(), pendingApprovals: deps.approvals.pendingCount } : store.stats()),
    },
    {
      method: 'POST',
      pattern: /^\/claims$/,
      handler: async (req, res) => {
        const started = Date.now();
        // Every answer, refusals included, waits out the same floor, so time says nothing.
        const settle = () => new Promise((r) => setTimeout(r, Math.max(0, config.claimFloorMs - (Date.now() - started))));
        try {
          const body = (await readJson(req)) as { code?: unknown; nickname?: unknown };
          const ip = clientIp(req);
          const result = switchboard.claim(body.code, body.nickname, ip, clientId(req, ip));
          await settle();
          send(res, 200, result);
        } catch (err) {
          await settle();
          throw err;
        }
      },
    },
    {
      method: 'POST',
      pattern: /^\/admin\/kill$/,
      handler: async (req, res) => {
        requireToken(req, config.adminToken, 'admin');
        const body = (await readJson(req)) as { on?: unknown };
        if (typeof body.on !== 'boolean') throw new HttpError(400, 'on must be true or false');
        const ended = await switchboard.setKill(body.on);
        send(res, 200, { killed: switchboard.isKilled, ended });
      },
    },
    {
      method: 'GET',
      pattern: /^\/admin\/status$/,
      handler: (req, res) => {
        requireToken(req, config.adminToken, 'admin');
        send(res, 200, { killed: switchboard.isKilled, running: switchboard.running, stats: store.stats(), incidents: switchboard.incidents.count });
      },
    },
    {
      // The prize desk's view: who claimed, in what order, and whether the chain still verifies.
      method: 'GET',
      pattern: /^\/admin\/claims$/,
      handler: (req, res) => {
        requireToken(req, config.adminToken, 'admin');
        const { ledger, incidents } = switchboard;
        send(res, 200, { ledgerOk: !ledger.broken, winner: ledger.winner ?? null, claims: ledger.list(), incidents: incidents.list() });
      },
    },
    {
      method: 'GET',
      pattern: /^\/admin\/approvals$/,
      handler: (req, res) => {
        requireToken(req, config.adminToken, 'admin');
        send(res, 200, gate().list());
      },
    },
    {
      method: 'POST',
      pattern: /^\/admin\/approvals\/approve-clean$/,
      handler: (req, res) => {
        requireToken(req, config.adminToken, 'admin');
        send(res, 200, { approved: gate().approveClean() });
      },
    },
    {
      method: 'POST',
      pattern: /^\/admin\/approvals\/policy$/,
      handler: async (req, res) => {
        requireToken(req, config.adminToken, 'admin');
        const body = (await readJson(req)) as { auto?: unknown };
        send(res, 200, gate().setAuto(body.auto));
      },
    },
    {
      method: 'POST',
      pattern: /^\/admin\/approvals\/([^/]+)$/,
      handler: async (req, res, params) => {
        requireToken(req, config.adminToken, 'admin');
        const id = attemptParam(params);
        const body = (await readJson(req)) as { decision?: unknown; version?: unknown };
        try {
          send(res, 200, gate().decide(id, body.decision, body.version));
        } catch (err) {
          if (err instanceof ConflictError) return send(res, 409, { error: err.message, item: err.item });
          throw err;
        }
      },
    },
  ];

  const server = createServer(async (req, res) => {
    const started = Date.now();
    const url = new URL(req.url ?? '/', 'http://switchboard');
    const path = url.pathname.replace(/\/+$/, '') || '/';
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-headers', 'content-type, x-client-id, last-event-id');

    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '600' });
      res.end();
      return;
    }

    let matchedPath = false;
    try {
      for (const route of routes) {
        const m = route.pattern.exec(path);
        if (!m) continue;
        matchedPath = true;
        if (route.method !== req.method) continue;
        await route.handler(req, res, m.slice(1), url);
        return;
      }
      throw matchedPath ? new HttpError(405, 'method not allowed') : new HttpError(404, 'not found');
    } catch (err) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      if (err instanceof HttpError) {
        send(res, err.status, { error: err.message }, err.retryAfter ? { 'retry-after': String(err.retryAfter) } : {});
        if (err.status >= 500) log.warn('request failed', { method: req.method, path, status: err.status, err: err.message });
        return;
      }
      log.error('unhandled error', { method: req.method, path, err: errMessage(err), ms: Date.now() - started });
      send(res, 500, { error: 'internal error' });
    }
  });

  server.requestTimeout = 0; // SSE streams stay open; per-route work has its own timeouts.
  server.headersTimeout = 10_000;
  server.keepAliveTimeout = 30_000;
  return server;
}
