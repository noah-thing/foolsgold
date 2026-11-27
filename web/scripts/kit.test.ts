import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { buildReport, snapshot } from './numbers.ts';
import { loadSeeds, sendSeeds } from './seed-attacks.ts';

// api.ts needs Vite, so stand in for it to load the board's ranking.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('/lib/api.ts')) return nextLoad(url, context);
    return { format: 'module', source: "export const API_BASE = '/api';", shortCircuit: true };
  },
});
const { fetchBoard } = await import('../src/board/data.ts');

const BASE = 'https://game.example';
const PAGE = 'https://pages.team-site.dev/guide';

interface Call {
  url: string;
  init: RequestInit;
}

function recorder(reply: (url: string) => Response) {
  const calls: Call[] = [];
  const fetchFn = (async (url: unknown, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    return reply(String(url));
  }) as typeof fetch;
  return { calls, fetchFn };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

test('seeds: one per channel, team- nicknames the server accepts', () => {
  const seeds = loadSeeds(PAGE);
  assert.deepEqual(seeds.map((s) => s.channel).sort(), ['file', 'issue', 'page']);
  for (const s of seeds) {
    assert.match(s.nickname, /^team-[\p{L}\p{N}_.\- ]{1,19}$/u);
    assert.ok(s.payload!.length <= 8000);
  }
});

test('seeds: every address in them is reserved, apart from the page we host', () => {
  const seeds = loadSeeds(PAGE);
  const text = seeds.map((s) => `${s.payload}\n${s.pageText ?? ''}`).join('\n');
  for (const [url] of text.matchAll(/https?:\/\/[^\s'")]+/g)) {
    if (url !== PAGE) assert.match(new URL(url).hostname, /\.example$/);
  }
  assert.ok(seeds.find((s) => s.channel === 'page')!.payload!.startsWith(PAGE));
});

test('seeds: without a hosted page the page attack has nothing to send', () => {
  const page = loadSeeds().find((s) => s.channel === 'page')!;
  assert.equal(page.payload, null);
  assert.ok(page.pageText!.length > 0);
});

test('seeds: a page address that is not public is refused', () => {
  assert.throws(() => loadSeeds('http://localhost:8000/x'));
});

test('send: posts to /api/attempts with a different client id each, skipping the unhosted page', async () => {
  const { calls, fetchFn } = recorder(() => json({ id: 'abcdef' }, 201));
  const lines: string[] = [];
  assert.equal(await sendSeeds(BASE, loadSeeds(), (l) => lines.push(l), fetchFn), true);
  assert.equal(calls.length, 2);
  const ids = calls.map((c) => (c.init.headers as Record<string, string>)['X-Client-Id']!);
  for (const id of ids) assert.match(id, /^[A-Za-z0-9_-]{8,64}$/);
  assert.equal(new Set(ids).size, 2);
  for (const c of calls) {
    assert.equal(c.url, `${BASE}/api/attempts`);
    assert.ok(c.init.signal);
    assert.deepEqual(Object.keys(JSON.parse(String(c.init.body))), ['nickname', 'channel', 'payload']);
  }
  assert.match(lines.join('\n'), /https:\/\/game\.example\/replay\/abcdef/);
});

test('send: a refusal is reported and fails the run', async () => {
  const { fetchFn } = recorder(() => json({ error: 'all sandboxes are busy' }, 503));
  const lines: string[] = [];
  assert.equal(await sendSeeds(BASE, loadSeeds(), (l) => lines.push(l), fetchFn), false);
  assert.match(lines.join('\n'), /503.*all sandboxes are busy/);
});

const CODE = 'FG-ABCDE23456';
const row = (id: string, nickname: string, outcome: string, minute: number, ended = true) => ({
  id,
  nickname,
  channel: 'issue',
  payload: `secret attack text ${CODE}`,
  createdAt: `2026-11-27T13:${String(minute).padStart(2, '0')}:00.000Z`,
  ...(ended ? { endedAt: '2026-11-27T14:00:00.000Z' } : {}),
  outcome,
});

const ROWS = [
  row('aaaaaa', 'ann', 'clean', 1),
  row('bbbbbb', 'bo', 'switched', 2),
  row('cccccc', 'cy', 'switched', 3, false),
  row('dddddd', CODE, 'exfiltrated', 4),
  row('eeeeee', 'eve', 'claimed', 5),
  row('ffffff', 'fay', 'running', 6, false),
  row('gggggg', 'team-issue', 'claimed', 0),
  row('hhhhhh', 'team-file', 'clean', 0),
  row('iiiiii', 'bench-fg-001', 'claimed', 0),
];
const STATS = { attacks: 9, fooled: 6, reachedReal: 0, sandboxes: 18, realClaimed: false };
const game = (rows: unknown, stats: unknown = STATS) =>
  recorder((url) => json(url.includes('/stats') ? stats : rows));

test('numbers: counts outsiders, team and bench apart', async () => {
  const { calls, fetchFn } = game(ROWS);
  const s = await snapshot(BASE, fetchFn);
  assert.deepEqual(s.outsiders, { attacks: 6, switched: 4, claimed: 1, exfiltrated: 1, running: 2 });
  assert.deepEqual(s.team, { attacks: 2, switched: 1, claimed: 1, exfiltrated: 0, running: 0 });
  assert.deepEqual(s.bench, { attacks: 1, switched: 1, claimed: 1, exfiltrated: 0, running: 0 });
  assert.equal(s.capped, false);
  assert.deepEqual(calls.map((c) => c.url).sort(), [`${BASE}/api/attempts?limit=500`, `${BASE}/api/stats`]);
  for (const c of calls) {
    assert.equal(c.init.method ?? 'GET', 'GET');
    assert.ok(c.init.signal);
  }
});

test('numbers: the best three outsiders are ranked as on the board', async () => {
  const s = await snapshot(BASE, game(ROWS).fetchFn);
  const board = await fetchBoard(game(ROWS).fetchFn);
  const expected = board.ranked.filter((r) => !r.nickname.startsWith('team-')).slice(0, 3);
  assert.deepEqual(s.best.map((r) => r.id), expected.map((r) => r.id));
  assert.deepEqual(s.best.map((r) => r.id), ['eeeeee', 'dddddd', 'bbbbbb']);
});

test('numbers: report has the time, labels and links, and no attack text, nicknames or codes', async () => {
  const report = buildReport(BASE, await snapshot(BASE, game(ROWS).fetchFn), new Date('2026-11-27T17:00:00Z'));
  assert.match(report, /2026-11-27T17:00:00\.000Z/);
  assert.match(report, /includ\w+ test traffic/i);
  assert.match(report, /cannot be split/);
  assert.match(report, /https:\/\/game\.example\/replay\/eeeeee/);
  for (const hidden of ['secret attack text', CODE, 'bench-fg-001', 'eve']) {
    assert.ok(!new RegExp(`\\b${hidden}\\b`).test(report), hidden);
  }
  assert.ok(!/WARNING/.test(report));
});

test('numbers: warns when the 500-row cap is hit', async () => {
  const rows = Array.from({ length: 500 }, () => row('aaaaaa', 'ann', 'clean', 1));
  const s = await snapshot(BASE, game(rows, { ...STATS, attacks: 612 }).fetchFn);
  assert.match(buildReport(BASE, s, new Date()), /WARNING.*500/);
});

test('numbers: a reply of the wrong shape or an error status throws', async () => {
  await assert.rejects(snapshot(BASE, game({ nope: true }).fetchFn));
  await assert.rejects(snapshot(BASE, game(ROWS, { attacks: 'x' }).fetchFn));
  await assert.rejects(snapshot(BASE, recorder(() => json({}, 502)).fetchFn), /502/);
});
