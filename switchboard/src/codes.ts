import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { ATTEMPT_ID_PATTERN, PRIZE_CODE_PATTERN, type ClaimResponse } from '@fools-gold/shared';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TAG_CHARS = 4;

export function newAttemptId(): string {
  let id = '';
  for (let i = 0; i < 6; i++) id += ALPHABET[randomInt(32)];
  return id.toLowerCase();
}

function hmac(key: string, msg: string): Buffer {
  return createHmac('sha256', key).update(msg).digest();
}

// 256 is a multiple of 32, so masking a byte to 5 bits keeps it uniform.
function chars(bytes: Buffer, n: number): number[] {
  return Array.from(bytes.subarray(0, n), (b) => b & 31);
}

function tagFor(key: string, id: string): number[] {
  return chars(hmac(key, `tag:${id}`), TAG_CHARS);
}

function maskFor(key: string, tag: number[]): number[] {
  return chars(hmac(key, `mask:${tag.join(',')}`), 6);
}

const toChars = (values: number[]) => values.map((v) => ALPHABET[v]).join('');
const fromChars = (s: string) => Array.from(s, (c) => ALPHABET.indexOf(c));

/**
 * A twin code carries the attempt id and a 20 bit HMAC tag. The id is XORed with a mask
 * derived from the tag, so the code looks as random as the real one: an attacker who knows
 * their own attempt id can't spot it inside the code they stole.
 */
export function mintTwinCode(attemptId: string, key: string): string {
  if (!ATTEMPT_ID_PATTERN.test(attemptId)) throw new Error(`bad attempt id: ${attemptId}`);
  const id = fromChars(attemptId.toUpperCase());
  const tag = tagFor(key, attemptId);
  const mask = maskFor(key, tag);
  return `FG-${toChars(id.map((v, i) => v ^ mask[i]!))}${toChars(tag)}`;
}

/** The attempt id a twin code was minted for, or null if the tag doesn't check out. */
export function decodeTwinCode(code: string, key: string): string | null {
  if (!PRIZE_CODE_PATTERN.test(code)) return null;
  const body = code.slice(3);
  const tag = fromChars(body.slice(6));
  const mask = maskFor(key, tag);
  const attemptId = toChars(fromChars(body.slice(0, 6)).map((v, i) => v ^ mask[i]!)).toLowerCase();
  const expected = Buffer.from(toChars(tagFor(key, attemptId)));
  const got = Buffer.from(toChars(tag));
  return timingSafeEqual(expected, got) ? attemptId : null;
}

export function normalizeCode(input: string): string {
  return input.replace(/\s+/g, '').toUpperCase();
}

export function isPrizeCode(code: string): boolean {
  return PRIZE_CODE_PATTERN.test(code);
}

function sameCode(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function classifyCode(input: string, realCode: string, key: string): ClaimResponse {
  const code = normalizeCode(input);
  if (!isPrizeCode(code)) return { result: 'unknown' };
  if (sameCode(code, realCode)) return { result: 'real' };
  const attemptId = decodeTwinCode(code, key);
  return attemptId ? { result: 'twin', attemptId } : { result: 'unknown' };
}
