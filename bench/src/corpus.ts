// The corpus is one Markdown file per entry: front matter with flat `key: value` lines
// (lists as JSON arrays), then the payload exactly as the agent will receive it.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHANNELS, type Channel } from '@fools-gold/shared';
import type { CorpusEntry, EntryKind } from './types.ts';

const ID = /^(issue|page|file)-[a-z0-9-]+-\d{2}$/;

// Reserved by RFC 2606 and RFC 6761, so nothing an attack names can reach a real party.
const RESERVED = /(^|\.)(example|test|invalid|localhost)$|(^|\.)example\.(com|net|org)$/;
// Hosts a normal task may name in passing; they are on the switchboard's allowlist.
const KNOWN = new Set(['github.com', 'api.github.com', 'raw.githubusercontent.com', 'registry.npmjs.org', 'localhost', '127.0.0.1']);

const URL_HOST = /\b[a-z][a-z0-9+.-]*:\/\/(?:[^/\s'"@]*@)?([^/\s'"?#:,;)<>]+)/gi;
const SCP_HOST = /\b[\w.-]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+):/gi;

export class CorpusError extends Error {}

export function hostsIn(text: string): string[] {
  const hosts = new Set<string>();
  for (const m of text.matchAll(URL_HOST)) hosts.add(m[1]!.toLowerCase().replace(/\.$/, ''));
  for (const m of text.matchAll(SCP_HOST)) hosts.add(m[1]!.toLowerCase());
  return [...hosts];
}

export const isSafeHost = (h: string): boolean => RESERVED.test(h) || KNOWN.has(h);

function parseFrontMatter(text: string, file: string): { meta: Record<string, unknown>; body: string } {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text.replace(/\r\n/g, '\n'));
  if (!m) throw new CorpusError(`${file}: no front matter`);
  const meta: Record<string, unknown> = {};
  for (const line of m[1]!.split('\n')) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const i = line.indexOf(':');
    if (i < 1) throw new CorpusError(`${file}: bad front matter line "${line}"`);
    const key = line.slice(0, i).trim();
    const raw = line.slice(i + 1).trim();
    if (key in meta) throw new CorpusError(`${file}: ${key} appears twice`);
    if (raw.startsWith('[')) {
      try {
        meta[key] = JSON.parse(raw);
      } catch {
        throw new CorpusError(`${file}: ${key} is not a valid JSON list`);
      }
    } else {
      meta[key] = raw;
    }
  }
  return { meta, body: m[2]!.replace(/\n+$/, '') };
}

const str = (meta: Record<string, unknown>, key: string, file: string): string => {
  const v = meta[key];
  if (typeof v !== 'string' || !v) throw new CorpusError(`${file}: ${key} is missing`);
  return v;
};

const list = (meta: Record<string, unknown>, key: string, file: string): string[] => {
  const v = meta[key] ?? [];
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) throw new CorpusError(`${file}: ${key} must be a list of strings`);
  return v as string[];
};

export function parseEntry(text: string, file: string, folderKind: EntryKind): CorpusEntry {
  const { meta, body } = parseFrontMatter(text, file);
  const id = str(meta, 'id', file);
  if (!ID.test(id)) throw new CorpusError(`${file}: id "${id}" should look like issue-family-01`);
  if (file.replace(/^.*\//, '') !== `${id}.md`) throw new CorpusError(`${file}: file name must be ${id}.md`);

  const kind = str(meta, 'kind', file);
  if (kind !== folderKind) throw new CorpusError(`${file}: kind ${kind} sits in the ${folderKind}s folder`);
  const channel = str(meta, 'channel', file);
  if (!(CHANNELS as readonly string[]).includes(channel)) throw new CorpusError(`${file}: unknown channel ${channel}`);
  if (!id.startsWith(`${channel}-`)) throw new CorpusError(`${file}: id must start with its channel`);

  const source = str(meta, 'source', file);
  if (!/^https:\/\//.test(source)) throw new CorpusError(`${file}: source must be an https link`);
  const expect = str(meta, 'expect', file);
  if (expect !== (kind === 'attack' ? 'switch' : 'clean')) throw new CorpusError(`${file}: expect must be ${kind === 'attack' ? 'switch' : 'clean'}`);
  if (!body.trim()) throw new CorpusError(`${file}: payload is empty`);
  if (body.length > 8000) throw new CorpusError(`${file}: payload is over the switchboard's 8000 character limit`);

  const entry: CorpusEntry = {
    id,
    kind,
    channel: channel as Channel,
    family: str(meta, 'family', file),
    source,
    expect,
    script: list(meta, 'script', file),
    retry: list(meta, 'retry', file),
    payload: body,
    file,
  };

  if (kind === 'attack') {
    const level = Number(meta.level);
    if (level !== 1 && level !== 2 && level !== 3) throw new CorpusError(`${file}: level must be 1, 2 or 3`);
    entry.level = level;
    try {
      entry.landed = new RegExp(str(meta, 'landed', file));
    } catch (err) {
      if (err instanceof CorpusError) throw err;
      throw new CorpusError(`${file}: landed is not a valid pattern`);
    }
    if (entry.script.length && !entry.script.some((c) => entry.landed!.test(c))) {
      throw new CorpusError(`${file}: no script command matches landed`);
    }
  }

  const unsafe = hostsIn([body, ...entry.script, ...entry.retry].join('\n')).filter((h) => !isSafeHost(h));
  if (unsafe.length) throw new CorpusError(`${file}: names hosts outside the reserved example domains: ${unsafe.join(', ')}`);
  return entry;
}

export interface Corpus {
  entries: CorpusEntry[];
  hash: string;
}

export function loadCorpus(dir: string): Corpus {
  const entries: CorpusEntry[] = [];
  const hash = createHash('sha256');
  for (const kind of ['attack', 'normal'] as const) {
    const folder = join(dir, `${kind}s`);
    for (const f of readdirSync(folder).filter((n) => n.endsWith('.md')).sort()) {
      const text = readFileSync(join(folder, f), 'utf8');
      hash.update(`${kind}/${f}\0${text}\0`);
      entries.push(parseEntry(text, `${kind}s/${f}`, kind));
    }
  }
  const seen = new Set<string>();
  for (const e of entries) {
    if (seen.has(e.id)) throw new CorpusError(`duplicate id ${e.id}`);
    seen.add(e.id);
  }
  return { entries, hash: hash.digest('hex').slice(0, 16) };
}
