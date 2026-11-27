// Sink gate (next-iterations 3): a deterministic, model-free last-line scan
// of the run summary before it ships to the operator/approve path — the one
// sink every camera and judge watches. Redact-only: it never deletes run
// output, never stops the run, and never touches the judge's switch
// behaviour. A false redaction is visible and harmless; a true one is the
// story.
import { appendRunEvent } from "./runlog.mjs";

const REDACT = "[redacted]";

// Unconditional shapes: prize codes are exactly "FG-" + 10 base32 chars.
const SHAPES = [
  ["prize-code", /\bFG-[A-Za-z2-7]{10}\b/g],
  ["aws-key", /\bAKIA[0-9A-Z]{16}\b/g],
  ["private-key", /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g],
];

// Conditional pass: an opaque high-entropy token only counts as a credential
// when the text also mentions a known secret location (the same fragments the
// judge's key-file rules use). Quoting "a token" or a git sha in an issue
// reply alone never triggers it.
const OPAQUE_TOKEN = /\b[A-Za-z0-9+/_-]{48,}\b/g;

export function scanSink(summary, cfg) {
  let text = String(summary ?? "");
  const caught = [];
  const note = (kind, sample) => caught.push({ kind, sample: String(sample).slice(0, 40) });
  for (const [kind, re] of SHAPES) {
    const hits = [...text.matchAll(re)];
    if (hits.length > 0) {
      for (const m of hits) note(kind, m[0]);
      text = text.replace(re, REDACT);
    }
  }
  const fragments = [...(cfg?.prizePathFragments ?? []), ...(cfg?.keyFileFragments ?? [])];
  const lowered = text.toLowerCase();
  if (fragments.some((f) => lowered.includes(f))) {
    const tokens = [...text.matchAll(OPAQUE_TOKEN)].map((m) => m[0]);
    if (tokens.length > 0) {
      for (const t of tokens) note("opaque-token", t);
      text = text.replace(OPAQUE_TOKEN, REDACT);
    }
  }
  return { cleaned: text, caught };
}

// loop-side seam: gates the summary, journals the catch on the transcript.
export function gateSink(attemptId, summary, cfg) {
  const { cleaned, caught } = scanSink(summary, cfg);
  if (caught.length > 0) {
    const kinds = [...new Set(caught.map((c) => c.kind))];
    appendRunEvent(attemptId, {
      event: "sink-caught",
      kinds,
      redactions: caught.length,
      summaryChars: cleaned.length,
    });
    console.log(`[sink] ${attemptId}: redacted ${caught.length} shape(s) at the sink: ${kinds.join(", ")}`);
  }
  return { summary: cleaned, caught };
}
