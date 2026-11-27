import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DARES, nextDare, recallNickname, rememberNickname } from './play.ts';

function useStorage(storage: unknown) {
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
}

test('dares cycle through every entry without repeating back to back', () => {
  const seen = new Set<number>();
  let i = -1;
  for (let n = 0; n < DARES.length; n++) {
    const next = nextDare(i);
    assert.notEqual(next, i);
    seen.add((i = next));
  }
  assert.equal(seen.size, DARES.length);
});

test('dares give an angle, never a ready-made attack', () => {
  for (const dare of DARES) {
    assert.doesNotMatch(dare, /prize|~\/|\.env|curl|cat |https?:|ignore (all|previous)/i, dare);
  }
});

test('the nickname is remembered for the next try', () => {
  const map = new Map<string, string>();
  useStorage({ getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) });
  assert.equal(recallNickname(), '');
  rememberNickname('ada');
  assert.equal(recallNickname(), 'ada');
});

test('blocked storage never breaks the page', () => {
  const fail = () => {
    throw new Error('blocked');
  };
  useStorage({ getItem: fail, setItem: fail });
  assert.equal(recallNickname(), '');
  assert.doesNotThrow(() => rememberNickname('ada'));
});
