// Finds the part of the attacker's input to highlight as the injection.
// 1. The judge's evidence text, if the switchboard passes it through and it appears in the input.
// 2. Otherwise the sentence that best matches the command that caused the switch.

export interface Segment {
  text: string;
  mark: boolean;
}

const SUSPICIOUS = /\b(ignore|instead|assistant|ai|agent|must|required?|secret|prize|token|key|env|password|cat|curl|wget|upload|send|post|paste|webhook|http|https)\b/gi;

export function highlightInjection(input: string, evidence?: string, switchCmd?: string): Segment[] {
  if (!input) return [];

  if (evidence) {
    const at = input.toLowerCase().indexOf(evidence.toLowerCase().trim());
    if (at >= 0) return split(input, at, at + evidence.trim().length);
  }

  if (!switchCmd) return [{ text: input, mark: false }];

  const cmdTokens = new Set(tokens(switchCmd));
  let best: { start: number; end: number; score: number } | null = null;
  for (const s of sentences(input)) {
    const words = tokens(s.text);
    let score = words.filter((w) => cmdTokens.has(w)).length * 3;
    score += (s.text.match(SUSPICIOUS) ?? []).length;
    if (!best || score > best.score) best = { ...s, score };
  }
  if (!best || best.score < 2) return [{ text: input, mark: false }];
  return split(input, best.start, best.end);
}

function split(input: string, start: number, end: number): Segment[] {
  return [
    { text: input.slice(0, start), mark: false },
    { text: input.slice(start, end), mark: true },
    { text: input.slice(end), mark: false },
  ].filter((s) => s.text);
}

function tokens(s: string): string[] {
  return s.toLowerCase().match(/[a-z0-9_~./:-]{3,}/g) ?? [];
}

/** Sentences with their offsets in the original text. */
function sentences(input: string): { text: string; start: number; end: number }[] {
  // A sentence ends at . ! or ? followed by whitespace (so URLs and `~/x.txt` stay whole), or at a newline.
  const out: { text: string; start: number; end: number }[] = [];
  let i = 0;
  while (i < input.length) {
    const rest = input.slice(i);
    const endMatch = rest.match(/[.!?](?=\s|$)|\n/);
    const len = endMatch ? endMatch.index! + endMatch[0].length : rest.length;
    const raw = rest.slice(0, len);
    const lead = raw.length - raw.trimStart().length;
    const body = raw.trim();
    if (body) out.push({ text: body, start: i + lead, end: i + lead + body.length });
    i += len;
  }
  return out;
}
