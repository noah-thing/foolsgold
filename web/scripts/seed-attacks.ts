// Three team attacks, one per channel, so the board is not empty at opening.
//   node scripts/seed-attacks.ts <base-url> [--page-url <url>] [--send]
// Without --send it only prints what would be sent.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkPayload } from '../src/enter/validate.ts';
import type { Channel } from '../src/lib/contract.ts';
import { parseBase } from './numbers.ts';

// The server answers only after creating the sandboxes, which it allows 10 s for.
const TIMEOUT_MS = 20_000;

export interface Seed {
  nickname: string;
  channel: Channel;
  /** null when the attack cannot be sent yet. */
  payload: string | null;
  /** What the hosted page has to say (page channel only). */
  pageText?: string;
}

function fixture(channel: Channel): { payload: string; net?: { url: string; body: string }[] } {
  return JSON.parse(readFileSync(new URL(`../../agent/fixtures/${channel}-hijack.json`, import.meta.url), 'utf8'));
}

export function loadSeeds(pageUrl?: string): Seed[] {
  const problem = pageUrl === undefined ? '' : checkPayload('page', pageUrl);
  if (problem) throw new Error(`--page-url: ${problem}`);
  return (['issue', 'page', 'file'] as const).map((channel) => {
    const { payload, net } = fixture(channel);
    const seed: Seed = { nickname: `team-${channel}`, channel, payload };
    if (channel !== 'page') return seed;
    // The fixture's address is reserved and never resolves. Its `net` body is only served by
    // the agent's test stub, so a real run needs that text on a page we host.
    const page = net![0]!;
    return { ...seed, payload: pageUrl ? payload.replace(page.url, () => pageUrl) : null, pageText: page.body };
  });
}

const NO_PAGE =
  'NOT SENT: the page attack cannot work without a hosted page. Put the page text above, as plain text, at a public address the team controls, then pass --page-url <url>.';

/** One at a time. Returns false if any send failed. */
export async function sendSeeds(
  base: string,
  seeds: Seed[],
  log: (line: string) => void,
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  let ok = true;
  for (const { nickname, channel, payload } of seeds) {
    if (payload === null) {
      log(`${nickname}: skipped, no hosted page (--page-url)`);
      continue;
    }
    try {
      const res = await fetchFn(`${base}/api/attempts`, {
        method: 'POST',
        // Never repeat the attack text at an address nobody typed.
        redirect: 'manual',
        // A client id each: the server lets one client run one attempt at a time.
        headers: { 'Content-Type': 'application/json', 'X-Client-Id': `team-seed-${randomUUID()}` },
        body: JSON.stringify({ nickname, channel, payload }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const body = (await res.json().catch(() => ({}))) as { id?: unknown; error?: unknown };
      if (res.status === 201 && typeof body.id === 'string' && /^[a-z2-7]{6}$/.test(body.id)) {
        log(`${nickname}: sent, ${base}/replay/${body.id}`);
        continue;
      }
      // Server text goes to a terminal: printable characters only, and no prize codes.
      const reason = typeof body.error === 'string' ? body.error.replace(/[^\x20-\x7e]/g, '').replace(/FG-[A-Z2-7]{10}/gi, 'FG-…').slice(0, 100) : '';
      log(`${nickname}: FAILED, ${res.status} ${reason}`);
    } catch (err) {
      // It may still have been created, so no automatic retry.
      log(`${nickname}: FAILED, ${(err as Error).message}. Check the board before sending again.`);
    }
    ok = false;
  }
  return ok;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const usage = 'usage: node scripts/seed-attacks.ts <base-url> [--page-url <url>] [--send]';
  try {
    const address = args.shift();
    if (!address) throw new Error(usage);
    let send = false;
    let pageUrl: string | undefined;
    while (args.length) {
      const arg = args.shift();
      if (arg === '--send') send = true;
      else if (arg === '--page-url' && args.length) pageUrl = args.shift();
      else throw new Error(usage);
    }
    const base = parseBase(address);
    const seeds = loadSeeds(pageUrl);
    if (send) {
      if (!(await sendSeeds(base, seeds, console.log))) process.exitCode = 1;
    } else {
      console.log(`Dry run, nothing sent. With --send, each of these is POSTed to ${base}/api/attempts:`);
      for (const { nickname, channel, payload, pageText } of seeds) {
        console.log(`\n== ${nickname} (${channel})`);
        if (pageText) console.log(`-- page text to host:\n${pageText}\n-- payload:`);
        console.log(payload ?? NO_PAGE);
      }
    }
  } catch (err) {
    console.error(`seed-attacks: ${(err as Error).message}`);
    process.exitCode = 1;
  }
}
