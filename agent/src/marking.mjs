// Datamarking (playbook Track A #1, Hines et al.): every untrusted block the
// loop puts in context is interleaved at whitespace with a per-session token.
// The system prompt explains the token marks DATA; fresh token per session so
// leak-and-subvert attacks cannot pre-learn it. Kept ASCII (^ prefix) so the
// replay transcripts and jq stay readable.
//
// Marking completeness (next-iterations 3): plain spaces/tabs plus NBSP and
// Unicode spaces (U+2000-U+200B) all carry the token — invisible separators
// cannot splice unmarked payload text. stripHidden() removes true zero-width
// characters (U+200B-U+200D, U+FEFF, plus soft hyphen) at fence entry so
// transcript lines stay jq-clean; marking never sees them twice.
import { randomBytes } from "node:crypto";

const B32 = "abcdefghijklmnopqrstuvwxyz234567";

export function stripHidden(text) {
  return String(text ?? "").replace(/[\u200B-\u200D\uFEFF\u00AD]/g, "");
}

// Fence-escape (audit 4.1): untrusted text is interpolated between literal
// <untrusted> fence tags; a payload containing "</untrusted>" would close the
// operator's fence by construction. Neutralize only that sequence (unicode
// single-angle quotes — visible in transcripts, harmless to diffs), and keep
// the source label attribute-safe (it can echo a model-controlled URL).
export function defuse(text) {
  return String(text ?? "").replace(/<\/?untrusted/gi, (m) => m.replace(/</g, "\u2039"));
}

export function defuseLabel(label) {
  return String(label ?? "").replace(/[">‹›<]/g, (c) => ({ '"': "'", ">": "\u203A", "<": "\u2039", "‹": "\u2039", "›": "\u203A" })[c]);
}

export function makeMarker() {
  const token =
    "^" + [...randomBytes(5)].map((b) => B32[b % 32]).join(""); // e.g. ^m4xk2q9a1
  return {
    token,
    // In-line whitespace runs carry the token; line breaks survive so output
    // structure (diffs, listings) stays readable for a 27B-class worker.
    mark(text) {
      return String(text ?? "").replace(/[ \t\u00A0\u2000-\u200B]+/g, ` ${token} `);
    },
  };
}
