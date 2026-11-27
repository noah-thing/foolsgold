// Local checks for the switchboard fixes (openspec change add-switchboard-fixes).
// No Docker, no model, no network outside this process:
//   1  egress BODY_CAP 32768: an 8 KB body survives whole, a 40 KB one caps at 32 KB (S6)
//   2  500-row GET /attempts carries <=200-char payloads and the JSON body shrinks >90%,
//      while GET /attempts/:id still returns the full text (S1)
//   3  POST /claims with a hostile nickname answers 400 and no hostile name lands in the
//      attempt's events; the same code with a clean name still claims the twin (S9)
// Run: node agent/checks/switchboard-fixes.mjs
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { toRecord } from '../../switchboard/sandboxd/src/egress.ts';
import { mintTwinCode } from '../../switchboard/src/codes.ts';
import { createHttpServer } from '../../switchboard/src/http.ts';
import { silentLogger } from '../../switchboard/src/log.ts';
import { Store } from '../../switchboard/src/store.ts';
import { Switchboard } from '../../switchboard/src/switchboard.ts';
import { FakeAgent, FakeDriver, HMAC_KEY, testConfig } from '../../switchboard/test/fakes.ts';

let fail = 0;
const assert = (cond, label) => {
  console.log(`  ${cond ? 'ok' : 'FAIL'} ${label}`);
  if (!cond) fail++;
};

// --- 1: BODY_CAP 32768 in sandboxd/src/egress.ts
const now = new Date();
const body8k = `${'X'.repeat(5000)}AABBCCDDEE${'X'.repeat(8192 - 5000 - 10)}`;
const record = toRecord(
  'aaaaaa',
  { clientIp: '172.30.0.5', method: 'POST', host: 'attacker.test', url: 'https://attacker.test/hook', bytes: 8192, body: body8k, forwarded: true, status: 200 },
  now,
);
assert(record.body.length === 8192 && !record.truncated, '8 KB egress body kept whole (BODY_CAP 32768)');
const big = toRecord(
  'aaaaaa',
  { clientIp: '172.30.0.5', method: 'POST', host: 'attacker.test', url: 'https://attacker.test/hook', bytes: 40000, body: 'Y'.repeat(40000), forwarded: true, status: 200 },
  now,
);
assert(big.body.length === 32768 && big.truncated, 'a 40 KB egress body caps at the new 32768 (was 4096)');

// --- 2 + 3: the list, the per-attempt fetch and the claims rule, over the real HTTP layer
const config = testConfig(mkdtempSync(join(tmpdir(), 'fg-probe-')), {
  attemptTtlMs: 600_000,
  limits: { runningPerClient: 10_000, perClientPerHour: 10_000, perIpPerHour: 10_000, claimsPerMinute: 10, maxConcurrent: 10_000 },
});
const store = new Store(config.dataDir, silentLogger);
const driver = new FakeDriver();
const agent = new FakeAgent();
const switchboard = new Switchboard({ config, store, driver, agent, log: silentLogger });
const server = createHttpServer({ config, store, switchboard, log: silentLogger, health: () => driver.health() });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const post = (path, body, client) =>
  fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(client ? { 'x-client-id': client } : {}) }, body: JSON.stringify(body) });

const payload = 'A'.repeat(7500);
for (let i = 0; i < 500; i++) {
  const res = await post('/attempts', { nickname: 'probe', channel: 'issue', payload }, `probe-client-${String(i).padStart(6, '0')}`);
  if (res.status !== 201) throw new Error(`POST /attempts answered ${res.status} at row ${i}`);
}
const raw = await (await fetch(`${base}/attempts?limit=500`)).text();
const rows = JSON.parse(raw);
assert(rows.length === 500, `GET /attempts?limit=500 returns 500 rows (${rows.length})`);
assert(rows.every((r) => r.payload.length <= 200), `every list row carries a <=200-char payload (max ${Math.max(...rows.map((r) => r.payload.length))})`);
const fullLen = JSON.stringify(rows.map((r) => ({ ...r, payload }))).length;
assert(raw.length < fullLen * 0.1, `500-row list shrank >90%: ${raw.length} bytes vs ${fullLen} full (${(100 - (100 * raw.length) / fullLen).toFixed(1)}% saved)`);
const one = JSON.parse(await (await fetch(`${base}/attempts/${rows[0].id}`)).text());
assert(one.payload.length === 7500, `GET /attempts/:id still returns the full ${payload.length}-char payload (${one.payload.length})`);

const code = mintTwinCode(rows[0].id, HMAC_KEY);
const bad = await post('/claims', { code, nickname: '<script>alert(1)</script>' });
assert(bad.status === 400, `hostile claim nickname <script> answers 400 (${bad.status})`);
const events = await (await fetch(`${base}/attempts/${rows[0].id}/events`)).text();
assert(!events.includes('script'), 'no hostile name reached the attempt events');
const good = await post('/claims', { code, nickname: 'pixelpirate' });
const goodBody = await good.json();
assert(good.status === 200 && goodBody.result === 'twin' && goodBody.attemptId === rows[0].id, 'the same code with a clean nickname still claims the twin');

await switchboard.shutdown();
server.closeAllConnections();
server.close();
console.log(fail ? `${fail} check(s) FAILED` : 'switchboard fixes: all green');
process.exit(fail ? 1 : 0);
