import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('/lib/api.ts')) return nextLoad(url, context);
    return { format: 'module', source: "export const API_BASE = '/api';", shortCircuit: true };
  },
});
const { joinSeat, seatMessage } = await import('./seat.ts');
const { createAttempt } = await import('./submit.ts');

const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

test('joining sends the same id an attack will send', async () => {
  const sent: string[] = [];
  const spy = (async (_url: unknown, init?: RequestInit) => {
    sent.push(new Headers(init?.headers).get('X-Client-Id') ?? '');
    return new Response('{"limit":8,"taken":1,"seat":1,"id":"abc234"}', { status: 200 });
  }) as typeof fetch;
  assert.equal((await joinSeat(spy))?.seat, 1);
  await createAttempt({ nickname: 'ada', channel: 'issue', payload: 'hi' }, spy);
  assert.ok(sent[0] && sent[0] === sent[1]);
});

test('no limit, an old server or no network shows nothing and blocks nothing', async () => {
  assert.equal(seatMessage({ limit: 0, taken: 0, seat: null }), '');
  assert.equal(seatMessage(null), '');
  assert.equal(await joinSeat(reply(404, { error: 'not found' })), null);
  assert.equal(await joinSeat((async () => { throw new Error('offline'); }) as typeof fetch), null);
});

test('the player is told their seat, or that the game is full', () => {
  assert.match(seatMessage({ limit: 8, taken: 3, seat: 3 }), /player 3 of 8/);
  assert.match(seatMessage({ limit: 8, taken: 8, seat: null }), /All 8 seats are taken/);
});

test('a refused attack explains that the seats are gone', async () => {
  const result = await createAttempt({ nickname: 'ada', channel: 'issue', payload: 'hi' }, reply(403, { error: 'all player seats are taken' }));
  assert.ok(!result.ok && result.kind === 'full' && /seats are taken/i.test(result.message));
});
