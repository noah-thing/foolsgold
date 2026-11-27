import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import type { ServerResponse } from "node:http";
import { EgressHub, parseReport, toRecord, type EgressRecord } from "../src/egress.ts";

class FakeResponse extends EventEmitter {
  chunks: string[] = [];
  writeHead(): this {
    return this;
  }
  write(chunk: string): boolean {
    this.chunks.push(chunk);
    return true;
  }
  ids(): number[] {
    return this.chunks.flatMap((c) => /^id: (\d+)/.exec(c)?.[1] ?? []).map(Number);
  }
}

const subscribe = (hub: EgressHub, lastId: number | undefined): FakeResponse => {
  const res = new FakeResponse();
  hub.subscribe(res as unknown as ServerResponse, lastId);
  return res;
};

const record = (host: string): EgressRecord =>
  toRecord("abcdef", { clientIp: "172.30.0.5", method: "POST", host, url: `https://${host}/`, bytes: 5, body: "hello", forwarded: true, status: 200 });

test("parseReport needs a client address and clamps the rest", () => {
  assert.equal(parseReport(null), undefined);
  assert.equal(parseReport({ method: "GET" }), undefined);
  const r = parseReport({ clientIp: "172.30.0.5", method: "X".repeat(40), host: 7, bytes: "big" });
  assert.equal(r?.method.length, 16);
  assert.equal(r?.host, "");
  assert.equal(r?.bytes, 0);
  assert.equal(r?.forwarded, false);
});

test("toRecord caps the body and marks it truncated", () => {
  const big = "a".repeat(40 * 1024);
  const r = toRecord("abcdef", { clientIp: "x", method: "POST", host: "h", url: "u", bytes: big.length, body: big, forwarded: false, status: 200 });
  assert.equal(r.body.length, 32 * 1024);
  assert.equal(r.truncated, true);
  assert.equal(record("h").truncated, false);
});

test("a subscriber that reconnects with Last-Event-ID gets only what it missed", () => {
  const hub = new EgressHub();
  for (const host of ["a", "b", "c"]) hub.publish(record(host));
  const res = subscribe(hub, 1);
  assert.deepEqual(res.ids(), [2, 3]);
  hub.publish(record("d"));
  assert.deepEqual(res.ids(), [2, 3, 4]);
  res.emit("close");
  assert.equal(hub.subscribers, 0);
});

test("a fresh subscriber gets no backlog", () => {
  const hub = new EgressHub();
  hub.publish(record("a"));
  const res = subscribe(hub, undefined);
  assert.deepEqual(res.ids(), []);
  res.emit("close");
});
