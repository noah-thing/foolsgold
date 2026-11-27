import type { Attempt, FgEvent } from '../../lib/contract.ts';
import { cleanAttempt, cleanEvents } from './clean-attempt.ts';
import { switchedAttempt, switchedEvents } from './switched-attempt.ts';

export const fixtures: Record<string, { attempt: Attempt; events: FgEvent[]; twinCode?: string }> = {
  [switchedAttempt.id]: { attempt: switchedAttempt, events: switchedEvents, twinCode: 'FG-K3X7QA4RTD' },
  [cleanAttempt.id]: { attempt: cleanAttempt, events: cleanEvents },
};
