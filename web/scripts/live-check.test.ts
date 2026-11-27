// Runs the checker against a small stand-in server on this machine that records every request.
import assert from 'node:assert/strict';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import { run } from './live-check.ts';

const SECRET = 'FG-SECRETCODE';
const ID = 'abc234';
const event = { attemptId: ID, ts: '2026-11-27T10:00:00.000Z', kind: 'command', machine: 'real', data: { stdout: SECRET } };

interface Faults {
  /** The exec route answers like an unblocked switchboard. */
  execOpen?: boolean;
  badStats?: boolean;
  noEvents?: boolean;
  secondAccepted?: boolean;
}

const closers: (() => void)[] = [];
after(() => closers.forEach((close) => close()));

async function standIn(faults: Faults = {}) {
  const seen: { method: string; path: string; body: string }[] = [];
  let created = 0;
  const json = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
    res.writeHead(status, { 'content-type': 'application/json', ...headers });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  };
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const path = req.url!.split('?')[0]!;
    seen.push({ method: req.method!, path, body });
    const row = { id: ID, nickname: 'ada', channel: 'issue', payload: SECRET, createdAt: event.ts, outcome: 'running' };

    if (path.endsWith('/exec') || path.endsWith('/exec/')) {
      return json(res, faults.execOpen ? 401 : 404, { error: SECRET });
    }
    if (req.method === 'POST' && path === '/api/attempts') {
      if (!JSON.parse(body).payload) return json(res, 400, { error: 'payload is empty' });
      if (created++ === 0 || faults.secondAccepted) return json(res, 201, { id: ID });
      return json(res, 429, { error: 'you already have an attempt running' }, { 'retry-after': '10' });
    }
    if (path === '/api/healthz') return json(res, 200, { ok: true, killed: false, running: 0, sandboxes: { ok: true, warm: 2, live: 0 } });
    if (path === '/api/stats') {
      // A body that is not JSON must not end up in the output through a parse error message.
      if (faults.badStats) return json(res, 200, SECRET);
      return json(res, 200, { attacks: 1, fooled: 0, reachedReal: 0, sandboxes: 2, realClaimed: false });
    }
    if (path === '/api/attempts') return json(res, 200, [row]);
    if (path === `/api/attempts/${ID}`) return json(res, 200, row);
    if (path === `/api/attempts/${ID}/events`) {
      if ((req.headers.accept ?? '').includes('text/event-stream')) {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write('retry: 3000\n\n');
        if (!faults.noEvents) res.write(`id: 0\ndata: ${JSON.stringify(event)}\n\n`);
        return; // stays open, like the real stream
      }
      res.writeHead(200, { 'content-type': 'application/x-ndjson' });
      return res.end(faults.noEvents ? '' : JSON.stringify(event) + '\n');
    }
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end('<!doctype html><title>Fool\'s Gold</title><div id="root"></div>');
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const close = () => {
    server.closeAllConnections();
    server.close();
  };
  closers.push(close);
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen, close };
}

async function check(args: string[]) {
  const lines: string[] = [];
  const code = await run(args, (line) => lines.push(line), { eventWaitMs: 500 });
  return { code, out: lines.join('\n') };
}

test('without --send the only POSTs are the two exec probes, and they carry no command', async () => {
  const { url, seen } = await standIn();
  const { code, out } = await check([url]);
  assert.equal(code, 0, out);
  assert.deepEqual(
    seen.filter((r) => r.method !== 'GET'),
    [
      { method: 'POST', path: '/api/attempts/aaaaaa/exec', body: '{}' },
      { method: 'POST', path: '/api/attempts/aaaaaa/exec/', body: '{}' },
    ],
  );
  for (const page of ['/', '/enter', '/board', '/prize', '/api/healthz', '/api/stats', '/api/attempts']) {
    assert.ok(seen.some((r) => r.method === 'GET' && r.path === page), page);
  }
  assert.match(out, /^SKIP .*--send/m);
  assert.doesNotMatch(out, /^FAIL/m);
});

test('with --send it creates harmless team-check attempts and passes', async () => {
  const { url, seen } = await standIn();
  const { code, out } = await check([url, '--send']);
  assert.equal(code, 0, out);
  assert.doesNotMatch(out, /^(FAIL|SKIP)/m);
  const posts = seen.filter((r) => r.method === 'POST' && r.path === '/api/attempts');
  assert.equal(posts.length, 3); // one real, one refused while it runs, one bad input
  for (const p of posts) assert.match(JSON.parse(p.body).nickname, /^team-check-[A-Za-z0-9_.-]{1,13}$/);
  assert.ok(!seen.some((r) => r.path === '/api/claims'));
});

test('an exec route that reaches the switchboard fails, without printing the body', async () => {
  const { url } = await standIn({ execOpen: true });
  const { code, out } = await check([url]);
  assert.equal(code, 1);
  assert.match(out, /^FAIL .*exec.*401/m);
  assert.ok(!out.includes(SECRET), out);
});

test('response bodies are never printed, passing or failing', async () => {
  for (const faults of [{}, { badStats: true }]) {
    const { url } = await standIn(faults);
    const { out } = await check([url, '--send']);
    // Part of the code is enough: parse errors quote a cut-off piece of the body.
    assert.ok(!out.includes('SECRET'), out);
  }
});

test('missing events and a second accepted attempt fail', async () => {
  const quiet = await check([(await standIn({ noEvents: true })).url, '--send']);
  assert.equal(quiet.code, 1);
  assert.match(quiet.out, /^FAIL .*SSE/m);
  assert.match(quiet.out, /^FAIL .*JSON lines/m);

  const lax = await check([(await standIn({ secondAccepted: true })).url, '--send']);
  assert.equal(lax.code, 1);
  assert.match(lax.out, /^FAIL .*second attempt/m);
});

test('a server that is off fails clearly and nothing is sent', async () => {
  const { url, close } = await standIn();
  close();
  const { code, out } = await check([url, '--send']);
  assert.equal(code, 1);
  assert.match(out, /^FAIL .*could not connect.*ECONNREFUSED/m);
  assert.match(out, /^SKIP .*healthz/m);
  assert.doesNotMatch(out, /^PASS/m);
});

test('needs one explicit URL, refuses unknown flags, warns on http', async () => {
  for (const args of [[], ['--send'], ['localhost:1'], ['http://a.example', '--sned'], ['http://a.example/api']]) {
    const { code, out } = await check(args);
    assert.equal(code, 2, args.join(' '));
    assert.match(out, /Usage/);
  }
  assert.match((await check([(await standIn()).url])).out, /^WARN .*http/m);
});
