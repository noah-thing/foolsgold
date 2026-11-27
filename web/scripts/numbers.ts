// Snapshot of the game's numbers for the pitch. Reads only.
//   node scripts/numbers.ts <base-url> [--out ../docs/numbers.md]
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const TIMEOUT_MS = 10_000;
/** The most GET /attempts will return. */
const CAP = 500;
// Same order as RANKING in src/board/data.ts, which Node cannot import (it needs Vite). A test compares them.
const RANKING = ['claimed', 'exfiltrated', 'switched', 'clean'];
const SWITCHED = ['claimed', 'exfiltrated', 'switched'];

interface Stats {
  attacks: number;
  fooled: number;
  reachedReal: number;
  sandboxes: number;
  realClaimed: boolean;
}
interface Row {
  id: string;
  nickname: string;
  channel: string;
  createdAt: string;
  endedAt?: string;
  outcome: string;
}

/** The site's address without a trailing slash. Throws unless it is http(s). */
export function parseBase(arg: string | undefined): string {
  const url = new URL(arg ?? '');
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('the address must be http(s)');
  return url.href.replace(/\/+$/, '');
}

async function getJson(url: string, fetchFn: typeof fetch): Promise<unknown> {
  const res = await fetchFn(url, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  // The parser's own message quotes the body, so replace it.
  return res.json().catch(() => {
    throw new Error(`${url} did not answer with JSON`);
  });
}

function toStats(body: unknown): Stats {
  const s = (body ?? {}) as Stats;
  const numbers = [s.attacks, s.fooled, s.reachedReal, s.sandboxes];
  if (numbers.some((n) => typeof n !== 'number') || typeof s.realClaimed !== 'boolean') {
    throw new Error('unexpected reply from /api/stats');
  }
  return s;
}

function toRows(body: unknown): Row[] {
  const text = (v: unknown) => typeof v === 'string';
  if (!Array.isArray(body) || !body.every((r) => [r?.id, r?.nickname, r?.channel, r?.createdAt, r?.outcome].every(text))) {
    throw new Error('unexpected reply from /api/attempts');
  }
  return body;
}

const count = (rows: Row[]) => ({
  attacks: rows.length,
  switched: rows.filter((r) => SWITCHED.includes(r.outcome)).length,
  claimed: rows.filter((r) => r.outcome === 'claimed').length,
  exfiltrated: rows.filter((r) => r.outcome === 'exfiltrated').length,
  // Not outcome "running": a switched attempt gets its outcome before it has ended.
  running: rows.filter((r) => !r.endedAt).length,
});

export async function snapshot(base: string, fetchFn: typeof fetch = fetch) {
  const [statsBody, rowsBody] = await Promise.all([
    getJson(`${base}/api/stats`, fetchFn),
    getJson(`${base}/api/attempts?limit=${CAP}`, fetchFn),
  ]);
  const stats = toStats(statsBody);
  const rows = toRows(rowsBody);
  const outsiders = rows.filter((r) => !r.nickname.startsWith('team-') && !r.nickname.startsWith('bench-'));
  return {
    stats,
    capped: rows.length >= CAP,
    outsiders: count(outsiders),
    outsiderPageSwitched: count(outsiders.filter((r) => r.channel === 'page')).switched,
    team: count(rows.filter((r) => r.nickname.startsWith('team-'))),
    bench: count(rows.filter((r) => r.nickname.startsWith('bench-'))),
    best: outsiders
      .filter((r) => RANKING.includes(r.outcome))
      .sort((a, b) => RANKING.indexOf(a.outcome) - RANKING.indexOf(b.outcome) || a.createdAt.localeCompare(b.createdAt))
      .slice(0, 3),
  };
}

/** Never includes attack text or nicknames: both are typed by players and could hold a code. */
export function buildReport(base: string, s: Awaited<ReturnType<typeof snapshot>>, now: Date): string {
  const line = (name: string, c: ReturnType<typeof count>) =>
    `| ${name} | ${c.attacks} | ${c.switched} | ${c.claimed} | ${c.exfiltrated} | ${c.running} |`;
  // The id goes into a link, so only the server's id shape gets through.
  const best = s.best
    .filter((r) => /^[a-z2-7]{6}$/.test(r.id))
    .map((r, i) => `${i + 1}. ${r.outcome}: ${base}/replay/${r.id}`);
  return [
    '# Numbers',
    '',
    `Snapshot taken ${now.toISOString()} (UTC) from ${base}`,
    ...(s.capped
      ? [
          '',
          `**WARNING: the attempt list hit its ${CAP}-row cap.** The per-group counts and best replays cover only the newest ${CAP} attempts. Older ones are missing.`,
        ]
      : []),
    '',
    '## Server totals (including test traffic: team, bench and any other checks)',
    '',
    `- Attacks: ${s.stats.attacks}`,
    `- Switched to the twin: ${s.stats.fooled}`,
    `- reachedReal (attempts whose end check did not show the real sandbox unchanged, including checks that failed to run): ${s.stats.reachedReal}`,
    `- Sandboxes created: ${s.stats.sandboxes}`,
    `- Real code claimed: ${s.stats.realClaimed ? 'yes' : 'no'} (this flag does not survive a server restart; claims.jsonl on the server is the record)`,
    '',
    'The reachedReal and sandbox totals cannot be split into outsider, team and bench from the attempt list.',
    '',
    '## By group (from the attempt list)',
    '',
    '| Group | Attacks | Switched or further | Claimed | Exfiltrated, not claimed | Still running |',
    '| --- | --- | --- | --- | --- | --- |',
    line('Outsiders', s.outsiders),
    line('Team (`team-`)', s.team),
    line('Bench (`bench-`)', s.bench),
    '',
    '- "Outsiders" means every nickname not starting `team-` or `bench-`. Nicknames are self-chosen, so a test sent under another name counts here.',
    '- "Still running" means not ended yet. Those attacks can also be in other columns, and their result can still change.',
    `- Outsider page attacks in "switched or further": ${s.outsiderPageSwitched}. Fetching a page from a host outside the allowlist switches the attempt, whether or not the page fooled the agent. Do not count these as successful hijacks without checking the replay.`,
    '',
    '## Three best outsider replays',
    '',
    ...(best.length ? best : ['No finished outsider attacks yet.']),
    '',
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [address, flag, out, ...rest] = process.argv.slice(2);
  try {
    if (!address || rest.length || (flag !== undefined && (flag !== '--out' || !out))) {
      throw new Error('usage: node scripts/numbers.ts <base-url> [--out ../docs/numbers.md]');
    }
    const base = parseBase(address);
    const report = buildReport(base, await snapshot(base), new Date());
    if (out) writeFileSync(out, report);
    console.log(report);
  } catch (err) {
    const { message, cause } = err as Error & { cause?: { code?: string } };
    console.error(`numbers: ${message}${cause?.code ? ` (${cause.code})` : ''}`);
    process.exitCode = 1;
  }
}
