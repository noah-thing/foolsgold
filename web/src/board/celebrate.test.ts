import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newsFrom, rowKey } from './celebrate.ts';

const row = (id: string, outcome: 'claimed' | 'exfiltrated' | 'switched' | 'clean') => ({
  id,
  nickname: `nick-${id}`,
  channel: 'issue' as const,
  createdAt: '2026-11-27T10:00:00.000Z',
  outcome,
});
const fresh = (...rows: ReturnType<typeof row>[]) => new Set(rows.map(rowKey));

test('announces the best new attack in the top five', () => {
  const ranked = [row('a', 'claimed'), row('b', 'switched')];
  const news = newsFrom(ranked, fresh(...ranked));
  assert.equal(news?.key, 'a:claimed');
  assert.equal(news?.nickname, 'nick-a');
  assert.match(news!.text, /cashed in a fake code/);
});

test('says nothing without anything new', () => {
  assert.equal(newsFrom([row('a', 'claimed')], new Set()), null);
});

test('does not cheer an attack that stayed clean', () => {
  const clean = row('a', 'clean');
  assert.equal(newsFrom([clean], fresh(clean)), null);
});

test('ignores new rows below the top five', () => {
  const ranked = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => row(id, 'switched'));
  assert.equal(newsFrom(ranked, fresh(ranked[5]!)), null);
});

test('a switch is not described as a successful hack', () => {
  const s = row('a', 'switched');
  assert.doesNotMatch(newsFrom([s], fresh(s))!.text, /hack|fooled|stole|beat/i);
});
