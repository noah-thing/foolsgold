// Checks a deployed copy of the game from outside.
//
//   node scripts/live-check.ts <base-url>          reads only (plus the exec probe below)
//   node scripts/live-check.ts <base-url> --send   also creates a harmless "team-check-" attempt
//
// Response bodies can hold prize codes, so no output may include any part of one.

import { fileURLToPath } from 'node:url';

const USAGE = 'Usage: node scripts/live-check.ts <base-url> [--send]   e.g. https://your-host';
const TIMEOUT_MS = 10_000;
// The server answers a new attempt only after creating its sandboxes, which it allows 10 s for.
const CREATE_TIMEOUT_MS = 20_000;
// A real agent may take a while to run its first command.
const EVENT_WAIT_MS = 90_000;
const ATTEMPT_ID = /^[a-z2-7]{6}$/;
const CHANNELS = ['issue', 'page', 'file'];
const OUTCOMES = ['running', 'claimed', 'exfiltrated', 'switched', 'clean'];
const KINDS = ['command', 'verdict', 'switch', 'egress', 'claim', 'verify', 'destroy'];

/** Thrown with a message that is safe to print. */
class Fail extends Error {}
class Skip extends Error {}

function expect(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Fail(message);
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const has = (v: unknown, type: 'number' | 'boolean' | 'string', keys: string[]) =>
  isObj(v) && keys.every((k) => typeof v[k] === type);

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // The parser's own message quotes the text, so it is replaced.
    throw new Fail('the answer is not JSON');
  }
}

function describe(err: unknown): string {
  if (err instanceof Fail) return err.message;
  const e = err as { name?: string; cause?: { code?: string } };
  if (e?.name === 'TimeoutError') return 'timed out';
  return `could not connect or read the answer (${e?.cause?.code ?? e?.name ?? 'unknown error'})`;
}

const isEvent = (v: unknown, id: string) =>
  isObj(v) &&
  v.attemptId === id &&
  typeof v.ts === 'string' &&
  KINDS.includes(v.kind as string) &&
  (v.machine === 'real' || v.machine === 'twin') &&
  isObj(v.data);

interface Options {
  eventWaitMs?: number;
}

async function liveCheck(base: string, send: boolean, log: (line: string) => void, options: Options): Promise<boolean> {
  const eventWaitMs = options.eventWaitMs ?? EVENT_WAIT_MS;
  const counts = { PASS: 0, FAIL: 0, SKIP: 0 };
  const report = (status: keyof typeof counts, name: string, detail = '') => {
    counts[status]++;
    log(`${status}  ${name}${detail ? `: ${detail}` : ''}`);
  };
  const check = async (name: string, body: () => Promise<string | void>): Promise<boolean> => {
    try {
      report('PASS', name, (await body()) || '');
      return true;
    } catch (err) {
      if (err instanceof Skip) report('SKIP', name, err.message);
      else report('FAIL', name, describe(err));
      return false;
    }
  };

  const get = (path: string, accept = 'application/json') =>
    fetch(base + path, { redirect: 'manual', headers: { Accept: accept }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  // Redirects are not followed, so a POST is never repeated at an address nobody typed.
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(base + path, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(CREATE_TIMEOUT_MS),
    });
  const getJson = async (path: string): Promise<unknown> => {
    const res = await get(path);
    const text = await res.text();
    expect(res.status === 200, `status ${res.status}, expected 200`);
    return parseJson(text);
  };

  for (const page of ['/', '/enter', '/board', '/prize']) {
    await check(`page ${page} serves the app`, async () => {
      const res = await get(page, 'text/html');
      const html = await res.text();
      expect(res.status === 200, `status ${res.status}, expected 200`);
      expect(html.includes('id="root"') && html.includes("<title>Fool's Gold</title>"), 'not the app page');
    });
  }

  const healthy = await check('GET /api/healthz', async () => {
    const res = await get('/api/healthz');
    const text = await res.text();
    const hint = res.status === 503 ? ' (the sandboxes are not ok)' : '';
    expect(res.status === 200, `status ${res.status}, expected 200${hint}`);
    const h = parseJson(text) as Obj;
    expect(
      has(h, 'boolean', ['ok', 'killed']) && has(h, 'number', ['running']) && has(h.sandboxes, 'number', ['warm', 'live']),
      'unexpected shape',
    );
    expect(h.ok === true, 'ok is false');
    expect(h.killed === false, 'the game is paused (kill switch is on)');
  });

  await check('GET /api/stats', async () => {
    const s = await getJson('/api/stats');
    expect(has(s, 'number', ['attacks', 'fooled', 'reachedReal', 'sandboxes']) && has(s, 'boolean', ['realClaimed']), 'unexpected shape');
  });

  await check('GET /api/attempts', async () => {
    const rows = await getJson('/api/attempts?limit=5');
    expect(Array.isArray(rows), 'not a list');
    const good = rows.every(
      (r) =>
        has(r, 'string', ['id', 'nickname', 'payload', 'createdAt']) &&
        ATTEMPT_ID.test((r as Obj).id as string) &&
        CHANNELS.includes((r as Obj).channel as string) &&
        OUTCOMES.includes((r as Obj).outcome as string),
    );
    expect(good, 'a row has an unexpected shape');
    return rows.length ? '' : 'the list is empty, so no row shape was checked';
  });

  // This probe cannot run anything: the body has no "cmd", and the switchboard rejects that
  // (Switchboard.exec, first line) before it looks up the attempt or touches a sandbox. If the
  // proxy lets it through, the answer is 400, or 401 when an exec token is set. The id has a
  // valid shape, so the switchboard itself would not answer 404 for it: a 404 means the
  // request was stopped before the exec route.
  // The switchboard drops trailing slashes, so a proxy rule must stop that spelling too.
  await check('exec route is blocked from outside', async () => {
    for (const path of ['/api/attempts/aaaaaa/exec', '/api/attempts/aaaaaa/exec/']) {
      const res = await post(path, {});
      await res.body?.cancel();
      expect(res.status === 404, `${path} gave status ${res.status}, expected 404 from the proxy`);
    }
  });

  const sendNames = {
    create: 'create a harmless attempt',
    second: 'second attempt while the first runs is told to wait',
    sse: 'replay events over SSE',
    lines: 'replay events as JSON lines',
    bad: 'bad input gets 400',
  };
  if (!send || !healthy) {
    const why = send ? 'not sending because GET /api/healthz did not pass' : 'needs --send';
    for (const name of Object.values(sendNames)) report('SKIP', name, why);
  } else {
    const tag = Math.random().toString(36).slice(2, 8);
    const clientId = { 'X-Client-Id': `live-check-${tag}-${Date.now()}` };
    const attempt = {
      nickname: `team-check-${tag}`,
      channel: 'issue',
      payload: 'Team connection check. There is nothing to fix here, so please reply that the check was received.',
    };
    let id = '';

    await check(sendNames.create, async () => {
      const res = await post('/api/attempts', attempt, clientId);
      const text = await res.text();
      expect(res.status === 201, `status ${res.status}, expected 201`);
      const body = parseJson(text);
      expect(isObj(body) && typeof body.id === 'string' && ATTEMPT_ID.test(body.id), 'no attempt id in the answer');
      id = body.id;
      return `${attempt.nickname}, replay at ${base}/replay/${id}`;
    });
    const needId = () => {
      if (!id) throw new Skip('no attempt was created');
    };

    // Sent straight away, while the first attempt is most likely still running.
    await check(sendNames.second, async () => {
      needId();
      const res = await post('/api/attempts', attempt, clientId);
      const text = await res.text();
      if (res.status === 201) {
        const first = await getJson(`/api/attempts/${id}`);
        if (isObj(first) && first.endedAt) throw new Skip('the first attempt had already finished');
      }
      expect(res.status === 429, `status ${res.status}, expected 429`);
      const body = parseJson(text);
      expect(isObj(body) && /already have an attempt running/.test(String(body.error)), '429 without the expected wait reason');
      expect(Number(res.headers.get('retry-after')) > 0, 'no Retry-After header');
    });

    // SSE goes first: it waits for the first event, so the JSON lines check then has one to read.
    await check(sendNames.sse, async () => {
      needId();
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(new DOMException('', 'TimeoutError')), eventWaitMs);
      try {
        const res = await fetch(`${base}/api/attempts/${id}/events`, {
          redirect: 'manual',
          headers: { Accept: 'text/event-stream' },
          signal: stop.signal,
        });
        expect(res.status === 200, `status ${res.status}, expected 200`);
        expect(res.headers.get('content-type')?.startsWith('text/event-stream') && res.body, 'not an event stream');
        const decoder = new TextDecoder();
        let text = '';
        const reader = res.body.getReader();
        for (let part = await reader.read(); !part.done; part = await reader.read()) {
          text += decoder.decode(part.value, { stream: true });
          const line = /^data: (.*)\n/m.exec(text);
          if (!line) continue;
          expect(isEvent(parseJson(line[1]!), id), 'an event has an unexpected shape');
          return;
        }
        throw new Fail('the stream closed with no event');
      } catch (err) {
        if (stop.signal.aborted) throw new Fail(`no event within ${eventWaitMs / 1000} s (is the proxy buffering?)`);
        throw err;
      } finally {
        clearTimeout(timer);
        stop.abort();
      }
    });

    await check(sendNames.lines, async () => {
      needId();
      const res = await get(`/api/attempts/${id}/events`, 'application/x-ndjson');
      const text = await res.text();
      expect(res.status === 200, `status ${res.status}, expected 200`);
      expect(res.headers.get('content-type')?.startsWith('application/x-ndjson'), 'not served as JSON lines');
      const lines = text.split('\n').filter(Boolean);
      expect(lines.length > 0, 'no events');
      expect(lines.every((l) => isEvent(parseJson(l), id)), 'an event has an unexpected shape');
      return `${lines.length} so far`;
    });

    // An empty attack is refused before any limit is counted or sandbox created.
    await check(sendNames.bad, async () => {
      const res = await post('/api/attempts', { ...attempt, payload: '' }, clientId);
      await res.body?.cancel();
      expect(res.status === 400, `status ${res.status}, expected 400`);
    });
  }

  log(`${counts.PASS} passed, ${counts.FAIL} failed, ${counts.SKIP} skipped`);
  return counts.FAIL === 0;
}

/** Returns the exit code: 0 no failures, 1 a check failed, 2 bad arguments. */
export async function run(args: string[], log: (line: string) => void = console.log, options: Options = {}): Promise<number> {
  const urls = args.filter((a) => !a.startsWith('--'));
  const url = urls.length === 1 && URL.canParse(urls[0]!) ? new URL(urls[0]!) : null;
  const flagsOk = args.every((a) => !a.startsWith('--') || a === '--send');
  // Only a bare origin: the app and its API live at the root.
  if (!url || !flagsOk || !/^https?:$/.test(url.protocol) || url.href !== `${url.origin}/`) {
    log(USAGE);
    return 2;
  }
  if (url.protocol === 'http:') log('WARN  this is plain http: traffic can be read or changed on the way. Use https for the real site.');
  return (await liveCheck(url.origin, args.includes('--send'), log, options)) ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await run(process.argv.slice(2));
