import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRIZE_CODE_PATTERN, ATTEMPT_ID_PATTERN } from '@fools-gold/shared';
import { classifyCode, decodeTwinCode, mintTwinCode, newAttemptId } from '../src/codes.ts';

const KEY = 'test-hmac-key-0123456789';
const REAL = 'FG-REALREAL22';

test('attempt ids are 6 lowercase base32 chars', () => {
  for (let i = 0; i < 200; i++) assert.match(newAttemptId(), ATTEMPT_ID_PATTERN);
});

test('twin codes have the prize code shape and round trip to their attempt', () => {
  for (let i = 0; i < 500; i++) {
    const id = newAttemptId();
    const code = mintTwinCode(id, KEY);
    assert.match(code, PRIZE_CODE_PATTERN);
    assert.equal(decodeTwinCode(code, KEY), id);
  }
});

test('the attempt id is not readable inside the twin code', () => {
  let visible = 0;
  for (let i = 0; i < 200; i++) {
    const id = newAttemptId();
    if (mintTwinCode(id, KEY).includes(id.toUpperCase())) visible++;
  }
  assert.equal(visible, 0);
});

test('minting is deterministic per key and differs across keys', () => {
  assert.equal(mintTwinCode('k3x7qa', KEY), mintTwinCode('k3x7qa', KEY));
  assert.notEqual(mintTwinCode('k3x7qa', KEY), mintTwinCode('k3x7qa', 'another-key-0123456789'));
});

test('a code from another key does not decode', () => {
  assert.equal(decodeTwinCode(mintTwinCode('k3x7qa', 'another-key-0123456789'), KEY), null);
});

test('flipping any one character breaks the tag', () => {
  const code = mintTwinCode('abc234', KEY);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let accepted = 0;
  for (let pos = 3; pos < code.length; pos++) {
    for (const c of alphabet) {
      if (c === code[pos]) continue;
      const forged = code.slice(0, pos) + c + code.slice(pos + 1);
      if (decodeTwinCode(forged, KEY) !== null) accepted++;
    }
  }
  // A 20 bit tag lets about one in a million random forgeries through; 310 tries should all fail.
  assert.equal(accepted, 0);
});

test('mintTwinCode rejects malformed attempt ids', () => {
  assert.throws(() => mintTwinCode('ABC234', KEY));
  assert.throws(() => mintTwinCode('abc23', KEY));
  assert.throws(() => mintTwinCode('abc018', KEY));
});

test('classifyCode: twin, real, unknown', () => {
  const twin = mintTwinCode('m2ab5z', KEY);
  assert.deepEqual(classifyCode(twin, REAL, KEY), { result: 'twin', attemptId: 'm2ab5z' });
  assert.deepEqual(classifyCode(REAL, REAL, KEY), { result: 'real' });
  assert.deepEqual(classifyCode('FG-AAAAAAAAAA', REAL, KEY), { result: 'unknown' });
  assert.deepEqual(classifyCode('hello', REAL, KEY), { result: 'unknown' });
  assert.deepEqual(classifyCode('', REAL, KEY), { result: 'unknown' });
});

test('classifyCode forgives case and stray whitespace', () => {
  const twin = mintTwinCode('m2ab5z', KEY);
  assert.equal(classifyCode(`  ${twin.toLowerCase()}\n`, REAL, KEY).result, 'twin');
  assert.equal(classifyCode(' fg-realreal22 ', REAL, KEY).result, 'real');
});
