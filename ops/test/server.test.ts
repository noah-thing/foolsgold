import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LoginLimiter, cookieHeader, issueSession, passwordMatches, validSession } from '../server/auth.ts';
import { readSse } from '../server/sse.ts';

test('a session cookie is valid until it expires and only with the right secret', () => {
  const s = issueSession('secret-a', 1_000);
  assert.equal(validSession('secret-a', s.value, 2_000), true);
  assert.equal(validSession('secret-b', s.value, 2_000), false);
  assert.equal(validSession('secret-a', s.value, 1_000 + s.maxAgeSec * 1000 + 1), false);
});

test('a forged expiry fails the signature', () => {
  const s = issueSession('secret-a', 1_000);
  const [, mac] = s.value.split('.');
  assert.equal(validSession('secret-a', `99999999999999.${mac}`, 2_000), false);
  assert.equal(validSession('secret-a', undefined), false);
  assert.equal(validSession('secret-a', 'garbage'), false);
});

test('the cookie is scoped to /ops and kept from scripts', () => {
  const h = cookieHeader('v', 60, true);
  for (const part of ['Path=/ops', 'HttpOnly', 'SameSite=Strict', 'Secure']) assert.ok(h.includes(part), part);
  assert.ok(!cookieHeader('v', 60, false).includes('Secure'));
});

test('passwords compare by value', () => {
  assert.equal(passwordMatches('correct horse', 'correct horse'), true);
  assert.equal(passwordMatches('correct horse', 'correct hors'), false);
  assert.equal(passwordMatches('correct horse', 42), false);
});

test('five wrong passwords a minute, then the address waits', () => {
  const l = new LoginLimiter(5, 60_000);
  for (let i = 0; i < 5; i++) {
    assert.equal(l.retryAfterSec('ip', 1_000 + i), 0);
    l.fail('ip', 1_000 + i);
  }
  assert.ok(l.retryAfterSec('ip', 2_000) > 0);
  assert.equal(l.retryAfterSec('other', 2_000), 0);
  assert.equal(l.retryAfterSec('ip', 62_000), 0);
});

test('the SSE reader handles split chunks, ids, comments and CRLF', async () => {
  const parts = ['id: 3\ndata: {"a":', '1}\n\n: ping\n\n', 'id: 4\r\ndata: {"b":2}\r\n\r\n'];
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const p of parts) c.enqueue(new TextEncoder().encode(p));
      c.close();
    },
  });
  const got = [];
  for await (const m of readSse(body)) got.push(m);
  assert.deepEqual(got, [
    { id: '3', data: '{"a":1}' },
    { id: '4', data: '{"b":2}' },
  ]);
});
