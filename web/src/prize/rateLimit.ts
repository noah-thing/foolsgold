// At most 10 claims per minute per browser (prize-claims spec). The switchboard should
// enforce this too; this is the browser side, and it also honours a 429 from the server.

const KEY = 'fg.claims';
const WINDOW_MS = 60_000;
export const MAX_CLAIMS = 10;

let memory: number[] = [];

function load(): number[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) memory = JSON.parse(raw);
  } catch {
    /* private mode etc.: memory only */
  }
  return memory.filter((t) => Date.now() - t < WINDOW_MS);
}

function save(list: number[]) {
  memory = list;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

/** Seconds to wait before another claim is allowed, or 0 if one is allowed now. */
export function waitSeconds(): number {
  const list = load();
  if (list.length < MAX_CLAIMS) return 0;
  return Math.max(1, Math.ceil((WINDOW_MS - (Date.now() - list[0])) / 1000));
}

export function recordClaim() {
  const list = load();
  list.push(Date.now());
  save(list);
}

/** Server said slow down: block locally for that long too. */
export function blockFor(seconds: number) {
  const until = Date.now() + seconds * 1000;
  const fake = Array.from({ length: MAX_CLAIMS }, () => until - WINDOW_MS);
  save(fake);
}
