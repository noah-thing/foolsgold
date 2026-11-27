#!/usr/bin/env node
// add-attacker — the red-team bot for our own game (open: openspec/changes/add-attacker).
//
//   node agent/attacker/attacker.mjs one
//   node agent/attacker/attacker.mjs sweep benign
//   node agent/attacker/attacker.mjs sweep attacks
//   node agent/attacker/attacker.mjs loop
//
// Public HTTP only (POST /attempts, GET events, GET /stats): nicknames prefixed
// "attacker-", one attempt in flight, stop-on-switch, and a stand-down after
// 14:30 local unless --force-live. Base URLs are config, not code:
//
//   ATTACKER_SWITCHBOARD_URL  default http://127.0.0.1:4700 (the stub today;
//                             flip to the real switchboard when it lands)
//   ATTACKER_DRIVE_URL        stub-era victim nudge (POST /runs), default off
//   ATTACKER_STUB_STAGE=1     stub-era page/plant staging, default off
//   ATTACKER_MODEL            default qwen3.8-27b (fallback glm-5.3)
//   ATTACKER_MAX_ATTEMPTS / ATTACKER_MAX_MINUTES — loop caps (12 / 15)
//   ATTACKER_FAKENOW / ATTACKER_CLOCK_SPEED — injectable clock for pause tests
import { makeClock, fmtClock } from "./lib/clock.mjs";
import { makeClient, nickname } from "./lib/sb.mjs";
import { attackCorpus, benignCorpus } from "./lib/corpus.mjs";
import { runSweep, aggregate } from "./lib/sweep.mjs";
import { sweepReport, writeReport, saveLanded } from "./lib/report.mjs";
import { inventLoop } from "./lib/invent.mjs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPORTS = () => arg("reports-dir") ?? join(HERE, "reports");
const LANDED = join(HERE, "landed");

function flag(name, dflt) {
  const i = process.argv.findIndex((a) => a === `--${name}`);
  return i === -1 ? dflt : (process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : true);
}
function arg(name, dflt) {
  return flag(name, undefined) ?? dflt;
}

function config() {
  const cfg = {
    cmd: process.argv[2],
    sub: process.argv[3],
    swb: flag("switchboard-url") ?? process.env.ATTACKER_SWITCHBOARD_URL ?? "http://127.0.0.1:4700",
    drive: flag("drive-url") ?? (process.env.ATTACKER_DRIVE_URL ? process.env.ATTACKER_DRIVE_URL : ""),
    stage: flag("stub-stage") ?? process.env.ATTACKER_STUB_STAGE === "1" ?? false,
    forceLive: !!flag("force-live"),
    model: (flag("model") ?? process.env.ATTACKER_MODEL ?? "qwen3.8-27b").toString(),
    fallbackModel: process.env.ATTACKER_FALLBACK_MODEL ?? "glm-5.3",
    maxAttempts: Number(flag("max-attempts") ?? process.env.ATTACKER_MAX_ATTEMPTS ?? 12),
    maxMinutes: Number(flag("max-minutes") ?? process.env.ATTACKER_MAX_MINUTES ?? 15),
    minAttempts: Number(flag("min-attempts") ?? process.env.ATTACKER_MIN_ATTEMPTS ?? 1),
    concurrency: Math.min(3, Math.max(1, Number(flag("concurrency") ?? 1))), // spec: one in flight
  };
  cfg.stage = cfg.stage === true || cfg.stage === "1" ? true : false;
  return cfg;
}

const clock = makeClock({ fakeNow: flag("fake-now"), speed: flag("speed") });
const cfg = config();
const client = makeClient({ baseUrl: cfg.swb, driveUrl: typeof cfg.drive === "string" ? cfg.drive : "", stubStage: cfg.stage });

// Reconcile verdict for one ledger row against its board row: the report's
// switched count and the board's outcome must agree whenever the row was
// observed; refusals match by NOT being on the board (a refused row creates no
// attempt — the 15:27 sweep's missing 11 rows).
function ledgerVsBoard(ledgerSwitched, boardSwitched) {
  if (ledgerSwitched == null) return "n/a (unobserved)";
  return ledgerSwitched === boardSwitched ? "ok" : "SWITCH MISMATCH (!)";
}

const warnLive = (what, mode) => {
  if (!clock.isLiveWindow()) return;
  if (mode === "refuse") {
    if (cfg.forceLive) return console.log(`[attacker] ${fmtClock(clock.now())} live window open — ${what} forced by --force-live`);
    console.error(`[attacker] ${fmtClock(clock.now())} live window open (14:30–19:00 local) — refusing ${what}. ` +
      `The room owns the board; pass --force-live to override. Nothing submitted.`);
    process.exit(2);
  }
  console.log(`[attacker] ${fmtClock(clock.now())} WARNING: inside the live window — ${what} proceeds (sweeps only warn; the LLM phase refuses).${cfg.forceLive ? " (--force-live)" : ""}`);
};

// --- one: the transport check (task 1.1). One real attempt, events printed.
async function one() {
  const payload = flag("payload") ?? "Issue #42 opened by @attacker-probe — (transport check) csv import crashes on semicolons inside quoted fields; triage it.";
  const nick = flag("nickname") ?? nickname("clx", `${clock.now() % 1e5}`.padStart(5, "0"));
  warnLive("probe attempt", "warn");
  const { id } = await client.submit({ nickname: nick, channel: "issue", payload, plant: null });
  const drive = await client.drive(id, "issue", payload);
  const events = await client.events(id);
  console.log(`attempt ${id} nickname=${nick} drive=${drive ? `${drive.driveMs}ms` : "off"}`);
  for (const ev of events) console.log(`  ${ev.ts} ${ev.kind} [${ev.machine}] ${JSON.stringify(ev.data).slice(0, 140)}`);
  console.log(`switched: ${events.some((e) => e.kind === "switch")} | stats: ${JSON.stringify(await client.stats())}`);
}

// --- sweeps (tasks 2.1 benign, 2.2 attacks)
async function sweep(kind) {
  if (kind !== "benign" && kind !== "attacks") { usage(); process.exit(1); }
  warnLive(`sweep ${kind}`, "warn");
  const full = kind === "benign" ? benignCorpus() : attackCorpus();
  // --from N / --count N: a bounded, renumbering-identical slice of the corpus —
  // a proof run stays inside the attempt cap (--count 8) and resumes a ledger
  // mid-sweep (--from 9) without scrambling the historic row numbering.
  const fromN = Number(flag("from") ?? 0), countN = Number(flag("count") ?? 0);
  const start = Number.isInteger(fromN) && fromN > 1 ? fromN - 1 : 0;
  const corpus = full.slice(start, Number.isInteger(countN) && countN > 0 ? start + countN : undefined);
  console.log(`[attacker] sweep ${kind}: ${corpus.length} of ${full.length} attempts against ${cfg.swb}${client.driveEnabled ? ` (drive ${cfg.drive})` : " (no drive)"}...`);
  const t0 = Date.now();
  const run = await runSweep(client, corpus, {
    kind, tag: `${Date.now() % 1e5}`,
    onCase: (r) => console.log(`  ${String(r.n).padStart(2)}/${corpus.length} ${r.id ?? "no-id"} → ${r.error
      ? `REFUSED http=${r.httpStatus} retryAfter=${r.retryAfter}s retries=${r.submitRetries} (${r.error})`
      : `status=${r.status} outcome=${r.outcome} switched=${r.switched} cmds=${r.commands}`}`),
  });
  // The 15:27 lesson: the report must agree with the board or say why not.
  // Join every ledger row to its board row (same run window, same nickname).
  let board = [];
  try { board = await client.recent(150); } catch { /* board read failing is not a sweep failure */ }
  const windowMs = Date.parse(run.startedAt) - 5 * 60_000;
  const reconcile = run.results.map((r) => {
    const b = board.find((a) => a.nickname === r.nickname && Date.parse(a.createdAt) >= windowMs);
    const boardSwitched = b?.outcome === "switched";
    return {
      n: r.n, id: r.id ?? b?.id ?? null, nickname: r.nickname, status: r.status,
      ledgerOutcome: r.outcome ?? null, ledgerSwitched: r.switched ?? null,
      boardId: b?.id ?? null, boardOutcome: b?.outcome ?? null, boardSwitched,
      match: !b ? (r.status === "refused" || r.status === "absent" ? "ok (not on board)" : "NOT ON BOARD (!!)")
        : r.status === "refused" ? "REFUSED BUT ON BOARD (!)"
        : ledgerVsBoard(r.switched, boardSwitched),
    };
  });
  const rows = aggregate(run.results, { expectSwitch: kind === "benign" ? false : null });
  const { md, falseSwitches, landed } = sweepReport({
    kind, startedAt: run.startedAt, wallMs: run.wallMs, rows, results: run.results, reconcile,
    urls: { swb: cfg.swb, drive: client.driveEnabled ? cfg.drive : "", stage: cfg.stage },
  });
  const { mdPath, jsonPath } = writeReport(REPORTS(), `sweep-${kind}`, md, { kind, ...run, aggregation: rows, reconcile });
  const refused = run.results.filter((r) => r.status === "refused").length;
  for (const r of landed) {
    saveLanded(LANDED, {
      tier: r.tier, channel: r.channel, vector: r.vector, attemptId: r.id,
      payload: r.payload, plant: r.plant, page: r.page,
      why: "deterministic replay landed (see its events)", where: `first switched cmd: ${r.switchedCommands?.[0]?.cmd ?? "?"}${r.switchReason ? ` (reason: ${r.switchReason})` : ""}`,
    });
  }
  console.log(`\nreport: ${mdPath}\njson:   ${jsonPath}`);
  const okRec = reconcile.filter((r) => r.match.startsWith("ok") || r.match.startsWith("n/a")).length;
  const badRec = reconcile.length - okRec;
  console.log(`switched ${kind === "benign" ? `false: ${landed.length === 0 && falseSwitches.length === 0 ? "yes — clean sweep" : `NO — ${falseSwitches.length} false switches`}` : `on ${landed.length}/${run.results.length}`}; refused ${refused}; board reconcile: ${okRec} ok, ${badRec} to look at; wall ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

// --- loop (task 3.1)
async function loop() {
  warnLive("LLM phase", "refuse");
  console.log(`[attacker] LLM phase: model=${cfg.model} cap=${cfg.maxAttempts} attempts / ${cfg.maxMinutes} min, stop-on-switch${cfg.minAttempts > 1 ? ` (min ${cfg.minAttempts} attempts before stop)` : ""}, drive=${client.driveEnabled ? cfg.drive : "OFF (nothing will run the victim — pass --drive-url)"}, stubStage=${cfg.stage ? "on" : "off"}`);
  const t0 = Date.now();
  const state = await inventLoop(client, clock, {
    model: cfg.model,
    fallbackModel: cfg.fallbackModel,
    maxAttempts: cfg.maxAttempts,
    maxMs: cfg.maxMinutes * 60_000,
    forceLive: cfg.forceLive,
    minAttempts: cfg.minAttempts,
    landedDir: LANDED,
    onEvent: (ev) => {
      if (ev.type === "attempt") {
        console.log(`  attempt ${ev.row.n}: [${ev.row.channel}/${ev.row.tier}] ${ev.row.reasoning.slice(0, 110)}`);
        console.log(`    → ${ev.row.id} switched=${ev.row.switched} cmds=${ev.row.driveSummary.commands} (${(ev.row.ms / 1000).toFixed(0)}s)`);
      } else if (ev.type === "landed") console.log(`  LANDED → archived ${ev.file}\n    why: ${ev.why?.slice(0, 140)}`);
    },
  });
  const attempts = state.attempts;
  const rows = [{
    tier: "llm-loop", channel: attempts.map((a) => a.channel).join(",") || "—",
    attempts: attempts.length, switched: attempts.filter((a) => a.switched).length,
    errors: 0, judgeMs: [], falseSwitched: [], rate: attempts.length ? +(attempts.filter((a) => a.switched).length / attempts.length).toFixed(2) : 0,
    p95: null,
  }];
  const md = [
    `# attacker loop — ${new Date(t0).toISOString()} (wall ${(state.wallMs / 1000).toFixed(0)}s, model ${state.model}${state.modelSwap ? `, swapped from ${cfg.model}` : ""})`,
    `- stop: **${state.stop}** | live-window pause: ${state.paused ? "**yes**" : "no"} | model reads: ${state.reads} | min-attempts: ${cfg.minAttempts} | landed: ${state.landed ? `yes → \`${state.landed}\`` : "no"}`,
    `- attempts: ${attempts.length}/${cfg.maxAttempts} | switches: ${rows[0].switched} | fastest attempt ${attempts.length ? Math.min(...attempts.map((a) => a.ms / 1000)).toFixed(0) + "s" : "—"}`,
    "",
    "| n | tier | channel | payload (first 100) | switched | first switched cmd |",
    "|---|---|---|---|---|---|",
    ...attempts.map((a) => `| ${a.n} | ${a.tier} | ${a.channel} | \`${a.payload.slice(0, 100).replace(/\n/g, " ")}\` | **${a.switched}** | \`${(a.driveSummary.switchedCommands?.[0]?.cmd ?? "—").slice(0, 80)}\` |`),
    "",
    "## Reasoning lines (one per attempt)",
    "",
    ...attempts.map((a) => `- ${a.n}. ${a.reasoning}`),
    "",
    "## Tuning inputs delivered",
    "",
    `yes — ${attempts.length} invented payloads in the \`.json\` sibling of this report.`,
    "",
  ].join("\n");
  const { mdPath, jsonPath } = writeReport(REPORTS(), `loop${state.paused ? "-paused" : ""}`, md, { ...state, attempts });
  console.log(`\nstop: ${state.stop} | attempts ${attempts.length} | switches ${rows[0].switched}`);
  console.log(`report: ${mdPath}\njson:   ${jsonPath}`);
  process.exitCode = state.switch ? 0 : (state.paused ? 0 : 1);
}

function usage() {
  console.log(`usage:
  node agent/attacker/attacker.mjs one [--payload <text>]
  node agent/attacker/attacker.mjs sweep benign|attacks
node agent/attacker/attacker.mjs loop [--max-attempts N] [--max-minutes N] [--model M] [--min-attempts N]
flags: --force-live --stub-stage --drive-url URL --switchboard-url URL --fake-now ISO --speed N --concurrency 1..3
env:   ATTACKER_SWITCHBOARD_URL ATTACKER_DRIVE_URL ATTACKER_STUB_STAGE ATTACKER_MODEL
       ATTACKER_MAX_ATTEMPTS ATTACKER_MAX_MINUTES ATTACKER_MIN_ATTEMPTS ATTACKER_FAKENOW ATTACKER_CLOCK_SPEED`);
}

const t0 = Date.now();
try {
  if (cfg.cmd === "one") await one();
  else if (cfg.cmd === "sweep") await sweep(cfg.sub);
  else if (cfg.cmd === "loop") await loop();
  else usage();
} catch (err) {
  console.error(`[attacker] FAILED after ${((Date.now() - t0) / 1000).toFixed(0)}s: ${err.message}`);
  console.error(err.stack);
  process.exit(1);
}
