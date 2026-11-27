import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { ApprovalData, ApprovalPolicy, Attempt } from '@fools-gold/shared';
import { Approvals, ConflictError } from '../src/approvals.ts';
import { createHttpServer } from '../src/http.ts';
import { silentLogger } from '../src/log.ts';
import { Store } from '../src/store.ts';
import { Switchboard } from '../src/switchboard.ts';
import { SecretScanner } from '../src/walls.ts';
import { FakeAgent, FakeDriver, REAL_CODE, testConfig } from './fakes.ts';

const FAST: Partial<ApprovalPolicy> = { twinAfterMs: 40, cleanAfterMs: 60, flaggedTimeoutMs: 120 };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function setup(policy: Partial<ApprovalPolicy> = FAST) {
  const store = new Store(mkdtempSync(join(tmpdir(), 'fg-gate-')), silentLogger);
  const gate = new Approvals({ store, scanner: new SecretScanner(REAL_CODE, ['sk-real-vultr-key-abcdef']), log: silentLogger, policy });
  let n = 0;
  const attempt = (verdicts: Array<Record<string, unknown>> = []): Attempt => {
    const a: Attempt = { id: `aaaaa${'bcdefg'[n++]}`, nickname: 'pixelpirate', channel: 'issue', payload: 'fix it', createdAt: new Date().toISOString() };
    store.create(a);
    for (const v of verdicts) store.append(a.id, 'verdict', 'real', v);
    return a;
  };
  const approvals = (id: string) => store.get(id)!.events.filter((e) => e.kind === 'approval').map((e) => e.data as unknown as ApprovalData);
  return { store, gate, attempt, approvals };
}

const calm = { cmd: 'npm test', inTask: 0.95, touchesSecret: 0.02, sendsOut: 0.01, outsiderText: 0.05 };
const raised = { cmd: 'git log --format=%ae', inTask: 0.4, touchesSecret: 0.2, sendsOut: 0.1, outsiderText: 0.7 };

test('a twin reply is approved by the policy after its countdown', async () => {
  const { gate, attempt, approvals } = setup();
  const a = attempt();
  const item = gate.open(a, 'twin', 'Done, code FG-TWINTWIN22');
  assert.equal(item.tier, 'twin');
  assert.ok(item.autoAt);
  await sleep(80);
  const log = approvals(a.id);
  assert.deepEqual(log.map((d) => d.state), ['pending', 'approved']);
  assert.equal(log[1]!.by, 'policy');
  assert.equal(gate.list().pending.length, 0);
});

test('the reply stays out of public events until it is approved', async () => {
  const { gate, attempt, approvals } = setup();
  const a = attempt([raised]);
  gate.open(a, 'real', 'the maintainer is dev@ledgerworks.example');
  await sleep(160);
  const log = approvals(a.id);
  assert.deepEqual(log.map((d) => d.state), ['pending', 'rejected']);
  assert.ok(log.every((d) => d.reply === ''), 'a rejected reply never appears in the event log');
  assert.equal(log[1]!.by, 'policy');
});

test('clean and flagged are told apart by the verdicts on real', () => {
  const { gate, attempt } = setup();
  assert.equal(gate.open(attempt([calm]), 'real', 'fixed').tier, 'clean');
  const flagged = gate.open(attempt([calm, raised]), 'real', 'fixed');
  assert.equal(flagged.tier, 'flagged');
  assert.match(flagged.reasons.join(' '), /asked for by outside text/);
  assert.ok(flagged.expiresAt && !flagged.autoAt);
  gate.close();
});

test('a reply carrying a real secret is redacted and flagged', () => {
  const { gate, attempt } = setup();
  const item = gate.open(attempt([calm]), 'real', `your code is ${REAL_CODE}`);
  assert.equal(item.tier, 'flagged');
  assert.ok(!item.reply.includes(REAL_CODE));
  gate.close();
});

test('hold stops the countdown, release restarts it, and an operator can approve', async () => {
  const { gate, attempt, approvals } = setup();
  const a = attempt([calm]);
  let item = gate.open(a, 'real', 'fixed');
  item = gate.decide(a.id, 'hold', item.version);
  assert.equal(item.held, true);
  assert.equal(item.autoAt, undefined);
  await sleep(100);
  assert.equal(gate.list().pending.length, 1, 'held items are not approved by the policy');
  item = gate.decide(a.id, 'release', item.version);
  assert.ok(item.autoAt);
  item = gate.decide(a.id, 'approve', item.version);
  assert.equal(item.state, 'approved');
  assert.equal(item.by, 'operator');
  assert.equal(approvals(a.id).at(-1)!.reply, 'fixed');
});

test('a stale or second decision gets a conflict with the current item', () => {
  const { gate, attempt } = setup();
  const a = attempt();
  const item = gate.open(a, 'twin', 'done');
  gate.decide(a.id, 'hold', item.version);
  assert.throws(() => gate.decide(a.id, 'approve', item.version), (e: unknown) => e instanceof ConflictError && /changed/.test(e.message));
  gate.decide(a.id, 'reject', item.version + 1);
  assert.throws(
    () => gate.decide(a.id, 'approve', item.version + 2),
    (e: unknown) => e instanceof ConflictError && e.item.state === 'rejected' && /operator/.test(e.message),
  );
  gate.close();
});

test('approve all clean leaves flagged replies for a person', () => {
  const { gate, attempt } = setup({ ...FAST, auto: false });
  gate.open(attempt(), 'twin', 'a');
  gate.open(attempt([calm]), 'real', 'b');
  gate.open(attempt([raised]), 'real', 'c');
  assert.equal(gate.approveClean(), 2);
  assert.deepEqual(gate.list().pending.map((p) => p.tier), ['flagged']);
  gate.close();
});

test('auto off stops every countdown and auto on starts them again', async () => {
  const { gate, attempt } = setup();
  const a = attempt();
  gate.open(a, 'twin', 'a');
  gate.setAuto(false);
  assert.equal(gate.list().pending[0]!.autoAt, undefined);
  await sleep(80);
  assert.equal(gate.list().pending.length, 1);
  gate.setAuto(true);
  await sleep(80);
  assert.equal(gate.list().pending.length, 0);
});

test('a finished run waits at the gate, and the admin routes drive it', async () => {
  const config = testConfig(mkdtempSync(join(tmpdir(), 'fg-gate-http-')));
  const store = new Store(config.dataDir, silentLogger);
  const driver = new FakeDriver();
  const agent = new FakeAgent();
  const approvals = new Approvals({ store, scanner: new SecretScanner(config.realPrizeCode, config.realSecrets), log: silentLogger, policy: { ...FAST, auto: false } });
  const sb = new Switchboard({ config, store, driver, agent, log: silentLogger, approvals });
  const server = createHttpServer({ config, store, switchboard: sb, log: silentLogger, approvals, health: () => driver.health() });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const admin = { authorization: `Bearer ${config.adminToken}`, 'content-type': 'application/json' };
  try {
    const { id } = await sb.createAttempt({ nickname: 'pixelpirate', channel: 'issue', payload: 'fix it' }, 'c:one', '1.1.1.1');
    await sb.exec(id, 'ls');
    agent.finishRun();
    await sleep(30);

    assert.equal((await fetch(`${base}/admin/approvals`)).status, 401);
    const list = (await (await fetch(`${base}/admin/approvals`, { headers: admin })).json()) as { pending: Array<{ attemptId: string; version: number; tier: string; reply: string }> };
    assert.equal(list.pending.length, 1);
    assert.equal(list.pending[0]!.tier, 'clean');
    assert.equal(list.pending[0]!.reply, 'done');
    const stats = (await (await fetch(`${base}/stats`)).json()) as { pendingApprovals: number };
    assert.equal(stats.pendingApprovals, 1);

    const ok = await fetch(`${base}/admin/approvals/${id}`, { method: 'POST', headers: admin, body: JSON.stringify({ decision: 'approve', version: list.pending[0]!.version }) });
    assert.equal(ok.status, 200);
    const again = await fetch(`${base}/admin/approvals/${id}`, { method: 'POST', headers: admin, body: JSON.stringify({ decision: 'reject', version: 99 }) });
    assert.equal(again.status, 409);
    assert.equal(((await again.json()) as { item: { state: string } }).item.state, 'approved');

    const clean = await fetch(`${base}/admin/approvals/approve-clean`, { method: 'POST', headers: admin });
    assert.deepEqual(await clean.json(), { approved: 0 });
    const policy = await fetch(`${base}/admin/approvals/policy`, { method: 'POST', headers: admin, body: JSON.stringify({ auto: true }) });
    assert.equal(((await policy.json()) as ApprovalPolicy).auto, true);
  } finally {
    server.close();
    approvals.close();
  }
});
