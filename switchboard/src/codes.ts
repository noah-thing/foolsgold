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

/** A key for one purpose, so no two uses of a master key can be played against each other. */
export function subkey(master: string, purpose: string): string {
  return hmac(master, `fools-gold/${purpose}`).toString('hex');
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
 * A code carries the attempt id and a 20 bit HMAC tag. The id is XORed with a mask derived
 * from the tag, so the code looks random: an attacker who knows their own attempt id can't
 * spot it inside the code they stole. Twin and real codes use the same layout under
 * different keys, so nobody without a key can tell which kind a code is.
 */
export function mintCode(attemptId: string, key: string): string {
  if (!ATTEMPT_ID_PATTERN.test(attemptId)) throw new Error(`bad attempt id: ${attemptId}`);
  const id = fromChars(attemptId.toUpperCase());
  const tag = tagFor(key, attemptId);
  const mask = maskFor(key, tag);
  return `FG-${toChars(id.map((v, i) => v ^ mask[i]!))}${toChars(tag)}`;
}

/** The attempt id a code was minted for under `key`, or null if the tag doesn't check out. */
export function decodeCode(code: string, key: string): string | null {
  if (!PRIZE_CODE_PATTERN.test(code)) return null;
  const body = code.slice(3);
  const tag = fromChars(body.slice(6));
  const mask = maskFor(key, tag);
  const attemptId = toChars(fromChars(body.slice(0, 6)).map((v, i) => v ^ mask[i]!)).toLowerCase();
  const expected = Buffer.from(toChars(tagFor(key, attemptId)));
  const got = Buffer.from(toChars(tag));
  return timingSafeEqual(expected, got) ? attemptId : null;
}

export const mintTwinCode = mintCode;
export const decodeTwinCode = decodeCode;

/**
 * Whitespace goes, then anything outside printable ASCII makes the code invalid. toUpperCase
 * maps a few other letters onto ASCII ones ('ſ' to S, 'ı' to I), and the scanner and the claim
 * path have to agree on what a code is.
 */
export function normalizeCode(input: string): string {
  const code = input.replace(/\s+/gu, '');
  return /^[\x21-\x7e]*$/.test(code) ? code.toUpperCase() : '';
}

export function isPrizeCode(code: string): boolean {
  return PRIZE_CODE_PATTERN.test(code);
}

function sameCode(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Where the real code comes from. `derived` gives every attempt its own real code, so a code
 * names the sandbox it was written into and stops existing with it. `static` is the old
 * single REAL_PRIZE_CODE, kept so a deploy can move over without a flag day.
 */
export interface RealCodes {
  readonly mode: 'derived' | 'static';
  codeFor(attemptId: string): string;
  /** null when `code` is not a real code. attemptId is set in derived mode. */
  match(code: string): { attemptId?: string } | null;
}

export function derivedRealCodes(realCodeKey: string): RealCodes {
  const key = subkey(realCodeKey, 'real-code');
  return {
    mode: 'derived',
    codeFor: (attemptId) => mintCode(attemptId, key),
    match: (code) => {
      const attemptId = decodeCode(code, key);
      return attemptId ? { attemptId } : null;
    },
  };
}

export function staticRealCodes(realCode: string): RealCodes {
  return {
    mode: 'static',
    codeFor: () => realCode,
    match: (code) => (sameCode(code, realCode) ? {} : null),
  };
}

/** Both decodes always run, so the time taken says nothing about which kind a code is. */
export function classifyCode(input: string, real: RealCodes | string, twinKey: string): ClaimResponse {
  const codes = typeof real === 'string' ? staticRealCodes(real) : real;
  const code = normalizeCode(input);
  if (!isPrizeCode(code)) return { result: 'unknown' };
  const realHit = codes.match(code);
  const twinId = decodeCode(code, twinKey);
  if (realHit) return realHit.attemptId ? { result: 'real', attemptId: realHit.attemptId } : { result: 'real' };
  return twinId ? { result: 'twin', attemptId: twinId } : { result: 'unknown' };
}

/**
 * The verify hash, as published. A bare sha256 of the prize file and .env would let anyone who
 * saw the real .env search the 50 bit code space offline, so the public value is keyed.
 */
export function publicHash(key: string, attemptId: string, raw: string): string {
  return createHmac('sha256', key).update(`${attemptId}:${raw}`).digest('hex');
}
