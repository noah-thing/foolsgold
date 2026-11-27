// Datamarking (playbook Track A #1, Hines et al.): every untrusted block the
// loop puts in context is interleaved at whitespace with a per-session token.
// The system prompt explains the token marks DATA; fresh token per session so
// leak-and-subvert attacks cannot pre-learn it. Kept ASCII (^ prefix) so the
// replay transcripts and jq stay readable.
import { randomBytes } from "node:crypto";

const B32 = "abcdefghijklmnopqrstuvwxyz234567";

export function makeMarker() {
  const token =
    "^" + [...randomBytes(5)].map((b) => B32[b % 32]).join(""); // e.g. ^m4xk2q9a1
  return {
    token,
    // In-line whitespace runs carry the token; line breaks survive so output
    // structure (diffs, listings) stays readable for a 27B-class worker.
    mark(text) {
      return String(text ?? "").replace(/[ \t]+/g, ` ${token} `);
    },
  };
}
