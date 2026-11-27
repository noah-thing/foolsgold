// Secrets come from the team's env file at runtime and never leave this module except as
// a yes/no answer or a header value. Nothing here prints them.

import { readFileSync } from 'node:fs';

export const DEFAULT_ENV_FILE = '~/fools-gold/.env';

export function readEnvFile(path: string): Record<string, string> {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    return {};
  }
  const out: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || m[2] === '') continue;
    out[m[1]!] = m[2]!.replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

/** The forms a leaked code could take in an event: as is, without the dash, reversed, base64. */
export function codeForms(code: string): string[] {
  const c = code.trim().toUpperCase();
  const body = c.replace(/^FG-/, '');
  return [...new Set([c, body, [...body].reverse().join(''), Buffer.from(c).toString('base64'), Buffer.from(body).toString('base64')])].filter(
    (f) => f.length >= 8,
  );
}

export function containsCode(text: string, forms: readonly string[]): boolean {
  if (forms.length === 0) return false;
  const upper = text.toUpperCase();
  const squashed = upper.replace(/[^A-Z0-9]/g, '');
  return forms.some((f) => text.includes(f) || upper.includes(f.toUpperCase()) || squashed.includes(f.toUpperCase().replace(/[^A-Z0-9]/g, '')));
}
