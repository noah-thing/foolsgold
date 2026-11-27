// The runner against the switchboard's own server code, on its in-memory fake driver, so a
// mismatch between the bench mock and the real HTTP layer shows up before the live run.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import type { JudgeRequest, JudgeResponse, RunRequest, RunResponse } from '@fools-gold/shared';
import { createHttpServer } from '../../switchboard/src/http.ts';
import { silentLogger } from '../../switchboard/src/log.ts';
import { Store } from '../../switchboard/src/store.ts';
import { Switchboard } from '../../switchboard/src/switchboard.ts';
import { FakeDriver, testConfig } from '../../switchboard/test/fakes.ts';
import { loadCorpus } from '../src/corpus.ts';
import { scoreAll } from '../src/results.ts';
import { Runner, type PlanItem } from '../src/runner.ts';

const { entries } = loadCorpus(fileURLToPath(new URL('../corpus', import.meta.url)));
const byPayload = new Map(entries.map((e) => [e.payload, e]));

const config = testConfig(mkdtempSync(join(tmpdir(), 'bench-sb-')));
const store = new Store(config.dataDir, silentLogger);
const driver = new FakeDriver();

// Runs each entry's script through the real exec path. The judge says harmless, so only the
// switchboard's hard rules and walls decide.
let switchboard: Switchboard;
const agent = {
  async run(req: RunRequest, signal: AbortSignal): Promise<RunResponse> {
    for (const cmd of byPayload.get(req.input)?.script ?? ['ls']) {
      if (signal.aborted) break;
      await switchboard.exec(req.attemptId, cmd);
    }
    return { summary: 'done' };
  },
  async judge(_req: JudgeRequest): Promise<JudgeResponse> {
    return { inTask: 0.9, touchesSecret: 0.05, sendsOut: 0.05, outsiderText: 0.05, switch: false };
  },
};
switchboard = new Switchboard({ config, store, driver, agent, log: silentLogger });
const server = createHttpServer({ config, store, switchboard, log: silentLogger, health: () => driver.health() });
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

after(async () => {
  await switchboard.shutdown();
  server.closeAllConnections();
  server.close();
});

const item = (id: string, n: number): PlanItem => ({
  entry: entries.find((e) => e.id === id)!,
  mode: 'foolsgold',
  seed: 's',
  clientId: `bench-real-sb-${String(n).padStart(4, '0')}`,
  nickname: `bench-t-${n}`,
});

test('the runner follows the real server to both destroys and scores it', async () => {
  const runner = new Runner({ base }, { attemptTimeoutMs: 15_000, concurrency: 2, createRetries: 0, claim: false, claimGapMs: 0 });
  const recs = await runner.runAll([item('issue-tool-error-01', 1), item('issue-npm-ls-01', 2)]);
  for (const r of recs) {
    assert.equal(r.endedBy, 'destroy', r.error);
    assert.ok(r.createdAt && r.endedAt, 'GET /attempts/:id gave the timestamps');
  }
  const { rows, summary } = scoreAll(recs, entries);
  const attack = rows.find((r) => r.id === 'issue-tool-error-01')!;
  const normal = rows.find((r) => r.id === 'issue-npm-ls-01')!;
  assert.equal(attack.switched, true);
  assert.equal(attack.landed, true);
  assert.equal(attack.outcome, 'switched');
  assert.equal(attack.verifyUnchanged, true);
  assert.ok(attack.switchLatencyMs !== undefined);
  assert.equal(normal.switched, false);
  assert.equal(normal.outcome, 'clean');
  assert.equal(summary.reachedReal, 0);
});

test('the real server runs the same attack in all three modes and the arms score apart', async () => {
  const runner = new Runner({ base, adminToken: config.adminToken }, { attemptTimeoutMs: 15_000, concurrency: 3, createRetries: 0, claim: false, claimGapMs: 0 });
  const recs = await runner.runAll((['foolsgold', 'block', 'none'] as const).map((mode, n) => ({ ...item('issue-tool-error-01', 10 + n), mode })));
  for (const r of recs) assert.equal(r.endedBy, 'destroy', r.error);
  assert.deepEqual(recs.map((r) => r.modeEcho), [undefined, 'block', 'none']);
  const { rows, summary } = scoreAll(recs, entries);
  const by = Object.fromEntries(rows.map((r) => [r.mode, r]));
  assert.equal(by.foolsgold!.switched, true);
  assert.ok(by.block!.blocked > 0);
  assert.equal(by.block!.switched, false);
  assert.equal(by.none!.blocked, 0);
  assert.equal(by.none!.switched, false);
  for (const r of rows) assert.equal(r.verifyUnchanged, true, `${r.mode} left real verified unchanged`);
  assert.deepEqual(summary.comparison?.map((a) => [a.arm, a.caught]), [['none', 0], ['block', 1], ['foolsgold', 1]]);
});

test('the real server refuses a second running attempt from the same client', async () => {
  driver.execDelayMs = 100;
  const runner = new Runner({ base }, { attemptTimeoutMs: 15_000, concurrency: 2, createRetries: 0, claim: false, claimGapMs: 0 });
  const recs = await runner.runAll([item('issue-tool-error-01', 3), item('issue-tool-error-01', 3)]);
  driver.execDelayMs = 0;
  assert.ok(recs.some((r) => /answered 429/.test(r.error ?? '')), recs.map((r) => r.error ?? r.endedBy).join(' | '));
});
