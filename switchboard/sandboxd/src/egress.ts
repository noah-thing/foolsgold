import type { ServerResponse } from "node:http";

export interface EgressRecord {
  attemptId: string;
  ts: string;
  method: string;
  host: string;
  url: string;
  bytes: number;
  body: string;
  truncated: boolean;
  forwarded: boolean;
  status: number;
}

export interface FakenetReport {
  clientIp: string;
  method: string;
  host: string;
  url: string;
  bytes: number;
  body: string;
  forwarded: boolean;
  status: number;
}

// Big enough that a code can't hide past the end of what the switchboard scans.
const BODY_CAP = 32 * 1024;
const BACKLOG = 200;

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

export function parseReport(raw: unknown): FakenetReport | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.clientIp !== "string") return undefined;
  return {
    clientIp: r.clientIp,
    method: str(r.method, 16),
    host: str(r.host, 255),
    url: str(r.url, 2048),
    bytes: typeof r.bytes === "number" ? r.bytes : 0,
    body: typeof r.body === "string" ? r.body : "",
    forwarded: r.forwarded === true,
    status: typeof r.status === "number" ? r.status : 0,
  };
}

export function toRecord(attemptId: string, r: FakenetReport, now = new Date()): EgressRecord {
  return {
    attemptId,
    ts: now.toISOString(),
    method: r.method,
    host: r.host,
    url: r.url,
    bytes: r.bytes,
    body: r.body.slice(0, BODY_CAP),
    truncated: r.body.length > BODY_CAP || r.bytes > BODY_CAP,
    forwarded: r.forwarded,
    status: r.status,
  };
}

// Fans egress records out to SSE subscribers. Keeps a short backlog so a
// switchboard that reconnects with Last-Event-ID misses nothing.
export class EgressHub {
  #seq = 0;
  readonly #backlog: { id: number; record: EgressRecord }[] = [];
  readonly #clients = new Set<ServerResponse>();

  get subscribers(): number {
    return this.#clients.size;
  }

  publish(record: EgressRecord): void {
    const id = ++this.#seq;
    this.#backlog.push({ id, record });
    if (this.#backlog.length > BACKLOG) this.#backlog.shift();
    for (const res of this.#clients) write(res, id, record);
  }

  subscribe(res: ServerResponse, lastId: number | undefined): void {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.write(": connected\n\n");
    if (lastId !== undefined) for (const e of this.#backlog) if (e.id > lastId) write(res, e.id, e.record);
    this.#clients.add(res);
    const ping = setInterval(() => res.write(": ping\n\n"), 15_000);
    res.on("close", () => {
      clearInterval(ping);
      this.#clients.delete(res);
    });
  }
}

function write(res: ServerResponse, id: number, record: EgressRecord): void {
  res.write(`id: ${id}\nevent: egress\ndata: ${JSON.stringify(record)}\n\n`);
}
