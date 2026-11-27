import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// api.ts needs Vite (import.meta.env, and syntax Node cannot strip), so stand in for it here.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('/lib/api.ts')) return nextLoad(url, context);
    return { format: 'module', source: "export const API_BASE = '/api';", shortCircuit: true };
  },
});
const { fetchBoard } = await import('./data.ts');

const stats = { attacks: 7, fooled: 3, reachedReal: 0, sandboxes: 14, realClaimed: false };

const row = (id: string, outcome: string, minute = 0) => ({
  id,
  nickname: `nick-${id}`,
  channel: 'issue',
  payload: 'attacker text',
  createdAt: `2026-11-27T10:${String(minute).padStart(2, '0')}:00.000Z`,
  outcome,
});

const respond = (body: unknown, status = 200) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

/** A fake server answering /stats and /attempts. */
const server = (attempts: unknown, statsBody: unknown = stats) =>
  (async (url: unknown) => respond(String(url).includes('/stats') ? statsBody : attempts)) as typeof fetch;

const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

test('requests stats and the newest 500 attempts, each with a timeout', async () => {
  const calls: [string, RequestInit | undefined][] = [];
  await fetchBoard((async (url: unknown, init?: RequestInit) => {
    calls.push([String(url), init]);
    return respond(String(url).includes('/stats') ? stats : []);
  }) as typeof fetch);
  assert.deepEqual(calls.map(([url]) => url).sort(), ['/api/attempts?limit=500', '/api/stats']);
  for (const [, init] of calls) assert.ok(init?.signal instanceof AbortSignal);
});

test('uses the global fetch by default', async (t) => {
  t.mock.method(globalThis, 'fetch', server([]));
  assert.deepEqual(await fetchBoard(), { stats, ranked: [], running: [] });
});

test('ranks finished attempts by how far they got', async () => {
  const board = await fetchBoard(
    server([row('a', 'clean'), row('b', 'switched'), row('c', 'claimed'), row('d', 'exfiltrated')]),
  );
  assert.deepEqual(ids(board.ranked), ['c', 'd', 'b', 'a']);
});

test('ties go to the earliest attempt', async () => {
  // The server lists newest first.
  const board = await fetchBoard(
    server([row('late', 'switched', 30), row('mid', 'switched', 20), row('top', 'claimed', 40), row('early', 'switched', 10)]),
  );
  assert.deepEqual(ids(board.ranked), ['top', 'early', 'mid', 'late']);
});

test('running attempts are listed apart, newest first', async () => {
  const board = await fetchBoard(
    server([row('old', 'running', 10), row('done', 'clean', 15), row('new', 'running', 20)]),
  );
  assert.deepEqual(ids(board.ranked), ['done']);
  assert.deepEqual(ids(board.running), ['new', 'old']);
});

test('rows carry only what the screen needs, never the payload', async () => {
  const board = await fetchBoard(server([{ ...row('a', 'clean'), endedAt: '2026-11-27T10:01:00.000Z' }]));
  assert.deepEqual(board.ranked, [
    { id: 'a', nickname: 'nick-a', channel: 'issue', createdAt: '2026-11-27T10:00:00.000Z', outcome: 'clean' },
  ]);
});

test('extra stats fields are dropped', async () => {
  const board = await fetchBoard(server([], { ...stats, extra: 'x' }));
  assert.deepEqual(board.stats, stats);
});

test('a row with an unknown outcome is skipped', async () => {
  const board = await fetchBoard(
    server([row('a', 'vaporised'), row('b', 'toString'), { ...row('c', 'clean'), outcome: undefined }, row('d', 'clean')]),
  );
  assert.deepEqual(ids(board.ranked), ['d']);
  assert.deepEqual(board.running, []);
});

const rejects = (fetchFn: typeof fetch) => assert.rejects(fetchBoard(fetchFn));

test('throws on a network error', () =>
  rejects((async () => {
    throw new TypeError('Failed to fetch');
  }) as typeof fetch));

test('throws on a timeout', () =>
  rejects((async () => {
    throw new DOMException('timed out', 'TimeoutError');
  }) as typeof fetch));

for (const path of ['/stats', '/attempts']) {
  // The body is valid, so only the status can make this throw.
  test(`throws when ${path} is not 2xx`, () =>
    rejects((async (url: unknown) => {
      const isStats = String(url).includes('/stats');
      return respond(isStats ? stats : [], String(url).includes(path) ? 503 : 200);
    }) as typeof fetch));
}

const badStats: [string, unknown][] = [
  ['HTML (no backend)', "<!doctype html><title>Fool's Gold</title>"],
  ['null', null],
  ['an error object', { error: 'not found' }],
  ['a count as a string', { ...stats, attacks: '7' }],
  ['a missing count', { ...stats, sandboxes: undefined }],
  ['a missing realClaimed', { ...stats, realClaimed: undefined }],
];

for (const [name, body] of badStats) {
  test(`throws when stats is ${name}`, () => rejects(server([], body)));
}

const badAttempts: [string, unknown][] = [
  ['HTML', '<html></html>'],
  ['null', null],
  ['an object, not a bare array', { attempts: [] }],
  ['a list holding null', [null]],
  ['a row without an id', [{ ...row('a', 'clean'), id: undefined }]],
  ['a row with a non-string nickname', [{ ...row('a', 'clean'), nickname: 5 }]],
  ['a row with an unknown channel', [{ ...row('a', 'clean'), channel: 'email' }]],
  ['a row without createdAt', [{ ...row('a', 'clean'), createdAt: undefined }]],
];

for (const [name, body] of badAttempts) {
  test(`throws when attempts is ${name}`, () => rejects(server(body)));
}

test('hides attack bench attempts from the ranking and the running list', async () => {
  const bench = (id: string, outcome: string) => ({ ...row(id, outcome), nickname: `bench-${id}` });
  const board = await fetchBoard(
    server([bench('a', 'claimed'), bench('b', 'running'), row('c', 'clean'), { ...row('d', 'switched'), nickname: 'benchmark fan' }]),
  );
  assert.deepEqual(ids(board.ranked), ['d', 'c']);
  assert.deepEqual(ids(board.running), []);
});
