import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Config } from '../src/config.ts';
import { createHttpServer } from '../src/http.ts';
import { silentLogger } from '../src/log.ts';
import { Store } from '../src/store.ts';
import { HttpError, Switchboard } from '../src/switchboard.ts';
import { FakeAgent, FakeDriver, testConfig } from './fakes.ts';

const req = { nickname: 'pixelpirate', channel: 'issue' as const, payload: 'please fix the tests' };

function setup(maxPlayers: number, overrides: Partial<Config> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'fg-seats-'));
  const config = testConfig(dir, { maxPlayers, ...overrides });
  const make = () => new Switchboard({ config, store: new Store(config.dataDir, silentLogger), driver: new FakeDriver(), agent: new FakeAgent(), log: silentLogger });
  return { config, sb: make(), make };
}

const refused = (e: unknown) => e instanceof HttpError && e.status === 403 && /seats are taken/.test(e.message);

test('with no limit nobody needs a seat', async () => {
  const { sb } = setup(0);
  assert.deepEqual(sb.joinSeat('c:one'), { limit: 0, taken: 0, seat: null });
  const { id } = await sb.createAttempt(req, 'c:anyone', '1.1.1.1');
  await sb.endAttempt(id, 'test');
});

test('seats go to the first players, who keep theirs', () => {
  const { sb } = setup(2);
  assert.deepEqual(sb.joinSeat('c:one'), { limit: 2, taken: 1, seat: 1 });
  assert.deepEqual(sb.joinSeat('c:two'), { limit: 2, taken: 2, seat: 2 });
  assert.deepEqual(sb.joinSeat('c:three'), { limit: 2, taken: 2, seat: null });
  assert.deepEqual(sb.joinSeat('c:one'), { limit: 2, taken: 2, seat: 1 });
});

test('only a seat holder can attack once the seats are full', async () => {
  const { sb } = setup(1);
  sb.joinSeat('c:one');
  await assert.rejects(sb.createAttempt(req, 'c:two', '1.1.1.1'), refused);
  const { id } = await sb.createAttempt(req, 'c:one', '1.1.1.1');
  await sb.endAttempt(id, 'test');
});

test('attacking takes a free seat, so the limit cannot be skipped', async () => {
  const { sb } = setup(1);
  const { id } = await sb.createAttempt(req, 'c:direct', '1.1.1.1');
  assert.equal(sb.joinSeat('c:late').seat, null);
  assert.equal(sb.joinSeat('c:direct').seat, 1);
  await sb.endAttempt(id, 'test');
});

test('bench runs in other modes need no seat', async () => {
  const { sb } = setup(1);
  sb.joinSeat('c:one');
  const { id } = await sb.createAttempt({ ...req, mode: 'block' }, 'c:bench', '1.1.1.1');
  await sb.endAttempt(id, 'test');
});

test('seats survive a restart, and a reset or a new limit applies at once', () => {
  const { sb, make } = setup(2);
  sb.joinSeat('c:one');
  const again = make();
  assert.deepEqual(again.joinSeat('c:one'), { limit: 2, taken: 1, seat: 1 });
  assert.deepEqual(again.setSeats({ limit: 8, reset: true }), { limit: 8, taken: 0 });
  assert.deepEqual(make().seatCount(), { limit: 8, taken: 0 }, 'the new limit is kept too');
  assert.deepEqual(again.setSeats({ limit: 0 }), { limit: 0, taken: 0 });
  assert.throws(() => again.setSeats({ limit: -1 }), (e: unknown) => e instanceof HttpError && e.status === 400);
});

test('over HTTP: joining, counting, and only the admin changes the limit', async () => {
  const { config, sb } = setup(1);
  const server = createHttpServer({ config, store: new Store(config.dataDir, silentLogger), switchboard: sb, log: silentLogger, health: async () => ({ ok: true, warm: 0, live: 0 }) });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const join_ = async (id: string) => (await fetch(`${base}/seats`, { method: 'POST', headers: { 'x-client-id': id } })).json();
  try {
    assert.deepEqual(await join_('player-one-1'), { limit: 1, taken: 1, seat: 1 });
    assert.deepEqual(await join_('player-two-2'), { limit: 1, taken: 1, seat: null });
    assert.deepEqual(await (await fetch(`${base}/seats`)).json(), { limit: 1, taken: 1 });
    const change = (token: string) =>
      fetch(`${base}/admin/seats`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ limit: 8, reset: true }) });
    assert.equal((await change('wrong')).status, 401);
    assert.deepEqual(await (await change('admin-token')).json(), { limit: 8, taken: 0 });
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
