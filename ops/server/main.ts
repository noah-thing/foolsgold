import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readdir, readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import type { BenchResults, JudgeResults } from '../src/lib/wire.ts';
import { COOKIE, LoginLimiter, cookieHeader, issueSession, passwordMatches, readCookie, sessionExpiry, validSession } from './auth.ts';
import { loadConfig } from './config.ts';
import { FanIn } from './fanin.ts';
import { VultrFleet } from './vultr.ts';

const cfg = loadConfig();
const fanin = new FanIn(cfg);
const fleet = new VultrFleet(cfg.vultrApiKey, cfg.vultrTag);
const limiter = new LoginLimiter();
const MAX_BODY = 16 * 1024;
const MAX_STREAMS = 50;
let openStreams = 0;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.json': 'application/json',
};

class HttpError extends Error {
  readonly status: number;
  readonly headers: Record<string, string>;

  constructor(status: number, message: string, headers: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, 'body too large');
    chunks.push(c as Buffer);
  }
  if (!size) return {};
  try {
    const v: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  } catch {
    throw new HttpError(400, 'body is not JSON');
  }
}

function clientIp(req: IncomingMessage): string {
  if (cfg.trustProxy) {
    const xff = String(req.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    if (xff.length) return xff[xff.length - 1]!;
  }
  return req.socket.remoteAddress ?? 'unknown';
}

const signedIn = (req: IncomingMessage) => validSession(cfg.sessionSecret, readCookie(req, COOKIE));

function guardWrite(req: IncomingMessage): void {
  // A cross-site form can't set a custom header, so this stops CSRF on top of SameSite.
  if (req.headers['x-ops'] !== '1') throw new HttpError(403, 'missing X-Ops header');
}

function stream(req: IncomingMessage, res: ServerResponse, expiresAt: number): void {
  if (openStreams >= MAX_STREAMS) throw new HttpError(503, 'too many consoles open', { 'retry-after': '5' });
  openStreams++;
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    'x-accel-buffering': 'no',
  });
  res.socket?.setNoDelay(true);
  const write = (type: string, data: unknown) => res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
  write('snapshot', fanin.snapshot());
  const unsubscribe = fanin.subscribe((m) => {
    // A console that can't keep up gets a fresh snapshot on reconnect instead of a backlog.
    if (res.writableLength > 4 * 1024 * 1024) res.destroy();
    else write(m.type, m.data);
  });
  const beat = setInterval(() => res.write(`: ${Date.now()}\n\n`), 10_000);
  // The stream ends with the session; the console then asks for the password again.
  const expire = setTimeout(() => res.end(), Math.max(0, Math.min(expiresAt - Date.now(), 2 ** 31 - 1)));
  req.once('close', () => {
    clearInterval(beat);
    clearTimeout(expire);
    unsubscribe();
    openStreams--;
  });
}

async function readJsonFile<T>(path: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

// latest.json and judge-latest.json are gitignored, so the deployed copy has neither. Run ids
// start with a UTC timestamp, so the last name in sort order is the newest committed run.
async function newestLive<T>(suffix: '-live.json' | '-judge.json'): Promise<T | null> {
  const names = await readdir(cfg.liveResultsDir).catch(() => [] as string[]);
  const newest = names.filter((n) => n.endsWith(suffix)).sort().at(-1);
  return newest ? readJsonFile<T>(join(cfg.liveResultsDir, newest)) : null;
}

const APPROVAL_ID = /^[a-z2-7]{6}$/;

async function api(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
  const method = req.method ?? 'GET';

  if (path === '/session' && method === 'GET') return send(res, 200, { signedIn: signedIn(req) });

  if (path === '/login' && method === 'POST') {
    const ip = clientIp(req);
    const wait = limiter.retryAfterSec(ip);
    if (wait) throw new HttpError(429, `too many tries, wait ${wait} s`, { 'retry-after': String(wait) });
    // Counted before the body is read, so a burst of parallel guesses can't all slip through.
    limiter.fail(ip);
    const body = await readJson(req);
    if (!passwordMatches(cfg.password, body.password)) throw new HttpError(401, 'wrong password');
    limiter.clear(ip);
    const s = issueSession(cfg.sessionSecret);
    return send(res, 200, { signedIn: true }, { 'set-cookie': cookieHeader(s.value, s.maxAgeSec, cfg.cookieSecure) });
  }

  if (path === '/logout' && method === 'POST') {
    return send(res, 200, { signedIn: false }, { 'set-cookie': cookieHeader('', 0, cfg.cookieSecure) });
  }

  if (!signedIn(req)) throw new HttpError(401, 'sign in first');

  if (path === '/stream' && method === 'GET') return stream(req, res, sessionExpiry(readCookie(req, COOKIE)));
  if (path === '/fleet' && method === 'GET') return send(res, 200, await fleet.get());
  if (path === '/bench' && method === 'GET') {
    // null, not 404: no bench run yet is a normal state, not an error.
    return send(res, 200, (await readJsonFile<BenchResults>(cfg.benchResults)) ?? (await newestLive<BenchResults>('-live.json')));
  }
  if (path === '/judge-bench' && method === 'GET') {
    return send(res, 200, (await readJsonFile<JudgeResults>(cfg.judgeResults)) ?? (await newestLive<JudgeResults>('-judge.json')));
  }

  if (path === '/kill' && method === 'POST') {
    guardWrite(req);
    const { on } = await readJson(req);
    if (typeof on !== 'boolean') throw new HttpError(400, 'on must be true or false');
    const r = await fanin.admin('/admin/kill', { method: 'POST', body: { on } });
    return send(res, r.status, r.body);
  }

  if (path === '/approvals/approve-clean' && method === 'POST') {
    guardWrite(req);
    const r = await fanin.admin('/admin/approvals/approve-clean', { method: 'POST', body: {} });
    return send(res, r.status, r.body);
  }

  if (path === '/approvals/policy' && method === 'POST') {
    guardWrite(req);
    const { auto } = await readJson(req);
    if (typeof auto !== 'boolean') throw new HttpError(400, 'auto must be true or false');
    const r = await fanin.admin('/admin/approvals/policy', { method: 'POST', body: { auto } });
    return send(res, r.status, r.body);
  }

  const m = /^\/approvals\/([^/]+)$/.exec(path);
  if (m && method === 'POST') {
    guardWrite(req);
    const id = m[1]!;
    if (!APPROVAL_ID.test(id)) throw new HttpError(404, 'no such attempt');
    const { decision, version } = await readJson(req);
    if (!['approve', 'reject', 'hold', 'release'].includes(String(decision))) throw new HttpError(400, 'unknown decision');
    if (typeof version !== 'number') throw new HttpError(400, 'version must be a number');
    const r = await fanin.admin(`/admin/approvals/${id}`, { method: 'POST', body: { decision, version } });
    return send(res, r.status, r.body);
  }

  throw new HttpError(404, 'not found');
}

async function serveStatic(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'method not allowed');
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    throw new HttpError(400, 'bad path');
  }
  const rel = normalize(decoded).replace(/^(\.\.[/\\])+/, '');
  let file = join(cfg.dist, rel);
  if (!file.startsWith(cfg.dist)) throw new HttpError(404, 'not found');
  const isAsset = rel.startsWith('/assets/');
  try {
    if (!(await stat(file)).isFile()) throw new Error('dir');
  } catch {
    if (isAsset) throw new HttpError(404, 'not found');
    file = join(cfg.dist, 'index.html');
  }
  let body: Buffer;
  try {
    body = await readFile(file);
  } catch {
    throw new HttpError(503, 'the console is not built yet: pnpm -C ops build');
  }
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'cache-control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'x-frame-options': 'DENY',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

const server = createServer(async (req, res) => {
  let path = '';
  try {
    path = new URL(req.url ?? '/', 'http://ops').pathname;
    if (path === '/ops' || path === '/') {
      res.writeHead(308, { location: '/ops/' });
      res.end();
      return;
    }
    if (path.startsWith('/ops/api/')) return await api(req, res, path.slice('/ops/api'.length).replace(/\/+$/, ''));
    if (path.startsWith('/ops/')) return await serveStatic(req, res, path.slice('/ops'.length));
    throw new HttpError(404, 'not found');
  } catch (err) {
    if (err instanceof TypeError && !path) return send(res, 400, { error: 'bad request' });
    if (res.headersSent) {
      res.destroy();
      return;
    }
    if (err instanceof HttpError) return send(res, err.status, { error: err.message }, err.headers);
    const timedOut = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    console.error('request failed', req.method, path, err instanceof Error ? err.message : err);
    send(res, 502, { error: timedOut ? 'the switchboard timed out' : 'the switchboard could not be reached' });
  }
});

// Only covers receiving the request, so open streams are unaffected; slow-body logins are cut off.
server.requestTimeout = 15_000;
server.headersTimeout = 10_000;
server.keepAliveTimeout = 10_000;
server.maxConnections = 500;
process.on('unhandledRejection', (err) => console.error('unhandled rejection', err instanceof Error ? err.message : err));
fanin.start();
server.listen(cfg.port, cfg.host, () => {
  console.log(`ops server listening on port ${cfg.port}, console at /ops/`);
});

const shutdown = () => {
  fanin.close();
  server.close();
  setTimeout(() => process.exit(0), 500).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
