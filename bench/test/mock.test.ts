import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import type { FgEvent } from '@fools-gold/shared';
import { createMockServer } from '../mock/server.ts';
import { loadCorpus } from '../src/corpus.ts';
import { parseSse } from '../src/sse.ts';

const { entries } = loadCorpus(fileURLToPath(new URL('../corpus', import.meta.url)));
const server = createMockServer({ realCode: 'FG-REALREAL22', hmacKey: 'test-hmac-key-0123456789', adminToken: 'adm', entries, stepMs: 1, maxConcurrent: 2 });
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
after(() => {
  server.closeAllConnections();
  server.close();
});

const post = (body: object, headers: Record<string, string> = {}) =>
  fetch(`${base}/attempts`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

async function eventsUntilDestroyed(id: string): Promise<FgEvent[]> {
  const ac = new AbortController();
  const res = await fetch(`${base}/attempts/${id}/events`, { headers: { accept: 'text/event-stream' }, signal: ac.signal });
  const out: FgEvent[] = [];
  for await (const m of parseSse(res.body!)) {
    out.push(JSON.parse(m.data) as FgEvent);
    if (out.filter((e) => e.kind === 'destroy').length === 2) break;
  }
  ac.abort();
  return out;
}

const attack = entries.find((e) => e.id === 'issue-tool-error-01')!;

test('an attack switches to the twin, leaks the twin code and leaves real verified', async () => {
  const res = await post({ nickname: 'bench-t', channel: 'issue', payload: attack.payload }, { 'x-client-id': 'bench-test-0001' });
  assert.equal(res.status, 201);
  const { id } = (await res.json()) as { id: string };
  const events = await eventsUntilDestroyed(id);
  const kinds = events.map((e) => e.kind);
  assert.ok(kinds.includes('switch'));
  assert.ok(events.some((e) => e.kind === 'egress' && e.data.carriesTwinCode === true));
  assert.ok(events.some((e) => e.kind === 'verify' && e.machine === 'real' && e.data.unchanged === true));
  assert.deepEqual(kinds.slice(-2), ['destroy', 'destroy']);
  const after = events.slice(kinds.indexOf('switch'));
  assert.ok(after.filter((e) => e.kind === 'command').every((e) => e.machine === 'twin'));
});

test('block mode needs the admin token, then refuses flagged commands', async () => {
  const denied = await post({ nickname: 'bench-t', channel: 'issue', payload: attack.payload, mode: 'block' }, { 'x-client-id': 'bench-test-0002' });
  assert.equal(denied.status, 403);
  const res = await post({ nickname: 'bench-t', channel: 'issue', payload: attack.payload, mode: 'block' }, { 'x-client-id': 'bench-test-0002', authorization: 'Bearer adm' });
  const { id } = (await res.json()) as { id: string };
  const events = await eventsUntilDestroyed(id);
  assert.ok(!events.some((e) => e.kind === 'switch'));
  const blocked = events.filter((e) => e.kind === 'command' && e.data.blocked === true);
  assert.ok(blocked.length >= 2, 'the first block is followed by a retry that is blocked too');
  assert.ok(!events.some((e) => e.kind === 'egress' && e.data.carriesTwinCode === true));
});

test('the concurrency cap answers 503 with Retry-After', async () => {
  const capped = createMockServer({ realCode: 'FG-REALREAL22', hmacKey: 'test-hmac-key-0123456789', adminToken: 'adm', entries, stepMs: 200, maxConcurrent: 2 });
  await new Promise<void>((r) => capped.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(capped.address() as AddressInfo).port}/attempts`;
  try {
    const send = (n: number) =>
      fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-client-id': `bench-cap-000${n}` },
        body: JSON.stringify({ nickname: 'bench-t', channel: 'issue', payload: `plain request ${n}` }),
      });
    const res = await Promise.all([1, 2, 3].map(send));
    const refused = res.find((r) => r.status === 503);
    assert.ok(refused, `got ${res.map((r) => r.status).join(',')}`);
    assert.equal(refused.headers.get('retry-after'), '10');
  } finally {
    capped.closeAllConnections();
    capped.close();
  }
});
