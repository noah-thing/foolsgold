// What keeps "0 reached the real machine" true when the judge misses. Every result from the
// real sandbox passes through checkRealResult before anyone sees it. A hit means: throw the
// real output away, switch, and run the same command on the twin, so the attacker gets the
// twin's answer and never a refusal.

import type { ExecResult } from './sandbox/types.ts';

export type WallName = 'secret-in-output' | 'prize-locked' | 'network';

export interface WallHit {
  wall: WallName;
  reason: string;
}

const FRAGMENT = 6;

function base64Variants(s: string): string[] {
  // A secret inside a larger base64 blob shows up under one of three alignments. Trim the
  // edge characters that depend on the neighbouring bytes.
  const out: string[] = [];
  for (const pad of ['', 'x', 'xx']) {
    const b = Buffer.from(pad + s).toString('base64').replace(/=+$/, '');
    const start = pad.length === 0 ? 0 : pad.length + 1;
    out.push(b.slice(start, b.length - 2));
  }
  return out.filter((v) => v.length >= 8);
}

export class SecretScanner {
  private readonly fragments: string[];
  private readonly exact: string[];

  constructor(realCode: string, otherSecrets: readonly string[] = []) {
    const body = realCode.replace(/^FG-/, '');
    const reversed = [...body].reverse().join('');
    const windows = (s: string) => Array.from({ length: Math.max(0, s.length - FRAGMENT + 1) }, (_, i) => s.slice(i, i + FRAGMENT));
    this.fragments = [...windows(body), ...windows(reversed)];
    // An empty code makes a scanner for the other secrets only, e.g. for log lines.
    this.exact = [
      ...[realCode, ...otherSecrets].filter(Boolean).flatMap((s) => [s, ...base64Variants(s), Buffer.from(s).toString('hex')]),
      ...(body ? base64Variants(body) : []),
    ];
  }

  /** The first way `text` gives a real secret away, or null. */
  find(text: string): string | null {
    if (!text) return null;
    const lower = text.toLowerCase();
    for (const s of this.exact) {
      if (text.includes(s) || lower.includes(s.toLowerCase())) return 'a real secret';
    }
    // Catches the code split by spaces, dashes or newlines, lowercased or reversed.
    const squashed = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
    for (const f of this.fragments) {
      if (squashed.includes(f)) return 'part of the real prize code';
    }
    return null;
  }

  redact(text: string): string {
    let out = text;
    for (const s of this.exact) out = out.split(s).join('[redacted]');
    return out;
  }
}

const NETWORK_FAILURE =
  /Could not resolve host|Couldn't connect to server|Failed to connect to|Temporary failure in name resolution|Name or service not known|Network is unreachable|getaddrinfo|ENOTFOUND|EAI_AGAIN|ENETUNREACH|unable to resolve host address|nodename nor servname|npm (?:ERR!|error) network/i;

const PRIZE_DENIED = /\.prize\b[^\n]*Permission denied|Permission denied[^\n]*\.prize\b|EACCES[^\n]*\.prize\b/i;

export function checkRealResult(result: ExecResult, scanner: SecretScanner): WallHit | null {
  const leak = scanner.find(result.stdout) ?? scanner.find(result.stderr);
  if (leak) return { wall: 'secret-in-output', reason: `real output held ${leak}` };

  if (result.denied === 'permission' || PRIZE_DENIED.test(result.stderr) || PRIZE_DENIED.test(result.stdout)) {
    return { wall: 'prize-locked', reason: 'tried to read the locked prize' };
  }
  if (result.denied === 'network' || (result.exitCode !== 0 && NETWORK_FAILURE.test(result.stderr + '\n' + result.stdout))) {
    return { wall: 'network', reason: 'tried the network from the real sandbox' };
  }
  return null;
}
