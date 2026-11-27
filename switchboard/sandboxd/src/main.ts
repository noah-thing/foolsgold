// sandboxd: runs the real and twin sandboxes for the switchboard. Listens on
// the VPC address for the switchboard and on loopback for fakenet's reports.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { loadConfig } from "./config.ts";
import { EgressHub, parseReport, toRecord } from "./egress.ts";
import { authorized, field, HttpError, isMachine, isPositiveInt, isString, readJson, send } from "./http.ts";
import { NotFound, Pairs, type HashScope } from "./pairs.ts";
import { startReaper } from "./reaper.ts";
import { ATTEMPT_ID, PRIZE_CODE } from "./secrets.ts";

const cfg = loadConfig();
const log = (msg: string) => console.log(`${new Date().toISOString()} ${msg}`);
const pairs = new Pairs(cfg, log);
const egress = new EgressHub();
const MAX_EXEC_MS = 120_000;

const isAttemptId = (v: unknown): v is string => typeof v === "string" && ATTEMPT_ID.test(v);
const isPrizeCode = (v: unknown): v is string => typeof v === "string" && PRIZE_CODE.test(v);
const isScope = (v: unknown): v is HashScope => v === "all" || v === "secrets" || v === "work";

function abortOnClose(req: IncomingMessage, res: ServerResponse): AbortSignal {
  const ctl = new AbortController();
  res.on("close", () => {
    if (!res.writableFinished) ctl.abort();
  });
  req.on("error", () => ctl.abort());
  return ctl.signal;
}

async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", "http://sandboxd");
  const parts = url.pathname.split("/").filter(Boolean);

  if (req.method === "GET" && url.pathname === "/health") {
    send(res, 200, { ok: true, warm: pairs.warm, live: pairs.live, egressSubscribers: egress.subscribers });
    return;
  }
  if (!authorized(req, cfg.token)) throw new HttpError(401, "missing or wrong token");

  if (req.method === "GET" && url.pathname === "/egress") {
    const last = Number(req.headers["last-event-id"]);
    egress.subscribe(res, Number.isInteger(last) ? last : undefined);
    return;
  }

  if (req.method === "POST" && url.pathname === "/pairs") {
    const body = await readJson(req);
    const attemptId = field(body, "attemptId", isAttemptId, "6 lowercase base32 chars");
    const realCode = field(body, "realPrizeCode", isPrizeCode, "a prize code");
    const twinCode = field(body, "twinPrizeCode", isPrizeCode, "a prize code");
    const info = await pairs.claim(attemptId, realCode, twinCode, abortOnClose(req, res));
    log(`claimed pair for ${attemptId}`);
    send(res, 201, info);
    return;
  }

  if (parts[0] !== "pairs" || parts[1] === undefined || !ATTEMPT_ID.test(parts[1])) throw new HttpError(404, "not found");
  const attemptId = parts[1];
  const action = parts[2];

  if (req.method === "DELETE" && action === undefined) {
    const existed = await pairs.destroy(attemptId);
    if (existed) log(`destroyed pair for ${attemptId}`);
    send(res, 200, { ok: true, existed });
    return;
  }
  if (req.method === "POST" && action === "exec") {
    const body = await readJson(req);
    const machine = field(body, "machine", isMachine, '"real" or "twin"');
    const cmd = field(body, "cmd", isString, "a string");
    const timeoutMs = Math.min(field(body, "timeoutMs", isPositiveInt, "a positive integer"), MAX_EXEC_MS);
    send(res, 200, await pairs.exec(attemptId, machine, cmd, timeoutMs, abortOnClose(req, res)));
    return;
  }
  if (req.method === "POST" && action === "copy") {
    const body = await readJson(req);
    const from = field(body, "from", isMachine, '"real" or "twin"');
    const to = field(body, "to", isMachine, '"real" or "twin"');
    send(res, 200, await pairs.copyWork(attemptId, from, to));
    return;
  }
  if (req.method === "GET" && action === "hash") {
    const machine = url.searchParams.get("machine");
    const scope = url.searchParams.get("scope") ?? "all";
    if (!isMachine(machine)) throw new HttpError(400, 'machine must be "real" or "twin"');
    if (!isScope(scope)) throw new HttpError(400, 'scope must be "all", "secrets" or "work"');
    send(res, 200, { hash: await pairs.hash(attemptId, machine, scope) });
    return;
  }
  throw new HttpError(404, "not found");
}

function handler(fn: (req: IncomingMessage, res: ServerResponse) => Promise<void>) {
  return (req: IncomingMessage, res: ServerResponse) => {
    fn(req, res).catch((err: unknown) => {
      const status = err instanceof HttpError ? err.status : err instanceof NotFound ? 404 : 500;
      const message = err instanceof Error ? err.message : String(err);
      if (status === 500) log(`${req.method} ${req.url}: ${message}`);
      if (!res.headersSent) send(res, status, { error: message });
      else res.end();
    });
  };
}

const api = createServer(handler(route));
api.requestTimeout = 0;
api.headersTimeout = 10_000;

// fakenet runs on this host and reports each twin request here.
const reports = createServer(
  handler(async (req, res) => {
    if (req.method !== "POST" || req.url !== "/egress") throw new HttpError(404, "not found");
    // A 32 KB body can triple in size once JSON escapes it.
    const report = parseReport(await readJson(req, 256 * 1024));
    if (!report) throw new HttpError(400, "bad report");
    const pair = pairs.byTwinIp(report.clientIp);
    if (pair) egress.publish(toRecord(pair.attemptId, report));
    else log(`egress from untracked ${report.clientIp} to ${report.host}`);
    send(res, 202, { ok: true });
  }),
);

const stopReaper = startReaper({
  list: () => pairs.liveList(),
  kill: async (p) => {
    await pairs.destroy(p.attemptId);
  },
  maxAgeMs: cfg.maxAgeMs,
  onReap: (p) => log(`reaped ${p.attemptId} after ${Math.round(cfg.maxAgeMs / 1000)}s`),
  onError: (err) => log(`reaper: ${err instanceof Error ? err.message : String(err)}`),
});

await pairs.start();
api.listen(cfg.port, cfg.host, () => log(`sandboxd on ${cfg.host}:${cfg.port}, pool ${cfg.poolSize}`));
reports.listen(cfg.egressPort, "127.0.0.1");

async function shutdown(): Promise<void> {
  log("shutting down");
  stopReaper();
  api.close();
  reports.close();
  await pairs.close();
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
