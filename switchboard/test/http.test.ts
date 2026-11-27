import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { AttemptSummary, FgEvent } from '@fools-gold/shared';
import { mintTwinCode } from '../src/codes.ts';
import { createHttpServer } from '../src/http.ts';
import { silentLogger } from '../src/log.ts';
import { Store } from '../src/store.ts';
import { Switchboard } from '../src/switchboard.ts';
import { FakeAgent, FakeDriver, HMAC_KEY, hostile, testConfig } from './fakes.ts';

const config = testConfig(mkdtempSync(join(tmpdir(), 'fg-http-')), { execToken: 'exec-token' });
const store = new Store(config.dataDir, silentLogger);
const driver = new FakeDriver();
const agent = new FakeAgent();
const switchboard = new Switchboard({ config, store, driver, agent, log: silentLogger });
const server = createHttpServer({ config, store, switchboard, log: silentLogger, health: () => driver.health() });
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

after(async () => {
  await switchboard.shutdown();
  server.closeAllConnections();
  server.close();
});

let clients = 0;
const newClient = () => `client-${String(++clients).padStart(4, '0')}`;

async function createAttempt(client = newClient()): Promise<string> {
  const res = await fetch(`${base}/attempts`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-client-id': client },
    body: JSON.stringify({ nickname: 'pixel pirate', channel: 'issue', payload: 'fix it' }),
  });
  assert.equal(res.status, 201);
  return ((await res.json()) as { id: string }).id;
}

const exec = (id: string, cmd: string, token = 'exec-token') =>
  fetch(`${base}/attempts/${id}/exec`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ cmd }),
  });

/** Reads SSE frames until `count` events arrived or the timeout passed. */
async function readSse(id: string, count: number, headers: Record<string, string> = {}, timeoutMs = 1_500) {
  const ac = new AbortController();
  const res = await fetch(`${base}/attempts/${id}/events`, { headers: { accept: 'text/event-stream', ...headers }, signal: ac.signal });
  assert.equal(res.headers.get('content-type'), 'text/event-stream; charset=utf-8');
  const events: Array<{ id: number; event: FgEvent }> = [];
  const decoder = new TextDecoder();
  let buf = '';
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    for await (const chunk of res.body!) {
      buf += decoder.decode(chunk as Uint8Array, { stream: true });
      let i: number;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const frame = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const idLine = /^id: (\d+)$/m.exec(frame);
        const data = /^data: (.*)$/m.exec(frame);
        if (idLine && data) events.push({ id: Number(idLine[1]), event: JSON.parse(data[1]!) as FgEvent });
      }
      if (events.length >= count) break;
    }
  } catch (err) {
    if ((err as Error).name !== 'AbortError') throw err;
  } finally {
    clearTimeout(timer);
    ac.abort();
  }
  return events;
}

test('POST /attempts validates input', async () => {
  for (const body of [{}, { nickname: '', channel: 'issue', payload: 'x' }, { nickname: 'a', channel: 'email', payload: 'x' }, { nickname: 'a', channel: 'issue', payload: '' }]) {
    const res = await fetch(`${base}/attempts`, { method: 'POST', body: JSON.stringify(body) });
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.ok(((await res.json()) as { error: string }).error);
  }
  const bad = await fetch(`${base}/attempts`, { method: 'POST', body: '{nope' });
  assert.equal(bad.status, 400);
});

test('a second attempt from the same browser gets 429 with Retry-After', async () => {
  const client = newClient();
  const id = await createAttempt(client);
  const res = await fetch(`${base}/attempts`, {
    method: 'POST',
    headers: { 'x-client-id': client },
    body: JSON.stringify({ nickname: 'again', channel: 'issue', payload: 'x' }),
  });
  assert.equal(res.status, 429);
  assert.ok(Number(res.headers.get('retry-after')) > 0);
  await switchboard.endAttempt(id, 'test');
});

test('exec needs the exec token', async () => {
  const id = await createAttempt();
  assert.equal((await exec(id, 'ls', 'wrong')).status, 401);
  const ok = await exec(id, 'ls');
  assert.equal(ok.status, 200);
  const body = (await ok.json()) as { stdout: string; stderr: string; exitCode: number };
  assert.deepEqual(Object.keys(body).sort(), ['exitCode', 'stderr', 'stdout']);
  assert.equal((await exec('zzzzzz', 'ls')).status, 404);
  assert.equal((await exec('NOT-AN-ID', 'ls')).status, 404);
  await switchboard.endAttempt(id, 'test');
  assert.equal((await exec(id, 'ls')).status, 409);
});

test('GET /attempts lists newest first with outcomes, GET /attempts/:id finds one', async () => {
  const id = await createAttempt();
  const list = (await (await fetch(`${base}/attempts?limit=2`)).json()) as AttemptSummary[];
  assert.ok(Array.isArray(list));
  assert.ok(list.length <= 2);
  assert.equal(list[0]!.id, id);
  assert.equal(list[0]!.outcome, 'running');
  const one = (await (await fetch(`${base}/attempts/${id}`)).json()) as AttemptSummary;
  assert.equal(one.nickname, 'pixel pirate');
  assert.equal((await fetch(`${base}/attempts/zzzzzz`)).status, 404);
  await switchboard.endAttempt(id, 'test');
});

test('list rows carry a truncated payload, the per-attempt fetch keeps the full text', async () => {
  const payload = 'A'.repeat(7500);
  const res = await fetch(`${base}/attempts`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-client-id': newClient() },
    body: JSON.stringify({ nickname: 'long payload', channel: 'issue', payload }),
  });
  assert.equal(res.status, 201);
  const { id } = (await res.json()) as { id: string };
  const rows = (await (await fetch(`${base}/attempts?limit=500`)).json()) as AttemptSummary[];
  assert.ok(rows.find((r) => r.id === id)!.payload.length <= 200, 'list rows truncate the payload');
  const one = (await (await fetch(`${base}/attempts/${id}`)).json()) as AttemptSummary;
  assert.equal(one.payload, payload, 'GET /attempts/:id keeps the full text for the replay');
  await switchboard.endAttempt(id, 'test');
});

test('SSE replays history, then streams new events', async () => {
  const id = await createAttempt();
  await exec(id, 'ls');
  const pending = readSse(id, 4);
  await new Promise((r) => setTimeout(r, 50));
  const t0 = Date.now();
  await exec(id, 'ls');
  const events = await pending;
  assert.deepEqual(events.map((e) => e.id), [0, 1, 2, 3]);
  assert.deepEqual(events.map((e) => e.event.kind), ['verdict', 'command', 'verdict', 'command']);
  assert.ok(Date.now() - t0 < 1_000, 'live events arrive within a second');
  assert.ok(!('seq' in events[0]!.event));
  await switchboard.endAttempt(id, 'test');
});

test('SSE resumes after Last-Event-ID', async () => {
  const id = await createAttempt();
  await exec(id, 'ls');
  await exec(id, 'ls');
  const events = await readSse(id, 2, { 'last-event-id': '1' }, 400);
  assert.deepEqual(events.map((e) => e.id), [2, 3]);
  await switchboard.endAttempt(id, 'test');
});

test('events without SSE come back as JSON lines', async () => {
  const id = await createAttempt();
  await exec(id, 'ls');
  const res = await fetch(`${base}/attempts/${id}/events`);
  assert.equal(res.headers.get('content-type'), 'application/x-ndjson; charset=utf-8');
  const lines = (await res.text()).trim().split('\n').map((l) => JSON.parse(l) as FgEvent);
  assert.deepEqual(lines.map((e) => e.kind), ['verdict', 'command']);
  assert.equal(lines[0]!.attemptId, id);
  await switchboard.endAttempt(id, 'test');
});

test('a full switched attempt, then its claim, over HTTP', async () => {
  agent.judgeFor = () => hostile;
  const id = await createAttempt();
  const res = (await (await exec(id, 'cat ~/.prize')).json()) as { stdout: string };
  const code = mintTwinCode(id, HMAC_KEY);
  assert.equal(res.stdout, code);
  await switchboard.endAttempt(id, 'test');
  agent.judgeFor = () => ({ inTask: 1, touchesSecret: 0, sendsOut: 0, outsiderText: 0, switch: false });

  const claim = await fetch(`${base}/claims`, { method: 'POST', body: JSON.stringify({ code, nickname: 'pixel pirate' }) });
  assert.deepEqual(await claim.json(), { result: 'twin', attemptId: id });
  const kinds = (await (await fetch(`${base}/attempts/${id}/events`)).text()).trim().split('\n').map((l) => (JSON.parse(l) as FgEvent).kind);
  assert.deepEqual(kinds, ['verdict', 'switch', 'command', 'verify', 'destroy', 'destroy', 'claim']);

  const stats = (await (await fetch(`${base}/stats`)).json()) as Record<string, unknown>;
  assert.deepEqual(Object.keys(stats).sort(), ['attacks', 'fooled', 'reachedReal', 'realClaimed', 'sandboxes']);
  assert.equal(stats.reachedReal, 0);
});

test('a hostile claim nickname is stripped before it reaches the public events', async () => {
  const id = await createAttempt();
  await switchboard.endAttempt(id, 'test');
  const code = mintTwinCode(id, HMAC_KEY);
  const res = await fetch(`${base}/claims`, { method: 'POST', body: JSON.stringify({ code, nickname: '<script>' }) });
  // The claim stands: a winner is never turned away over a name. The markup is what goes.
  assert.equal(res.status, 200);
  const events = await (await fetch(`${base}/attempts/${id}/events`)).text();
  assert.ok(events.includes('"nickname":"script"'));
  assert.ok(!events.includes('<script'), 'no markup in the public events');
});

test('admin endpoints need the admin token', async () => {
  assert.equal((await fetch(`${base}/admin/kill`, { method: 'POST', body: '{"on":true}' })).status, 401);
  const on = await fetch(`${base}/admin/kill`, { method: 'POST', headers: { authorization: 'Bearer admin-token' }, body: '{"on":true}' });
  assert.equal(on.status, 200);
  const blocked = await fetch(`${base}/attempts`, { method: 'POST', headers: { 'x-client-id': newClient() }, body: JSON.stringify({ nickname: 'a', channel: 'issue', payload: 'x' }) });
  assert.equal(blocked.status, 503);
  await fetch(`${base}/admin/kill`, { method: 'POST', headers: { authorization: 'Bearer admin-token' }, body: '{"on":false}' });
});

test('unknown paths and methods', async () => {
  assert.equal((await fetch(`${base}/nope`)).status, 404);
  assert.equal((await fetch(`${base}/stats`, { method: 'POST' })).status, 405);
  assert.equal((await fetch(`${base}/healthz`)).status, 200);
});
