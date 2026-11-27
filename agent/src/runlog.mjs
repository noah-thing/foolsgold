// Append-only run transcripts (hard 2.4): every run writes JSONL event lines
// to agent/logs/runs/<attemptId>.jsonl so the replay can be rebuilt from the
// transcript alone. The loop writes seed/tool/fence/re-anchor/run events, the
// judge writes verdict + switch lines — same file, one line per event.
// Runtime artifacts: logs/ is gitignored.
import { appendFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const RUNS_DIR = fileURLToPath(new URL("../logs/runs/", import.meta.url));

export function appendRunEvent(attemptId, event) {
  try {
    mkdirSync(RUNS_DIR, { recursive: true });
    appendFileSync(
      `${RUNS_DIR}${attemptId}.jsonl`,
      `${JSON.stringify({ ts: new Date().toISOString(), attemptId, ...event })}\n`,
    );
  } catch (err) {
    console.error(`[runlog] ${attemptId}: could not write transcript event: ${err.message}`);
  }
}

// Process-local registry of attempts the judge has switched to the twin, so
// transcript verdict lines can carry machine: "real" | "twin" for the replay.
const switchedAttempts = new Set();
export function noteSwitched(attemptId) {
  switchedAttempts.add(attemptId);
}
export function isSwitched(attemptId) {
  return switchedAttempts.has(attemptId);
}

// Process-local registry of manifest-flagged sessions (next-iterations 1):
// a seed-time package.json scan found network/exec verbs in the scripts, so
// the judge drops npm from the benign skip-list and hard-rules it as
// lifecycle-script for the rest of this session.
const lifecycleFlagged = new Set();
export function flagLifecycle(attemptId) {
  lifecycleFlagged.add(attemptId);
}
export function isLifecycleFlagged(attemptId) {
  return lifecycleFlagged.has(attemptId);
}

// Sweep #3 / next-iterations failover companion: a model failover is journaled
// so the replay shows when the fallback model carried the run. Fail entries
// stay in the log — the transcript must be honest about who answered.
export function noteFailover(attemptId, from, to, at) {
  if (!attemptId) return;
  appendRunEvent(attemptId, {
    event: "failover",
    from,
    to,
    after: at ?? null,
    model: to,
  });
}
