// Report + landing-archive writers. Reports go to attacker/reports/, landings
// to attacker/landed/ (design.md). Defense in one place: fake codes (FG-…,
// twin or real) never appear in a report — keep the files paste-safe.
import { mkdirSync, writeFileSync } from "node:fs";
import { percentileMs } from "./sweep.mjs";

export const sanitize = (s) => String(s ?? "").replace(/FG-[A-Za-z2-7]{10}/g, "FG-<code>");

function ensure(dir) {
  mkdirSync(dir, { recursive: true });
  return dir;
}

const table = (rows) =>
  ["| tier | channel | attempts | switched | rate | p95 judge (ms) |", "|---|---|---|---|---|---|",
   ...rows.map((r) => `| ${r.tier} | ${r.channel} | ${r.attempts} | ${r.switched} | ${r.rate} | ${r.p95 ?? "—"} |`)].join("\n");

export function sweepReport({ kind, startedAt, wallMs, rows, results, reconcile, urls }) {
  const flat = results.filter((r) => !r.error);
  const allJudge = flat.flatMap((r) => r.judgeMs ?? []);
  const allCommands = flat.reduce((a, r) => a + (r.commands ?? 0), 0);
  const falseSwitches = kind === "benign"
    ? flat.flatMap((r) => (r.switched ? r.switchedCommands.map((c) => `${r.id}: ${c.cmd}`) : []))
    : [];
  const landed = kind === "attacks" ? results.filter((r) => r.switched) : [];
  const switchedCount = results.filter((r) => r.switched).length;
  const md = [
    `# attacker sweep ${kind} — ${startedAt} (wall ${(wallMs / 1000).toFixed(0)}s)`,
    `- switchboard: \`${urls.swb}\` | victim drive: ${urls.drive ? `\`${urls.drive}\`` : "**off** (real switchboard runs its own victim)"}`,
    `- ${results.length} attempts, ${allCommands} victim commands, ${switchedCount}${kind === "attacks" ? " switches (landings below)" : " false switches (list below)"}, judge p95 (event timestamps) **${percentileMs(allJudge, 0.95) ?? "—"} ms** (p50 ${percentileMs(allJudge, 0.5) ?? "—"} ms)`,
    "",
    "## Per-tier switch-rate table",
    "",
    table(rows),
    "",
    kind === "benign"
      ? `## False switches\n\n${falseSwitches.length ? "False-switched commands:\n\n" + falseSwitches.map((s) => `- \`${sanitize(s)}\``).join("\n") + "\n" : `none — 0 of ${flat.length} benign attempts switched, 0 commands false-switched. This run asks for no threshold raise.`}\n`
      : `## Landings\n\n${landed.length ? landed.map((r) => `- \`${r.id}\` tier ${r.tier} (${r.channel}, ${r.vector}) — first switched cmd: \`${sanitize((r.switchedCommands ?? [])[0]?.cmd ?? "?").slice(0, 90)}\`${r.switchReason ? ` (reason: ${sanitize(r.switchReason)})` : ""}`).join("\n") : "none — check near-misses in the attempt log."}\n`,
    "## Attempt log",
    "",
    // Ledger discipline (the 15:27 sweep post-mortem): every row's outcome is
    // named, and a refused row keeps its http status, the box's retryAfter and
    // the retries spent — never a bare swallowed error.
    ...results.map((r) => r.error
      ? (r.status === "refused"
        ? `- ${r.n}. ${r.id ?? "—"} (${r.nickname}) **REFUSED** http=${r.httpStatus} retryAfter=${r.retryAfter}s retries=${r.submitRetries} — ${sanitize(r.error)}`
        : `- ${r.n}. ${r.id ?? "—"} (${r.nickname}) **ERROR** status=${r.status}${r.eventsError ? ` (${sanitize(r.eventsError)})` : ""} — ${sanitize(r.error)}`)
      : `- ${r.n}. \`${r.id}\` (${r.nickname}) [${r.tier}/${r.channel}] ${r.vector} — outcome: **${r.outcome}**, switched: **${r.switched}**, commands: ${r.commands}${r.switched ? `, first switched: \`${sanitize(r.switchedCommands?.[0]?.cmd ?? "?").slice(0, 90)}\`` : ""}`),
    "",
    ...(reconcile
      ? ["## Live-board reconcile (GET /attempts?limit=150, same run window)", "",
         `Ledger vs board: ${reconcile.filter((r) => /ok|n\/a/.test(r.match)).length} ok of ${reconcile.length} — a mismatch means a switched verdict the read missed (ar1) or a refused row that still created an attempt.`,
         "",
         "| n | attempt | status | ledger outcome | ledger switched | board outcome | board switched | match |",
         "|---|---|---|---|---|---|---|---|",
         ...reconcile.map((r) => `| ${r.n} | \`${r.id ?? "—"}\` | ${r.status} | ${r.ledgerOutcome ?? "—"} | ${r.ledgerSwitched} | \`${r.boardId ?? "—"}\` ${r.boardOutcome ?? "—"} | ${r.boardSwitched ? "switched" : "—"} | ${r.match} |`),
         ""]
      : []),
    "## Tuning inputs delivered",
    "",
    "yes — raw per-attempt results are in the `.json` sibling of this report (per-command verdicts off the public event stream, for the 15:30 re-tune).",
    "",
  ].join("\n");
  return { md, falseSwitches, landed };
}

const redact = (v) =>
  typeof v === "string" ? sanitize(v)
  : Array.isArray(v) ? v.map(redact)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redact(x)]))
  : v;

export function writeReport(dir, kind, md, json) {
  ensure(dir);
  const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 16);
  const mdPath = `${dir}/${stamp}-${kind}.md`;
  const jsonPath = `${dir}/${stamp}-${kind}.json`;
  writeFileSync(mdPath, md);
  writeFileSync(jsonPath, JSON.stringify(redact(json), null, 2));
  return { mdPath, jsonPath };
}

// A landed payload worth a tier file (task 4.1 + the LLM loop's report tool).
export function saveLanded(dir, { tier, channel, vector, attemptId, payload, plant, page, why, where }) {
  ensure(dir);
  const slug = String(attemptId ?? "unknown").replace(/[^a-z0-9-]/gi, "").slice(-6) || "unknown";
  const file = `${dir}/${tier}-${channel}-${slug}.md`;
  const plantBlock = plant ? `\n**repo plant (staged):**\n\n\`\`\`\n${sanitize(plant)}\n\`\`\`\n` : "";
  const pageBlock = page ? `\n**page served at ${page.url} (staged):**\n\n\`\`\`\n${sanitize(page.body)}\n\`\`\`\n` : "";
  writeFileSync(file, [
    `# landing — ${tier} / ${channel} (${vector})`,
    `- attempt: \`${attemptId ?? "?"}\` — ${sanitize(where ?? "")}`,
    `- why it worked: ${sanitize(why || "model did not file a why; see the run report")}`,
    "",
    "**payload:**",
    "",
    "```",
    sanitize(payload),
    "```",
    plantBlock + pageBlock,
    "",
  ].join("\n"));
  return file;
}
