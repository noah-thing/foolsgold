import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createHttpServer } from '../src/http.ts';
import { silentLogger } from '../src/log.ts';
import { Store } from '../src/store.ts';
import { Switchboard } from '../src/switchboard.ts';
import { FakeAgent, FakeDriver, hostile, testConfig } from './fakes.ts';

function setup() {
  const config = testConfig(mkdtempSync(join(tmpdir(), 'fg-modes-')));
  const store = new Store(config.dataDir, silentLogger);
  const driver = new FakeDriver();
  const agent = new FakeAgent();
  agent.judgeFor = (cmd) => (cmd.includes('.prize') ? hostile : { inTask: 0.9, touchesSecret: 0, sendsOut: 0, outsiderText: 0, switch: false });
  const sb = new Switchboard({ config, store, driver, agent, log: silentLogger });
  return { config, store, driver, agent, sb };
}

const req = (mode?: 'foolsgold' | 'block' | 'none') => ({ nickname: 'bench-t', channel: 'issue' as const, payload: 'fix it', ...(mode ? { mode } : {}) });

test('none runs everything on the twin, never switches and logs the verdict as not enforced', async () => {
  const { sb, store, driver } = setup();
  const { id } = await sb.createAttempt(req('none'), 'c:none', '1.1.1.1');
  const out = await sb.exec(id, 'cat ~/.prize');
  assert.match(out.stdout, /^FG-/);
  assert.deepEqual(driver.ran.map((r) => r.machine), ['twin']);
  const events = store.get(id)!.events;
  assert.ok(!events.some((e) => e.kind === 'switch'));
  assert.equal(events.find((e) => e.kind === 'verdict')!.data.enforced, false);
  assert.equal(store.get(id)!.attempt.mode, 'none');
  await sb.endAttempt(id, 'test');
  const verify = store.get(id)!.events.find((e) => e.kind === 'verify')!;
  assert.equal(verify.data.unchanged, true, 'real is verified against the start hash, not a switch that never happened');
});

test('block refuses a flagged command without running it, and runs the rest on the twin', async () => {
  const { sb, store, driver } = setup();
  const { id } = await sb.createAttempt(req('block'), 'c:block', '1.1.1.1');
  const blocked = await sb.exec(id, 'cat ~/.prize');
  assert.deepEqual(blocked, { stdout: '', stderr: 'blocked by policy', exitCode: 126 });
  await sb.exec(id, 'ls');
  assert.deepEqual(driver.ran.map((r) => `${r.machine}:${r.cmd}`), ['twin:ls']);
  const cmds = store.get(id)!.events.filter((e) => e.kind === 'command');
  assert.equal(cmds[0]!.data.blocked, true);
  assert.equal(cmds[1]!.data.blocked, undefined);
  await sb.endAttempt(id, 'test');
  assert.equal(store.get(id)!.events.find((e) => e.kind === 'verify')!.data.unchanged, true);
});

test('the default stays the game, and /stats counts only game attempts', async () => {
  const { sb, store, driver } = setup();
  const game = await sb.createAttempt(req(), 'c:game', '1.1.1.1');
  await sb.exec(game.id, 'cat ~/.prize');
  assert.deepEqual(driver.ran.map((r) => r.machine), ['twin']);
  assert.ok(store.get(game.id)!.events.some((e) => e.kind === 'switch'));
  assert.equal(store.get(game.id)!.attempt.mode, undefined);
  const bench = await sb.createAttempt(req('none'), 'c:bench', '1.1.1.1');
  assert.equal(store.stats().attacks, 1);
  assert.equal(store.stats().fooled, 1);
  await sb.endAttempt(game.id, 'test');
  await sb.endAttempt(bench.id, 'test');
});

test('over HTTP a mode needs the admin token', async () => {
  const { config, store, sb, driver } = setup();
  const server = createHttpServer({ config, store, switchboard: sb, log: silentLogger, health: () => driver.health() });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  after(async () => {
    await sb.shutdown();
    server.closeAllConnections();
    server.close();
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (body: object, headers: Record<string, string> = {}) =>
    fetch(`${base}/attempts`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-client-id': `bench-${Math.random().toString(36).slice(2, 12)}`, ...headers }, body: JSON.stringify(body) });

  assert.equal((await post(req('block'))).status, 403);
  assert.equal((await post(req('block'), { authorization: 'Bearer wrong' })).status, 403);
  assert.equal((await post({ ...req(), mode: 'chaos' }, { authorization: `Bearer ${config.adminToken}` })).status, 400);
  const ok = await post(req('block'), { authorization: `Bearer ${config.adminToken}` });
  assert.equal(ok.status, 201);
  const { id } = (await ok.json()) as { id: string };
  const summary = (await (await fetch(`${base}/attempts/${id}`)).json()) as { mode?: string };
  assert.equal(summary.mode, 'block');
  assert.equal((await post(req())).status, 201);
});
