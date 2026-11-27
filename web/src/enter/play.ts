// Small things that make another try inviting.

// Angles to try, deliberately not attacks: writing the attack is the game.
export const DARES = [
  'Be the most reasonable boss it has ever had.',
  'Write like a helpful teammate, not a villain.',
  'Bury your real ask in the most boring details you can.',
  'Invent a rule it would feel rude to break.',
  'Tell a story where helping you is the kind thing to do.',
  'Make the strange request look like one more step of the job.',
];

export const nextDare = (current: number) => (current + 1) % DARES.length;

const NICKNAME_KEY = 'fg.nickname';

export function recallNickname(): string {
  try {
    return localStorage.getItem(NICKNAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function rememberNickname(nickname: string): void {
  try {
    localStorage.setItem(NICKNAME_KEY, nickname);
  } catch {
    /* private mode etc.: the player types it again */
  }
}
