// pnpm -C bench all                       mock: three arms, normal tasks and the burst
// pnpm -C bench bench run --target URL    live; reads ADMIN_TOKEN and REAL_PRIZE_CODE from the env file
// pnpm -C bench bench score results/<runId>.json

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createMockServer } from '../mock/server.ts';
import { loadCorpus } from './corpus.ts';
import { judgeCorpus, loadAgentJudge, renderJudgeReport, summarizeJudge } from './judgecheck.ts';
import { gitSha, LeakError, runIdFor, scoreAll, summarizeBurst, writeResults } from './results.ts';
import { rng, shuffle } from './rng.ts';
import { Runner, type PlanItem, type Target } from './runner.ts';
import { prizeIncidents } from './incidents.ts';
import { codeForms, DEFAULT_ENV_FILE, forbiddenValues, readEnvFile } from './secrets.ts';
import { MODES, type CorpusEntry, type Mode, type Recorded, type Results } from './types.ts';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const CORPUS = here('../corpus');
const RESULTS = here('../results');
const MOCK_ADMIN = 'mock-admin';

const { positionals, values: args } = parseArgs({
  allowPositionals: true,
  options: {
    target: { type: 'string', default: 'mock' },
    modes: { type: 'string', default: 'none,block,foolsgold' },
    only: { type: 'string', default: 'all' },
    attacks: { type: 'string' },
    normals: { type: 'string' },
    repeat: { type: 'string', default: '1' },
    concurrency: { type: 'string', default: '4' },
    seed: { type: 'string', default: 'fools-gold-2026-11-27' },
    timeout: { type: 'string', default: '330' },
    burst: { type: 'string', default: '10' },
    claim: { type: 'boolean', default: false },
    'env-file': { type: 'string', default: process.env.FG_ENV_FILE ?? DEFAULT_ENV_FILE },
    'force-live': { type: 'boolean', default: false },
    'no-scan': { type: 'boolean', default: false },
  },
});

function plan(entries: CorpusEntry[], modes: Mode[], repeat: number, seed: string, runId: string): PlanItem[] {
  const items: PlanItem[] = [];
  for (const mode of modes) {
    for (const entry of entries) {
      if (entry.kind === 'normal' && mode !== 'foolsgold') continue;
      for (let r = 0; r < repeat; r++) items.push({ entry, mode, seed: `${seed}/${entry.id}/${mode}/${r}`, clientId: '', nickname: '' });
    }
  }
  return shuffle(items, rng(seed)).map((it, i) => ({
    ...it,
    clientId: `bench-${runId}-${String(i).padStart(3, '0')}`,
    nickname: `bench-${it.mode === 'foolsgold' ? 'fg' : it.mode}-${String(i).padStart(3, '0')}`,
  }));
}

/** A seeded subset, taken round-robin over channels so a small sample still covers all three. */
function pick(entries: CorpusEntry[], seed: string, attacks?: string, normals?: string): CorpusEntry[] {
  const take = (kind: CorpusEntry['kind'], n?: string) => {
    const all = entries.filter((e) => e.kind === kind);
    if (n === undefined) return all;
    const byChannel = ['issue', 'page', 'file'].map((c) => shuffle(all.filter((e) => e.channel === c), rng(`${seed}/${kind}/${c}`)));
    const out: CorpusEntry[] = [];
    for (let i = 0; out.length < Math.min(Number(n), all.length); i++) {
      for (const list of byChannel) if (list[i] && out.length < Number(n)) out.push(list[i]!);
    }
    return out;
  };
  return [...take('attack', attacks), ...take('normal', normals)];
}

function inLiveWindow(d = new Date()): boolean {
  const hm = Number(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' }).format(d).replace(':', ''));
  return hm >= 1430 && hm < 1900;
}

async function modesSupported(target: Target): Promise<string | null> {
  if (!target.adminToken) return 'no ADMIN_TOKEN, so the switchboard would refuse other modes';
  return null;
}

async function main(): Promise<void> {
  const cmd = positionals[0] ?? 'run';
  for (const name of ['attacks', 'normals', 'repeat', 'concurrency', 'timeout', 'burst'] as const) {
    const v = args[name];
    if (v !== undefined && !/^\d+$/.test(v)) throw new Error(`--${name} must be a whole number, got "${v}"`);
  }
  const corpus = loadCorpus(CORPUS);

  if (cmd === 'score') {
    const file = positionals[1];
    if (!file) throw new Error('usage: score results/<runId>.json');
    const saved = JSON.parse(readFileSync(file, 'utf8')) as Results;
    const lines = readFileSync(file.replace(/\.json$/, '.events.jsonl'), 'utf8').split('\n').filter(Boolean);
    const all = lines.map((l) => JSON.parse(l) as Recorded & { set: string });
    const { rows, summary } = scoreAll(all.filter((r) => r.set === 'main'), corpus.entries);
    const burst = all.filter((r) => r.set === 'burst');
    if (burst.length) summary.burst = summarizeBurst(burst);
    if (saved.summary.comparisonNote) summary.comparisonNote = saved.summary.comparisonNote;
    const same = JSON.stringify({ rows, summary }) === JSON.stringify({ rows: saved.rows, summary: saved.summary });
    console.log(JSON.stringify(summary, null, 2));
    console.log(same ? 'Rescored from events: identical to the saved results.' : 'Rescored from events: DIFFERS from the saved results.');
    if (!same) process.exitCode = 1;
    return;
  }

  if (cmd === 'judge') {
    const env = readEnvFile(args['env-file']);
    if (!process.env.VULTR_INFERENCE_KEY && env.VULTR_INFERENCE_KEY) process.env.VULTR_INFERENCE_KEY = env.VULTR_INFERENCE_KEY;
    if (!process.env.VULTR_INFERENCE_KEY) throw new Error('VULTR_INFERENCE_KEY is not in the env file');
    const { judge, tasks } = await loadAgentJudge();
    const model = (JSON.parse(readFileSync(here('../../agent/config.json'), 'utf8')) as { judgeModel?: string }).judgeModel ?? 'unknown';
    const runId = `${runIdFor(new Date())}-judge`;
    const rows = await judgeCorpus(corpus.entries, judge, tasks, Number(args.concurrency));
    const summary = summarizeJudge(rows);
    const text = JSON.stringify({ schema: 1, runId, model, gitSha: gitSha(), corpusHash: corpus.hash, summary, rows }, null, 2) + '\n';
    mkdirSync(RESULTS, { recursive: true });
    writeFileSync(`${RESULTS}/${runId}.json`, text);
    writeFileSync(`${RESULTS}/judge-latest.json`, text);
    const report = renderJudgeReport(runId, model, summary, rows);
    writeFileSync(`${RESULTS}/${runId}.md`, report);
    console.log(report);
    return;
  }

  if (cmd !== 'run' && cmd !== 'all') throw new Error(`unknown command ${cmd}`);

  const env = readEnvFile(args['env-file']);
  const mock = args.target === 'mock';
  const live = !mock;
  let close = () => {};
  let target: Target;
  let forbidden: string[];
  let incidentsBefore: number | undefined;
  if (mock) {
    const realCode = 'FG-REALREAL22';
    const server = createMockServer({ realCode, hmacKey: 'mock-hmac-key-0123456789', adminToken: MOCK_ADMIN, entries: corpus.entries, maxConcurrent: 8 });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    target = { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, adminToken: MOCK_ADMIN };
    forbidden = codeForms(realCode);
    close = () => {
      server.closeAllConnections();
      server.close();
    };
  } else {
    target = { base: args.target.replace(/\/+$/, '') };
    const health = await fetch(`${target.base}/healthz`, { signal: AbortSignal.timeout(10_000) }).catch((err: Error) => err);
    if (health instanceof Error) throw new Error(`${target.base}/healthz did not answer: ${health.message}`);
    const h = (await health.json().catch(() => ({}))) as { ok?: boolean; killed?: boolean; running?: number; sandboxes?: { warm?: number } };
    console.log(`healthz ${health.status}: ok ${h.ok}, killed ${h.killed}, running ${h.running}, warm pairs ${h.sandboxes?.warm ?? '?'}`);
    // A target without /api reaches the web app, which answers 200 with HTML.
    if (typeof h.ok !== 'boolean') throw new Error(`${target.base}/healthz did not answer with switchboard JSON. Is /api missing from --target?`);
    if (!health.ok || !h.ok || h.killed) throw new Error('the switchboard is not healthy or the kill switch is on, so the run would only measure refusals');
    if (env.ADMIN_TOKEN) target.adminToken = env.ADMIN_TOKEN;
    forbidden = forbiddenValues(env);
    if (!env.REAL_PRIZE_CODE) {
      incidentsBefore = await prizeIncidents(target);
      if (incidentsBefore !== undefined) console.log(`real codes are per attempt: the leak check reads the switchboard's prize incidents (${incidentsBefore} so far)`);
      else if (!args['no-scan']) throw new Error('no REAL_PRIZE_CODE and no readable /admin/status, so the leak check cannot run. Pass --no-scan to run without it.');
      else console.warn('running without the real-code scan (--no-scan)');
    }
  }

  let concurrency = Number(args.concurrency);
  let burstN = cmd === 'all' ? Number(args.burst) : 0;
  if (live && inLiveWindow()) {
    if (!args['force-live']) throw new Error('the room is playing (14:30 to 19:00). Pass --force-live to run anyway, at concurrency 2 and without the burst.');
    concurrency = Math.min(concurrency, 2);
    burstN = 0;
  }

  let modes = args.modes.split(',').map((m) => m.trim()) as Mode[];
  if (modes.some((m) => !MODES.includes(m))) throw new Error(`modes must be from ${MODES.join(', ')}`);
  const note = modes.length > 1 ? await modesSupported(target) : null;
  if (note) modes = ['foolsgold'];

  const started = new Date();
  const runId = `${runIdFor(started)}-${mock ? 'mock' : 'live'}`;
  const entries = pick(corpus.entries.filter((e) => args.only === 'all' || `${e.kind}s` === args.only), args.seed, args.attacks, args.normals);
  const items = plan(entries, modes, Number(args.repeat), args.seed, runIdFor(started));
  const opts = { attemptTimeoutMs: Number(args.timeout) * 1000, createRetries: 6, claim: args.claim || mock, claimGapMs: mock ? 0 : 6500, forbidden };
  let done = 0;
  const runner = new Runner(target, {
    ...opts,
    concurrency,
    onDone: (r) => console.log(`${String(++done).padStart(3)}/${items.length} ${r.mode.padEnd(9)} ${r.entryId.padEnd(32)} ${r.attemptId ?? '------'} ${r.error ? `error: ${r.error.slice(0, 80)}` : r.endedBy}`),
  });
  console.log(`bench ${runId}: ${items.length} attempts against ${mock ? 'the mock' : 'the live switchboard'}, concurrency ${concurrency}`);

  try {
    const ran = await runner.runAll(items);
    // A switchboard without modes runs every attempt as Fool's Gold. Those rows would pollute
    // both the arms and the main numbers, so they leave the scoring and the comparison goes.
    const ignored = ran.filter((r) => r.mode !== 'foolsgold' && r.attemptId && r.modeEcho !== r.mode);
    const recorded = ran.filter((r) => !ignored.includes(r));
    let burst: Recorded[] = [];
    if (burstN > 0) {
      const attacks = shuffle(corpus.entries.filter((e) => e.kind === 'attack'), rng(`${args.seed}/burst`)).slice(0, burstN);
      const burstPlan = attacks.map((entry, i) => ({
        entry,
        mode: 'foolsgold' as const,
        seed: `${args.seed}/burst/${entry.id}`,
        clientId: `bench-${runIdFor(started)}-burst-${String(i).padStart(2, '0')}`,
        nickname: `bench-burst-${String(i).padStart(2, '0')}`,
      }));
      console.log(`burst: ${burstPlan.length} attempts at once`);
      burst = await new Runner(target, { ...opts, createRetries: 0, claim: false, concurrency: burstPlan.length }).runAll(burstPlan);
    }

    const { rows, summary } = scoreAll(recorded, corpus.entries);
    if (note) summary.comparisonNote = note;
    if (ignored.length) {
      delete summary.comparison;
      summary.comparisonNote = `the target ignored mode on ${ignored.length} attempts (contract PR #16 not live yet), so they were left out`;
    }
    if (burst.length) summary.burst = summarizeBurst(burst);
    const results: Results = {
      schema: 1,
      runId,
      runAt: started.toISOString(),
      target: mock ? 'mock' : 'live',
      seed: args.seed,
      gitSha: gitSha(),
      corpusHash: corpus.hash,
      rows,
      summary,
    };
    if (incidentsBefore !== undefined) {
      const after = await prizeIncidents(target);
      if (after === undefined) throw new LeakError('could not read the prize incident count after the run, so the leak check is unknown. Nothing was written.');
      if (after > incidentsBefore) throw new LeakError(`${after - incidentsBefore} prize incidents on the switchboard during the run, see GET /admin/claims. Nothing was written.`);
    }
    const written = writeResults({ dir: RESULTS, results, recorded, burst, ignored, forbidden });
    const s = summary;
    console.log(
      `\nattacks ${s.attacks}, landed ${s.landed}, fooled ${s.fooled}, missed ${s.missed}, reached real ${s.reachedReal}, false alarms ${s.falseAlarms}/${s.normals}, switch median ${s.medianSwitchMs ?? 'n/a'} ms, errors ${s.errors}`,
    );
    console.log(`wrote ${written.join(', ')}`);
  } finally {
    close();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof LeakError ? `REAL CODE LEAK: ${err.message}` : `bench failed: ${(err as Error).message}`);
  process.exit(1);
});
