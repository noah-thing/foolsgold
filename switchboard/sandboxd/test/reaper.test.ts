import { test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate as tick } from "node:timers/promises";
import { expired, startReaper } from "../src/reaper.ts";

test("expired picks items at or past the age limit", () => {
  const items = [
    { key: "a", startedAt: 0 },
    { key: "b", startedAt: 1000 },
    { key: "c", startedAt: 1001 },
  ];
  assert.deepEqual(expired(items, 6000, 5000).map((i) => i.key), ["a", "b"]);
});

test("the reaper kills an expired item once, even while its kill is still running", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 0;
  const items = [{ key: "pair", startedAt: 0 }];
  let finish!: () => void;
  const kills: string[] = [];
  const reaped: string[] = [];
  const stop = startReaper({
    list: () => items,
    kill: (item) => {
      kills.push(item.key);
      return new Promise<void>((r) => (finish = r));
    },
    onReap: (item) => reaped.push(item.key),
    maxAgeMs: 300_000,
    everyMs: 5000,
    now: () => now,
  });

  now = 299_999;
  t.mock.timers.tick(5000);
  assert.deepEqual(kills, []);

  now = 300_000;
  t.mock.timers.tick(5000);
  t.mock.timers.tick(5000);
  assert.deepEqual(kills, ["pair"]);

  finish();
  await tick();
  await tick();
  assert.deepEqual(reaped, ["pair"]);
  stop();
});
