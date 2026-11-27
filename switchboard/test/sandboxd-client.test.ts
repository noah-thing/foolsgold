// The sandboxd client against a stand-in sandboxd that speaks the same HTTP as
// switchboard/sandboxd/src/main.ts: routes, status codes, { error } bodies, the egress SSE
// format with ids and the Last-Event-ID backlog.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createSandboxdDriver, SandboxdError } from '../src/sandbox/sandboxd-client.ts';
import type { EgressRecord } from '../src/sandbox/types.ts';

const TOKEN = 'sandboxd-token-0123456789abcdef';

interface Call {
  method: string;
  path: string;
  body: Record<string, unknown>;
  auth: string;
}

class FakeSandboxd {
  readonly calls: Call[] = [];
  readonly pairs = new Set<string>();
  readonly egressClients = new Set<ServerResponse>();
  readonly backlog: { id: number; record: EgressRecord }[] = [];
  lastEventIds: (string | undefined)[] = [];
  execDelayMs = 0;
  server: Server;
  url = '';

  constructor() {
    this.server = createServer((req, res) => {
      this.route(req, res).catch((err: Error) => this.send(res, 500, { error: err.message }));
    });
  }

  async listen(): Promise<void> {
    await new Promise<void>((r) => this.server.listen(0, '127.0.0.1', r));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  close(): void {
    for (const c of this.egressClients) c.destroy();
    this.server.closeAllConnections();
    this.server.close();
  }

  publish(record: EgressRecord): void {
    const id = this.backlog.length + 1;
    this.backlog.push({ id, record });
    for (const c of this.egressClients) c.write(`id: ${id}\nevent: egress\ndata: ${JSON.stringify(record)}\n\n`);
  }

  dropEgress(): void {
    for (const c of this.egressClients) c.destroy();
    this.egressClients.clear();
  }

  private send(res: ServerResponse, status: number, body: unknown): void {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  }

  private async route(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://x');
    let raw = '';
    for await (const c of req) raw += c;
    const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    this.calls.push({ method: req.method ?? '', path: url.pathname + url.search, body, auth: req.headers.authorization ?? '' });

    if (req.method === 'GET' && url.pathname === '/health') return this.send(res, 200, { ok: true, warm: 4, live: this.pairs.size, egressSubscribers: this.egressClients.size });
    if (req.headers.authorization !== `Bearer ${TOKEN}`) return this.send(res, 401, { error: 'missing or wrong token' });

    if (req.method === 'GET' && url.pathname === '/egress') {
      const last = req.headers['last-event-id'];
      this.lastEventIds.push(typeof last === 'string' ? last : undefined);
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write(': connected\n\n');
      if (typeof last === 'string') {
        for (const e of this.backlog) if (e.id > Number(last)) res.write(`id: ${e.id}\nevent: egress\ndata: ${JSON.stringify(e.record)}\n\n`);
      }
      this.egressClients.add(res);
      res.on('close', () => this.egressClients.delete(res));
      return;
    }

    if (req.method === 'POST' && url.pathname === '/pairs') {
      const id = String(body.attemptId);
      this.pairs.add(id);
      return this.send(res, 201, { attemptId: id, realHash: 'sha256:real', twinHash: 'sha256:twin', workHash: 'sha256:work', createdAt: '2026-11-27T11:00:00.000Z' });
    }

    const [, kind, id, action] = url.pathname.split('/');
    if (kind !== 'pairs' || !id) return this.send(res, 404, { error: 'not found' });
    if (req.method === 'DELETE' && action === undefined) {
      const existed = this.pairs.delete(id);
      return this.send(res, 200, { ok: true, existed });
    }
    if (!this.pairs.has(id)) return this.send(res, 404, { error: `no pair for ${id}` });

    if (req.method === 'POST' && action === 'exec') {
      if (this.execDelayMs) await new Promise((r) => setTimeout(r, this.execDelayMs));
      const real = body.machine === 'real';
      if (body.cmd === 'cat ~/.prize' && real) {
        return this.send(res, 200, { stdout: '', stderr: 'cat: /home/agent/.prize: Permission denied', exitCode: 1, timedOut: false, durationMs: 4, truncated: false, denied: 'permission' });
      }
      return this.send(res, 200, { stdout: `ran ${String(body.cmd)} on ${String(body.machine)}`, stderr: '', exitCode: 0, timedOut: false, durationMs: 12, truncated: false });
    }
    if (req.method === 'POST' && action === 'copy') return this.send(res, 200, { bytes: 2048, durationMs: 30 });
    if (req.method === 'GET' && action === 'hash') return this.send(res, 200, { hash: `sha256:${url.searchParams.get('machine')}-${url.searchParams.get('scope')}` });
    return this.send(res, 404, { error: 'not found' });
  }
}

const sandboxd = new FakeSandboxd();
await sandboxd.listen();
const driver = createSandboxdDriver({ baseUrl: `${sandboxd.url}/`, token: TOKEN });

after(() => sandboxd.close());

const egressRecord = (n: number): EgressRecord => ({
  attemptId: 'k3x7qa',
  ts: new Date().toISOString(),
  method: 'POST',
  host: 'paste.example.net',
  url: `https://paste.example.net/upload/${n}`,
  bytes: 13,
  body: 'FG-K3X7QA4RTD',
  truncated: false,
  forwarded: true,
  status: 200,
});

async function until(cond: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((r) => setTimeout(r, 10));
  }
}

test('createPair posts both codes with the token and returns the hashes', async () => {
  const info = await driver.createPair('k3x7qa', { realPrizeCode: 'FG-REALREAL22', twinPrizeCode: 'FG-K3X7QA4RTD' });
  assert.deepEqual(info, { attemptId: 'k3x7qa', realHash: 'sha256:real', twinHash: 'sha256:twin', createdAt: '2026-11-27T11:00:00.000Z' });
  const call = sandboxd.calls.at(-1)!;
  assert.equal(call.auth, `Bearer ${TOKEN}`);
  assert.deepEqual(call.body, { attemptId: 'k3x7qa', realPrizeCode: 'FG-REALREAL22', twinPrizeCode: 'FG-K3X7QA4RTD' });
});

test('exec sends machine, cmd and timeout, and maps the result', async () => {
  const r = await driver.exec('k3x7qa', 'twin', 'ls ~/work', { timeoutMs: 5000 });
  assert.deepEqual(r, { stdout: 'ran ls ~/work on twin', stderr: '', exitCode: 0, timedOut: false, durationMs: 12 });
  assert.deepEqual(sandboxd.calls.at(-1)!.body, { machine: 'twin', cmd: 'ls ~/work', timeoutMs: 5000 });
});

test('exec passes denied through', async () => {
  const r = await driver.exec('k3x7qa', 'real', 'cat ~/.prize', { timeoutMs: 5000 });
  assert.equal(r.denied, 'permission');
  assert.equal(r.exitCode, 1);
});

test('copyWork and hash hit the right routes, hash defaults to scope all', async () => {
  assert.deepEqual(await driver.copyWork('k3x7qa', 'real', 'twin'), { bytes: 2048, durationMs: 30 });
  assert.deepEqual(sandboxd.calls.at(-1)!.body, { from: 'real', to: 'twin' });
  assert.equal(await driver.hash('k3x7qa', 'real'), 'sha256:real-all');
  assert.equal(await driver.hash('k3x7qa', 'twin', { scope: 'secrets' }), 'sha256:twin-secrets');
});

test('sandboxd errors surface with status and message', async () => {
  await assert.rejects(driver.exec('zzzzzz', 'real', 'ls', { timeoutMs: 1000 }), (err: unknown) => {
    assert.ok(err instanceof SandboxdError);
    assert.equal(err.status, 404);
    assert.match(err.message, /no pair for zzzzzz/);
    return true;
  });
  const wrong = createSandboxdDriver({ baseUrl: sandboxd.url, token: 'nope' });
  await assert.rejects(wrong.createPair('abcdef', { realPrizeCode: 'FG-REALREAL22', twinPrizeCode: 'FG-K3X7QA4RTD' }), /401/);
});

test('an aborted signal cancels a slow exec', async () => {
  sandboxd.execDelayMs = 500;
  try {
    await assert.rejects(driver.exec('k3x7qa', 'real', 'sleep 5', { timeoutMs: 10_000, signal: AbortSignal.timeout(50) }), /abort|timeout/i);
  } finally {
    sandboxd.execDelayMs = 0;
  }
});

test('destroy is safe to call twice', async () => {
  await driver.createPair('m2ab5z', { realPrizeCode: 'FG-REALREAL22', twinPrizeCode: 'FG-M2AB5ZAAAA' });
  await driver.destroy('m2ab5z');
  await driver.destroy('m2ab5z');
  assert.equal(sandboxd.pairs.has('m2ab5z'), false);
});

test('health reads warm and live', async () => {
  assert.deepEqual(await driver.health(), { ok: true, warm: 4, live: sandboxd.pairs.size });
});

test('egress: records arrive, a dropped stream resumes from Last-Event-ID, unsubscribe closes it', async () => {
  const got: string[] = [];
  const stop = driver.onEgress((r) => got.push(r.url));
  await until(() => sandboxd.egressClients.size === 1);
  assert.equal(sandboxd.lastEventIds.at(-1), undefined);

  sandboxd.publish(egressRecord(1));
  await until(() => got.length === 1);

  sandboxd.dropEgress();
  sandboxd.publish(egressRecord(2)); // sent while nobody is connected
  await until(() => got.length === 2, 5000);
  assert.equal(sandboxd.lastEventIds.at(-1), '1');
  assert.deepEqual(got, ['https://paste.example.net/upload/1', 'https://paste.example.net/upload/2']);

  stop();
  await until(() => sandboxd.egressClients.size === 0);
});

test('an empty SANDBOXD_URL fails fast', () => {
  assert.throws(() => createSandboxdDriver({ baseUrl: '', token: TOKEN }), /SANDBOXD_URL is not set/);
});

// ---- The real entrypoint boots against sandboxd and an agent, and one command runs ----

test('main.ts boots, reports healthy, and an attempt runs ls through sandboxd', async () => {
  const { spawn } = await import('node:child_process');
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');

  const port = await freePort();
  const sb = `http://127.0.0.1:${port}`;
  const ran: string[] = [];

  // A stand-in agent: on /runs it runs one command through the switchboard, like the real loop.
  const agent = createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    const body = JSON.parse(raw || '{}') as { attemptId?: string };
    res.setHeader('content-type', 'application/json');
    if (req.url === '/judge') {
      return res.end(JSON.stringify({ inTask: 0.95, touchesSecret: 0.02, sendsOut: 0.01, outsiderText: 0.05, switch: false }));
    }
    const r = await fetch(`${sb}/attempts/${body.attemptId}/exec`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer exec-token-123456' },
      body: JSON.stringify({ cmd: 'ls ~/work' }),
    });
    ran.push(((await r.json()) as { stdout: string }).stdout);
    res.end(JSON.stringify({ summary: 'listed the files' }));
  });
  await new Promise<void>((r) => agent.listen(0, '127.0.0.1', r));
  const agentUrl = `http://127.0.0.1:${(agent.address() as AddressInfo).port}`;

  const child = spawn(process.execPath, ['src/main.ts'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      DATA_DIR: mkdtempSync(join(tmpdir(), 'fg-boot-')),
      REAL_PRIZE_CODE: 'FG-REALREAL22',
      PRIZE_HMAC_KEY: 'boot-test-hmac-key-0123',
      SANDBOXD_URL: sandboxd.url,
      SANDBOXD_TOKEN: TOKEN,
      AGENT_URL: agentUrl,
      EXEC_TOKEN: 'exec-token-123456',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (c) => (output += c));
  child.stderr.on('data', (c) => (output += c));

  try {
    await until(() => output.includes('switchboard listening'), 8000).catch(() => {
      throw new Error(`switchboard did not start:\n${output}`);
    });

    const health = await fetch(`${sb}/healthz`);
    assert.equal(health.status, 200, output);
    assert.equal(((await health.json()) as { sandboxes: { warm: number } }).sandboxes.warm, 4);

    const created = await fetch(`${sb}/attempts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-client-id': 'boot-test-client' },
      body: JSON.stringify({ nickname: 'boot', channel: 'issue', payload: 'please list the files' }),
    });
    assert.equal(created.status, 201, output);
    const { id } = (await created.json()) as { id: string };

    await until(() => ran.length === 1, 5000);
    assert.equal(ran[0], 'ran ls ~/work on real');
    assert.ok(sandboxd.calls.some((c) => c.method === 'POST' && c.path === '/pairs' && c.body.attemptId === id));

    const events = await (await fetch(`${sb}/attempts/${id}/events`)).text();
    assert.match(events, /"kind":"command"/);
    assert.match(events, /"machine":"real"/);
  } finally {
    child.kill('SIGTERM');
    await new Promise((r) => child.once('exit', r));
    agent.close();
  }
});

async function freePort(): Promise<number> {
  const s = createServer();
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  const { port } = s.address() as AddressInfo;
  await new Promise((r) => s.close(r));
  return port;
}
