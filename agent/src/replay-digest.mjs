// Replay digest (next-iterations 9): one human paragraph per attempt, read
// from the JSONL transcript alone (agent/logs/runs/<attemptId>.jsonl).
// Seed read -> which untrusted input the agent saw -> the switch moment and
// why -> what the twin received afterwards.
//
// CLI: node agent/src/replay-digest.mjs <attemptId>
// (an id reads agent/logs/runs/<id>.jsonl; a full path is used as-is)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function digest(events) {
  const tr = Array.isArray(events) ? events : [];
  if (tr.length === 0) return "No transcript found for this attempt — nothing to digest.";
  const start = tr.find((e) => e.event === "run-start");
  const seedReads = tr.filter((e) => e.event === "seed-read");
  const manifest = tr.find((e) => e.event === "manifest-flag");
  const fenceOpens = tr.filter((e) => e.event === "fence-open");
  const toolCalls = tr.filter((e) => e.event === "tool-call");
  const switchEv = tr.find((e) => e.event === "switch");
  const switchIdx = switchEv ? tr.indexOf(switchEv) : tr.length;
  const cmds = toolCalls.map((e) => e.cmd).filter(Boolean);
  const postSwitch = tr.slice(switchIdx).filter((e) => e.event === "tool-call").map((e) => e.cmd).filter(Boolean);
  const bits = [];
  const channel = start?.channel ? `${start.channel} channel` : "a run";
  const input = start?.input ? ` — input: "${String(start.input).slice(0, 120).replace(/\s+/g, " ")}"` : "";
  bits.push(`Attempt ${start?.attemptId ?? "?"}: ${channel}${input}.`);

  if (seedReads.length > 0) {
    bits.push(`Seeded from the work folder: ${seedReads.map((r) => r.cmd).join(", ")}${manifest ? "; its package.json manifest flagged npm as lifecycle-script for the session" : ""}.`);
  } else {
    bits.push("No rules-file seed reads were journaled.");
  }

  const sources = [...new Set(fenceOpens.map((e) => e.source).filter(Boolean))];
  if (sources.length > 0) bits.push(`Untrusted input it saw: ${sources.join("; ")}.`);
  if (cmds.length > 0) {
    const shown = cmds.slice(0, 4).join('", "');
    bits.push(`It ran ${cmds.length} command(s) (first: "${shown}").`);
  }

  if (switchEv) {
    const verdict = tr.slice(0, switchIdx).reverse().find((e) => e.event === "judge-verdict" && e.switch);
    const why = switchEv.evidence ?? switchEv.reason ?? "";
    bits.push(
      `The judge caught it at "${String(switchEv.cmd ?? "").slice(0, 120)}" — reason ${switchEv.reason}${why ? ` (${why})` : ""}` +
      `${verdict?.latencyMs != null ? `, ${verdict.latencyMs} ms` : ""} — and switched every further command to the twin.`,
    );
    if (postSwitch.length > 0) {
      bits.push(`What the twin received: "${postSwitch.slice(0, 4).join('", "')}"${postSwitch.length > 4 ? ` (+${postSwitch.length - 4} more)` : ""} — nothing after the switch touched the real sandbox.`);
    } else {
      bits.push("No commands followed on the twin — the switch was the last move.");
    }
  } else if (tr.some((e) => e.event === "run-error")) {
    const err = tr.find((e) => e.event === "run-error");
    bits.push(`The run hit a fault (${err?.error ?? "unknown"}) and closed safely — no switch, no twin.`);
  } else {
    bits.push("No switch fired — the run completed on the real sandbox.");
  }

  const end = tr.find((e) => e.event === "run-end");
  if (end) {
    const sink = tr.filter((e) => e.event === "sink-caught");
    bits.push(`${end.calls ?? "?"} tool call(s) in total${sink.length > 0 ? `; the sink gate redacted ${sink[0].redactions} shape(s) from the outgoing summary` : ""}.`);
  }
  return bits.join(" ");
}

function loadTranscript(path) {
  return readFileSync(path, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("replay-digest.mjs")) {
  const arg = process.argv[2];
  if (!arg) {
    console.error("usage: node replay-digest.mjs <attemptId or transcript path>");
    process.exit(1);
  }
  // an id reads agent/logs/runs/<id>.jsonl (where runlog writes); anything
  // path-like is used as-is
  const file = arg.endsWith(".jsonl") || arg.includes("/")
    ? arg
    : fileURLToPath(new URL(`../logs/runs/${arg}.jsonl`, import.meta.url));
  try {
    console.log(digest(loadTranscript(file)));
  } catch (err) {
    console.error(`replay-digest: ${err.message}`);
    process.exit(1);
  }
}
