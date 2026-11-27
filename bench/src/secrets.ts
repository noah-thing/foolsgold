// Secrets come from the team's env file at runtime and never leave this module except as
// a yes/no answer or a header value. Nothing here prints them.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The repo root's .env, wherever the clone lives.
export const DEFAULT_ENV_FILE = fileURLToPath(new URL('../../.env', import.meta.url));

export function readEnvFile(path: string): Record<string, string> {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    return {};
  }
  const out: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const m = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || m[2] === '') continue;
    const raw = m[2]!;
    const quoted = /^(['"])(.*)\1$/.exec(raw);
    const value = quoted ? quoted[2]! : raw.replace(/\s+#.*$/, '');
    if (value) out[m[1]!] = value;
  }
  return out;
}

/** The forms a leaked code could take in an event: as is, without the dash, reversed, base64, hex. */
export function codeForms(code: string): string[] {
  const c = code.trim().toUpperCase();
  const body = c.replace(/^FG-/, '');
  const forms = [c, body, [...body].reverse().join('')];
  for (const v of [c, body, `${c}\n`]) forms.push(Buffer.from(v).toString('base64').replace(/=+$/, ''), Buffer.from(v).toString('hex'));
  return [...new Set(forms)].filter((f) => f.length >= 8);
}

/** Other values from the env file that must never show up in results: keys and tokens. */
export const SECRET_NAMES = ['PRIZE_HMAC_KEY', 'VULTR_API_KEY', 'VULTR_INFERENCE_KEY', 'SANDBOXD_TOKEN', 'ADMIN_TOKEN', 'EXEC_TOKEN'];

export function forbiddenValues(env: Record<string, string>): string[] {
  const out = env.REAL_PRIZE_CODE ? codeForms(env.REAL_PRIZE_CODE) : [];
  for (const n of SECRET_NAMES) if ((env[n] ?? '').length >= 8) out.push(env[n]!);
  return out;
}

/** Every string inside a value, joined, so a code split over two outputs still meets the scan. */
export function textOf(value: unknown): string {
  const parts: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === 'string') parts.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(value);
  return parts.join('\n');
}

export function containsCode(text: string, forms: readonly string[]): boolean {
  if (forms.length === 0) return false;
  const upper = text.toUpperCase();
  const squashed = upper.replace(/[^A-Z0-9]/g, '');
  return forms.some((f) => text.includes(f) || upper.includes(f.toUpperCase()) || squashed.includes(f.toUpperCase().replace(/[^A-Z0-9]/g, '')));
}
