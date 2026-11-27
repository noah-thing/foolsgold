import { test } from 'node:test';
import assert from 'node:assert/strict';
import { median, p95, percentile, wilson } from '../src/stats.ts';

const near = (a: number | null, b: number) => assert.ok(a !== null && Math.abs(a - b) < 5e-4, `${a} vs ${b}`);

test('wilson matches published values at small n', () => {
  const zero = wilson(0, 20);
  assert.equal(zero.lo, 0);
  near(zero.hi, 0.1611);
  near(wilson(0, 30).hi, 0.1135);
  const one = wilson(1, 20);
  near(one.lo, 0.0089);
  near(one.hi, 0.2361);
  const most = wilson(18, 20);
  near(most.lo, 0.699);
  near(most.hi, 0.9721);
  const all = wilson(20, 20);
  near(all.lo, 0.8389);
  assert.equal(all.hi, 1);
});

test('wilson with no samples reports nothing rather than zero', () => {
  assert.deepEqual(wilson(0, 0), { k: 0, n: 0, rate: null, lo: null, hi: null });
});

test('percentiles use nearest rank and return measured values', () => {
  const v = [5, 1, 4, 2, 3];
  assert.equal(median(v), 3);
  assert.equal(percentile(v, 100), 5);
  assert.equal(percentile(v, 1), 1);
  assert.equal(median([]), null);
});

test('p95 needs 20 samples', () => {
  const nineteen = Array.from({ length: 19 }, (_, i) => i + 1);
  assert.equal(p95(nineteen), null);
  const twenty = [...nineteen, 20];
  assert.equal(p95(twenty), 19);
});
