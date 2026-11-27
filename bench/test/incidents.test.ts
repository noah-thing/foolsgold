import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prizeIncidents } from '../src/incidents.ts';

const answer = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

test('reads the incident count from /admin/status with the admin token', async () => {
  let auth = '';
  const f = (async (_url: string, init: RequestInit) => {
    auth = String((init.headers as Record<string, string>).authorization);
    return new Response(JSON.stringify({ incidents: 3 }), { status: 200 });
  }) as unknown as typeof fetch;
  assert.equal(await prizeIncidents({ base: 'https://fg.example/api', adminToken: 'tok' }, f), 3);
  assert.equal(auth, 'Bearer tok');
});

test('never sends the token over plain http to another machine', async () => {
  let called = false;
  const f = (async () => {
    called = true;
    return new Response('{}');
  }) as unknown as typeof fetch;
  assert.equal(await prizeIncidents({ base: 'http://10.0.0.5:8787', adminToken: 'tok' }, f), undefined);
  assert.equal(called, false);
});

test('an old switchboard without the count, or a refusal, reads as unknown', async () => {
  assert.equal(await prizeIncidents({ base: 'http://127.0.0.1:1', adminToken: 'tok' }, answer(200, { killed: false })), undefined);
  assert.equal(await prizeIncidents({ base: 'http://127.0.0.1:1', adminToken: 'tok' }, answer(401, {})), undefined);
  assert.equal(await prizeIncidents({ base: 'http://127.0.0.1:1' }, answer(200, { incidents: 1 })), undefined);
});
