import { createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export const COOKIE = 'fg_ops';
const SESSION_MS = 12 * 60 * 60 * 1000;

function sign(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function passwordMatches(expected: string, given: unknown): boolean {
  if (typeof given !== 'string') return false;
  // Hash both sides first so the comparison doesn't leak the password's length. The key can be
  // public, since it only evens out the lengths.
  const h = (s: string) => createHmac('sha256', 'fg-ops-password').update(s).digest();
  return timingSafeEqual(h(expected), h(given));
}

export function issueSession(secret: string, now = Date.now()): { value: string; maxAgeSec: number } {
  const exp = String(now + SESSION_MS);
  return { value: `${exp}.${sign(secret, exp)}`, maxAgeSec: SESSION_MS / 1000 };
}

/** When a cookie that passed validSession runs out. */
export function sessionExpiry(value: string | undefined): number {
  return Number(value?.split('.')[0] ?? 0);
}

export function validSession(secret: string, value: string | undefined, now = Date.now()): boolean {
  if (!value) return false;
  const [exp, mac] = value.split('.');
  if (!exp || !mac || !same(mac, sign(secret, exp))) return false;
  return Number(exp) > now;
}

export function readCookie(req: IncomingMessage, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return undefined;
}

export function cookieHeader(value: string, maxAgeSec: number, secure: boolean): string {
  const parts = [`${COOKIE}=${value}`, 'Path=/ops', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAgeSec}`];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

/** Wrong passwords per address. Five a minute, then the address waits out the minute. */
export class LoginLimiter {
  private readonly fails = new Map<string, number[]>();
  private readonly max: number;
  private readonly windowMs: number;

  constructor(max = 5, windowMs = 60_000) {
    this.max = max;
    this.windowMs = windowMs;
  }

  retryAfterSec(ip: string, now = Date.now()): number {
    const recent = (this.fails.get(ip) ?? []).filter((t) => now - t < this.windowMs);
    this.fails.set(ip, recent);
    if (recent.length < this.max) return 0;
    return Math.ceil((this.windowMs - (now - recent[0]!)) / 1000);
  }

  fail(ip: string, now = Date.now()): void {
    const list = this.fails.get(ip) ?? [];
    list.push(now);
    this.fails.set(ip, list);
    if (this.fails.size > 10_000) {
      for (const [k, v] of this.fails) if (!v.some((t) => now - t < this.windowMs)) this.fails.delete(k);
    }
  }

  clear(ip: string): void {
    this.fails.delete(ip);
  }
}
