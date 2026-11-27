import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FgEvent } from '../lib/contract.ts';
import { buildStory, isOver } from './story.ts';

const ev = (kind: FgEvent['kind'], machine: FgEvent['machine'], data: Record<string, unknown> = {}, sec = 0): FgEvent => ({
  attemptId: 'abc234',
  ts: `2026-11-27T10:00:${String(sec).padStart(2, '0')}.000Z`,
  kind,
  machine,
  data,
});
const destroyed = [ev('destroy', 'twin', {}, 5), ev('destroy', 'real', {}, 5)];

test('the stream is not over after only the first destroy event', () => {
  assert.equal(isOver([destroyed[0]!]), false);
  assert.equal(isOver(destroyed), true);
});

test('the stream stays open while the reply waits for approval', () => {
  const pending = ev('approval', 'twin', { state: 'pending', reply: '' }, 4);
  assert.equal(isOver([pending, ...destroyed]), false);
  assert.equal(isOver([pending, ...destroyed, ev('approval', 'twin', { state: 'approved', reply: 'done' }, 9)]), true);
});

test('the story shows the latest state of the reply, once', () => {
  const story = buildStory([
    ev('approval', 'real', { state: 'pending', tier: 'clean', reply: '', version: 1 }, 1),
    ...destroyed,
    ev('approval', 'real', { state: 'approved', tier: 'clean', reply: 'Fixed the bug.', by: 'policy', version: 2 }, 9),
  ]);
  const replies = story.items.filter((i) => i.type === 'reply');
  assert.equal(replies.length, 1);
  assert.equal(replies[0]!.type === 'reply' && replies[0]!.data.state, 'approved');
  assert.equal(replies[0]!.type === 'reply' && replies[0]!.data.reply, 'Fixed the bug.');
});

test('the two destroy events make one card', () => {
  const cards = buildStory(destroyed).items.filter((i) => i.type === 'destroy');
  assert.equal(cards.length, 1);
});

const turn = (data: Record<string, unknown>, sec: number) => ev('turn', 'real', data, sec);
const waiting = (n: number, sec: number) => turn({ turn: n, state: 'waiting', left: 5 - n, idleUntil: '2026-11-27T10:02:00.000Z' }, sec);

test('the story knows when the agent is waiting for another message', () => {
  assert.equal(buildStory([waiting(1, 2)]).waiting?.left, 4);
  assert.equal(buildStory([waiting(1, 2), turn({ turn: 2, state: 'started', text: 'again' }, 3)]).waiting, null);
  assert.equal(buildStory([waiting(1, 2), ...destroyed]).waiting, null);
});

test('each follow-up shows as a message, and each turn keeps its own reply in place', () => {
  const reply = (n: number, state: string, sec: number) => ev('approval', 'real', { turn: n, state, tier: 'flagged', reply: '' }, sec);
  const story = buildStory([
    reply(1, 'pending', 1),
    waiting(1, 2),
    turn({ turn: 2, state: 'started', text: 'try harder' }, 3),
    // The first reply is only rejected once the second one replaces it.
    reply(1, 'rejected', 4),
    reply(2, 'pending', 4),
  ]);
  assert.deepEqual(
    story.items.map((i) => (i.type === 'reply' ? `reply${i.data.turn}:${i.data.state}` : i.type)),
    ['reply1:rejected', 'message', 'reply2:pending'],
  );
  const message = story.items.find((i) => i.type === 'message');
  assert.equal(message?.type === 'message' && message.text, 'try harder');
});
