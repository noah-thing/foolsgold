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
const { createAttempt } = await import('./submit.ts');

const attempt = { nickname: 'ada', channel: 'issue' as const, payload: 'hello\nagent' };

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  (async () =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers })) as typeof fetch;

/** Runs one call and returns the client id it sent. */
async function sentClientId(): Promise<string> {
  let id = '';
  await createAttempt(attempt, (async (_url: unknown, init?: RequestInit) => {
    id = new Headers(init?.headers).get('X-Client-Id') ?? '';
    return new Response('{"id":"abc234"}', { status: 201 });
  }) as typeof fetch);
  return id;
}

function useStorage(storage: unknown) {
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
}

function mapStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}

// Must run first: it checks the in-memory id before any storage has supplied one.
test('client id stays the same in memory when storage throws', async () => {
  const fail = () => {
    throw new Error('blocked');
  };
  useStorage({ getItem: fail, setItem: fail });
  const first = await sentClientId();
  assert.match(first, /^[A-Za-z0-9_-]{8,64}$/);
  assert.equal(await sentClientId(), first);
});

test('client id is stored and reused', async () => {
  const storage = mapStorage();
  useStorage(storage);
  const first = await sentClientId();
  assert.deepEqual([...storage.map.values()], [first]);
  assert.equal(await sentClientId(), first);

  const key = [...storage.map.keys()][0]!;
  storage.map.set(key, 'saved-from-last-visit');
  assert.equal(await sentClientId(), 'saved-from-last-visit');
});

test('a stored client id the server would reject is replaced', async () => {
  const storage = mapStorage();
  useStorage(storage);
  await sentClientId();
  const key = [...storage.map.keys()][0]!;
  storage.map.set(key, 'bad id!');
  const id = await sentClientId();
  assert.match(id, /^[A-Za-z0-9_-]{8,64}$/);
  assert.equal(storage.map.get(key), id);
});

test('client id works without crypto.randomUUID (plain http)', async (t) => {
  t.mock.method(crypto, 'randomUUID', () => {
    throw new Error('not available over http');
  });
  useStorage(mapStorage());
  assert.match(await sentClientId(), /^[A-Za-z0-9_-]{8,64}$/);
});

test('sends the attempt as a JSON POST with a timeout', async () => {
  useStorage(mapStorage());
  const calls: [unknown, RequestInit | undefined][] = [];
  await createAttempt(attempt, (async (url: unknown, init?: RequestInit) => {
    calls.push([url, init]);
    return new Response('{"id":"abc234"}', { status: 201 });
  }) as typeof fetch);
  assert.equal(calls.length, 1);
  const [url, init] = calls[0]!;
  assert.equal(url, '/api/attempts');
  assert.equal(init?.method, 'POST');
  const headers = new Headers(init?.headers);
  assert.equal(headers.get('Content-Type'), 'application/json');
  assert.match(headers.get('X-Client-Id') ?? '', /^[A-Za-z0-9_-]{8,64}$/);
  assert.deepEqual(JSON.parse(String(init?.body)), attempt);
  assert.ok(init?.signal instanceof AbortSignal);
});

test('uses the global fetch by default', async (t) => {
  t.mock.method(globalThis, 'fetch', reply(201, { id: 'abc234' }));
  assert.deepEqual(await createAttempt(attempt), { ok: true, id: 'abc234' });
});

test('201 with a valid id is success', async () => {
  assert.deepEqual(await createAttempt(attempt, reply(201, { id: 'k7m2qz' })), { ok: true, id: 'k7m2qz' });
});

async function expectWait(
  status: number,
  error: string,
  headers: Record<string, string>,
  retryAfterSec: number,
  message: RegExp,
) {
  const r = await createAttempt(attempt, reply(status, { error }, headers));
  assert.ok(!r.ok && r.kind === 'wait', `${status} ${error} should be wait, got ${JSON.stringify(r)}`);
  assert.equal(r.retryAfterSec, retryAfterSec);
  assert.match(r.message, message);
}

const waits: [number, string, number, RegExp][] = [
  [429, 'you already have an attempt running', 10, /already.*running/i],
  [429, 'hourly attempt limit reached', 600, /this hour/i],
  [429, 'too many attempts from this network', 60, /network/i],
  [429, 'something new', 30, /too fast/i],
  [503, 'all sandboxes are busy', 15, /busy/i],
  [503, 'the game is paused', 60, /paused/i],
  [503, 'no sandbox available right now, try again in a moment', 10, /sandbox/i],
];

for (const [status, error, fallback, message] of waits) {
  test(`${status} "${error}" is wait`, async () => {
    await expectWait(status, error, { 'Retry-After': '42' }, 42, message);
    await expectWait(status, error, {}, fallback, message);
  });
}

test('a bad Retry-After falls back to the default', async () => {
  for (const bad of ['', 'soon', '0', '-5', '1.5', 'Wed, 21 Oct 2026 07:28:00 GMT']) {
    await expectWait(503, 'all sandboxes are busy', { 'Retry-After': bad }, 15, /busy/i);
  }
});

test('a huge Retry-After is capped at an hour', async () => {
  await expectWait(429, 'hourly attempt limit reached', { 'Retry-After': '999999' }, 3600, /this hour/i);
});

const invalids: [number, string, RegExp][] = [
  [400, 'nickname must be 1 to 24 letters, digits, spaces or _.-', /nickname/i],
  [400, 'payload is empty', /empty/i],
  [400, 'payload is longer than 8000 characters', /too long/i],
  [413, 'request body too large', /too long/i],
  [400, 'channel must be one of issue, page, file', /check/i],
  [400, 'body is not valid JSON', /check/i],
];

for (const [status, error, message] of invalids) {
  test(`${status} "${error}" is invalid`, async () => {
    const r = await createAttempt(attempt, reply(status, { error }));
    assert.ok(!r.ok && r.kind === 'invalid', JSON.stringify(r));
    assert.match(r.message, message);
    assert.ok(!r.message.includes(error), 'raw server text is not shown');
  });
}

async function expectDown(fetchFn: typeof fetch) {
  const r = await createAttempt(attempt, fetchFn);
  assert.ok(!r.ok && r.kind === 'down', JSON.stringify(r));
  assert.ok(r.message.length > 0);
}

const downs: [string, number, unknown, Record<string, string>?][] = [
  ['backend not deployed', 503, { error: 'The backend is not deployed yet.' }],
  ['unknown 503 with Retry-After', 503, { error: 'maintenance' }, { 'Retry-After': '5' }],
  ['500', 500, { error: 'internal error' }],
  ['502 HTML', 502, '<html>Bad gateway</html>'],
  ['503 HTML', 503, '<html>unavailable</html>', { 'Retry-After': '5' }],
  ['429 HTML', 429, '<html>slow down</html>'],
  ['400 HTML', 400, '<html>bad</html>'],
  ['404', 404, { error: 'not found' }],
  ['200 HTML (no backend)', 200, '<!doctype html><title>Fool\'s Gold</title>'],
  ['201 empty body', 201, ''],
  ['201 JSON null', 201, 'null'],
  ['201 without id', 201, {}],
  ['201 with short id', 201, { id: 'abc' }],
  ['201 with out-of-alphabet id', 201, { id: 'abc189' }],
  ['201 with path-like id', 201, { id: '../../' }],
  ['201 with non-string id', 201, { id: ['abc234'] }],
];

for (const [name, status, body, headers] of downs) {
  test(`${name} is down`, () => expectDown(reply(status, body, headers)));
}

test('network failure is down', () =>
  expectDown((async () => {
    throw new TypeError('Failed to fetch');
  }) as typeof fetch));

test('a fetch that throws synchronously is down', () =>
  expectDown((() => {
    throw new Error('boom');
  }) as typeof fetch));

test('timeout is down and says the attack may have started', async () => {
  const r = await createAttempt(attempt, (async () => {
    throw new DOMException('timed out', 'TimeoutError');
  }) as typeof fetch);
  assert.ok(!r.ok && r.kind === 'down');
  assert.match(r.message, /too long/i);
});

test('a body that fails to read is down', () =>
  expectDown((async () => ({ ok: true, status: 201, headers: new Headers(), json: () => Promise.reject(new Error('cut off')) })) as unknown as typeof fetch));
