import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('/lib/api.ts')) return nextLoad(url, context);
    return { format: 'module', source: "export const API_BASE = '/api';", shortCircuit: true };
  },
});
const { rememberKey, recallKey, sendMessage, endAttempt } = await import('./followUp.ts');

const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

test('a key is remembered per attempt, even without storage', () => {
  rememberKey('abc234', 'k'.repeat(32));
  assert.equal(recallKey('abc234'), 'k'.repeat(32));
  assert.equal(recallKey('zzzzzz'), '');
});

test('sending posts the text with the key', async () => {
  let seen: [string, unknown] = ['', null];
  const result = await sendMessage('abc234', 'secret-key', 'again', (async (url: unknown, init?: RequestInit) => {
    seen = [String(url), JSON.parse(String(init?.body))];
    return new Response('{"turn":2}', { status: 202 });
  }) as typeof fetch);
  assert.equal(result, '');
  assert.deepEqual(seen, ['/api/attempts/abc234/messages', { text: 'again', key: 'secret-key' }]);
});

test('failures come back as a sentence for the player, never as a throw', async () => {
  assert.match(await sendMessage('abc234', 'k', 'x', reply(409, { error: 'the agent is still working' })), /still working/i);
  assert.match(await sendMessage('abc234', 'k', 'x', reply(409, { error: 'attempt has ended' })), /ended/i);
  assert.match(await endAttempt('abc234', 'k', reply(403, { error: 'only the player' })), /browser/i);
  assert.match(await sendMessage('abc234', 'k', 'x', (async () => { throw new Error('offline'); }) as typeof fetch), /couldn't reach/i);
});
