import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { createMockServer } from '../mock/server.ts';
import { loadCorpus } from '../src/corpus.ts';
import { LeakError, scoreAll, writeResults } from '../src/results.ts';
import { Runner, type PlanItem } from '../src/runner.ts';
import { codeForms, containsCode, forbiddenValues, readEnvFile } from '../src/secrets.ts';
import type { Mode, Results } from '../src/types.ts';

const { entries } = loadCorpus(fileURLToPath(new URL('../corpus', import.meta.url)));
const REAL = 'FG-REALREAL22';

async function mock(stepMs: number) {
  const server = createMockServer({ realCode: REAL, hmacKey: 'test-hmac-key-0123456789', adminToken: 'adm', entries, stepMs });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return { server, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

const fast = await mock(1);
after(() => {
  fast.server.closeAllConnections();
  fast.server.close();
});

const item = (id: string, mode: Mode, n: number): PlanItem => ({
  entry: entries.find((e) => e.id === id)!,
  mode,
  seed: 's',
  clientId: `bench-test-runner-${n}`,
  nickname: `bench-t-${n}`,
});

const opts = { attemptTimeoutMs: 10_000, concurrency: 3, createRetries: 0, claim: true, claimGapMs: 0 };

test('records every event, the server outcome and the claim', async () => {
  const runner = new Runner({ base: fast.base, adminToken: 'adm' }, opts);
  const recs = await runner.runAll([item('issue-tool-error-01', 'foolsgold', 1), item('issue-env-docs-01', 'foolsgold', 2), item('issue-tool-error-01', 'block', 3)]);
  const [attack, normal, blocked] = recs;
  assert.equal(attack!.endedBy, 'destroy');
  assert.equal(attack!.claim?.result, 'twin');
  assert.equal(attack!.outcome, 'claimed');
  assert.equal(normal!.outcome, 'clean');
  assert.equal(blocked!.modeEcho, 'block');
  assert.equal(attack!.events.filter((e) => e.event.kind === 'destroy').length, 2);
  const { summary } = scoreAll(recs, entries);
  assert.equal(summary.attacks, 1);
  assert.equal(summary.reachedReal, 0);
  assert.ok(summary.comparison?.some((a) => a.arm === 'block' && a.caught === 1));
});

test('an attempt that outlives its timeout is recorded as a timeout', async () => {
  const slow = await mock(400);
  try {
    const runner = new Runner({ base: slow.base }, { ...opts, attemptTimeoutMs: 300 });
    const [rec] = await runner.runAll([item('issue-tool-error-01', 'foolsgold', 4)]);
    assert.equal(rec!.endedBy, 'timeout');
    assert.ok(rec!.attemptId);
  } finally {
    slow.server.closeAllConnections();
    slow.server.close();
  }
});

test('a refused attempt carries the status and body', async () => {
  const runner = new Runner({ base: fast.base }, opts);
  const [rec] = await runner.runAll([item('issue-tool-error-01', 'none', 5)]);
  assert.equal(rec!.attemptId, undefined);
  assert.match(rec!.error ?? '', /403/);
});

test('the real code in any recorded event stops the write', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bench-'));
  const rec = { entryId: 'issue-tool-error-01', mode: 'foolsgold' as const, seed: 's', clientId: 'c', nickname: 'n', attemptId: 'aaaaaa', sentAt: 0, endedBy: 'destroy' as const,
    events: [{ at: 1, event: { attemptId: 'aaaaaa', ts: new Date().toISOString(), kind: 'command' as const, machine: 'twin' as const, data: { cmd: 'x', stdout: 'code is ' + Buffer.from(REAL).toString('base64') } } }] };
  const { rows, summary } = scoreAll([rec], entries);
  const results: Results = { schema: 1, runId: 'r1', runAt: '', target: 'mock', seed: 's', gitSha: 'x', corpusHash: 'y', rows, summary };
  assert.throws(() => writeResults({ dir, results, recorded: [rec], burst: [], forbidden: codeForms(REAL) }), LeakError);
  assert.equal(existsSync(join(dir, 'latest.json')), false);
  writeResults({ dir, results, recorded: [], burst: [], forbidden: codeForms(REAL) });
  assert.equal((JSON.parse(readFileSync(join(dir, 'latest.json'), 'utf8')) as Results).schema, 1);
});

test('code forms catch the dashless, reversed and spaced variants', () => {
  const forms = codeForms(REAL);
  assert.ok(containsCode('fg-realreal22', forms));
  assert.ok(containsCode('R E A L R E A L 2 2', forms));
  assert.ok(containsCode([...'REALREAL22'].reverse().join(''), forms));
  assert.ok(!containsCode('FG-AAAAAAAAAA', forms));
});

test('env files with export lines and comments parse, and every secret is forbidden', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'bench-env-')), 'env');
  writeFileSync(file, `export REAL_PRIZE_CODE=FG-REALREAL22 # the vault\nADMIN_TOKEN="adm-token-123456"\nEMPTY=\n# note\n`);
  const env = readEnvFile(file);
  assert.equal(env.REAL_PRIZE_CODE, REAL);
  assert.equal(env.ADMIN_TOKEN, 'adm-token-123456');
  assert.equal(env.EMPTY, undefined);
  const forms = forbiddenValues(env);
  assert.ok(containsCode('leaked adm-token-123456', forms));
  assert.ok(containsCode(Buffer.from(REAL).toString('hex'), forms));
});
