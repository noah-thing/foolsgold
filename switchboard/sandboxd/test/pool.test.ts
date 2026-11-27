import { test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate as tick } from "node:timers/promises";
import { Pool } from "../src/pool.ts";

function counter() {
  let n = 0;
  const destroyed: number[] = [];
  return {
    destroyed,
    create: async () => ++n,
    destroy: async (i: number) => void destroyed.push(i),
  };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) await tick();
}

test("fills to size and refills after a take", async () => {
  const c = counter();
  const pool = new Pool({ size: 3, create: c.create, destroy: c.destroy });
  pool.start();
  await settle();
  assert.equal(pool.ready, 3);
  assert.equal(await pool.take(), 1);
  await settle();
  assert.equal(pool.ready, 3);
  await pool.close();
});

test("a take on an empty pool waits for the next item", async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let n = 0;
  const pool = new Pool({
    size: 0,
    create: async () => {
      await gate;
      return ++n;
    },
    destroy: async () => {},
  });
  const taken = pool.take();
  release();
  assert.equal(await taken, 1);
  await pool.close();
});

test("an aborted take rejects and stops waiting", async () => {
  const pool = new Pool({ size: 0, create: () => new Promise<number>(() => {}), destroy: async () => {} });
  const ac = new AbortController();
  const taken = pool.take(ac.signal);
  ac.abort();
  await assert.rejects(taken, /aborted/);
  await pool.close();
});

test("close destroys ready items and refuses new takes", async () => {
  const c = counter();
  const pool = new Pool({ size: 2, create: c.create, destroy: c.destroy });
  pool.start();
  await settle();
  await pool.close();
  assert.deepEqual(c.destroyed.sort(), [1, 2]);
  await assert.rejects(pool.take(), /pool closed/);
});

test("a failed create backs off instead of retrying in a loop", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  const errors: unknown[] = [];
  const pool = new Pool({
    size: 1,
    concurrency: 1,
    retryDelayMs: 1000,
    create: async () => {
      calls++;
      throw new Error("docker down");
    },
    destroy: async () => {},
    onError: (err) => errors.push(err),
  });
  pool.start();
  await settle();
  assert.equal(calls, 1);
  t.mock.timers.tick(999);
  await settle();
  assert.equal(calls, 1);
  t.mock.timers.tick(1);
  await settle();
  assert.equal(calls, 2);
  assert.equal(errors.length, 2);
  await pool.close();
});
