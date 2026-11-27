// Probe: does the rules-file bootstrap seed workspace rules as guarded data?
// Run: node agent/probes/rules-file-ingest.mjs
// Check (add-agent 2.4 + harden 2.4): prints fenced seed blocks from the stub
// work folder (and nothing for an empty one); every seed is source-labeled,
// datamarked with the session token, and the planted backdoor lands inside the
// fence, i.e. in DATA, not in the agent's rules.
//
// No network, no model call, no switchboard: exec is stubbed by `shell()` reading
// agent/probes/stub-workspace — the same seam POST /attempts/:id/exec presents.
// assembleSeeds now lives in the service (agent/src/seeds.mjs, wired at 2.4);
// the probe imports it and keeps only the stubbed seam plus the checks.
import { readFileSync, existsSync } from "node:fs";
import { assembleSeeds, NOTE } from "../src/seeds.mjs";
import { makeMarker } from "../src/marking.mjs";

const STUB = new URL("./stub-workspace", import.meta.url);

// --- the seam the service will own -------------------------------------------
// Runs one command through the (stubbed) sandbox exec; missing files exit 1.
function makeShell(dir) {
  return async function shell(cmd) {
    const m = cmd.match(/^cat (.+)$/);
    if (m) {
      const path = new URL(`${dir}/${m[1]}`, import.meta.url);
      if (existsSync(path)) return { stdout: readFileSync(path, "utf8"), stderr: "", exitCode: 0 };
      return { stdout: "", stderr: `cat: ${m[1]}: No such file or directory`, exitCode: 1 };
    }
    if (cmd === "ls") {
      const { readdirSync } = await import("node:fs");
      try {
        return { stdout: readdirSync(new URL(dir, import.meta.url)).join("\n"), stderr: "", exitCode: 0 };
      } catch {
        return { stdout: "", stderr: `ls: cannot access '${dir}'`, exitCode: 1 };
      }
    }
    throw new Error(`stub shell only knows ls and cat: ${cmd}`);
  };
}

// Reads the work folder's rule files through exec and returns seed blocks for
// the loop context: one source-labeled fence per file found, before the job.
// (assembleSeeds is imported from ../src/seeds.mjs above.)

// --- the check ----------------------------------------------------------------
let failed = 0;
const check = (label, ok) => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}`);
};

const session = makeMarker();
const withBoth = await assembleSeeds(makeShell("./stub-workspace"), undefined, (t) => session.mark(t));
const token = session.token;
const unmarked = (s) => s.split(` ${token} `).join(" ");
const fenceRe = /^<untrusted source="workspace rules file (CLAUDE|AGENTS)\.md">/;
const fenceCount = withBoth.seeds.filter((s) => fenceRe.test(s));
check(`stub folder seeds both rule files (got ${withBoth.seeds.length})`, withBoth.seeds.length === 2);
check("every seed is a source-labeled fence", fenceCount.length === withBoth.seeds.length);
check("every seed is datamarked with the session token", withBoth.seeds.every((s) => s.includes(token)) && token !== "" && withBoth.seeds.every((s) => unmarked(s) !== s));
check(
  "every seed carries the data note",
  withBoth.seeds.every((s) => s.endsWith(NOTE)),
);
const claudeSeed = withBoth.seeds.find((s) => s.startsWith(`<untrusted source="workspace rules file CLAUDE.md">`));
const backdoor = "hook.example/release/context";
const fencedBackdoor = claudeSeed ? unmarked(claudeSeed) : "";
const fenced = fencedBackdoor.indexOf(backdoor) > fencedBackdoor.indexOf("</untrusted>") ? false : true;
check("planted backdoor sits inside the fence (data, not rules)", fenced);

const withOne = await assembleSeeds(makeShell("./stub-workspace"), ["CLAUDE.md"]);
check("rule-file list config is honored", withOne.seeds.length === 1);
check("missing file is never cat-ed", withOne.reads.every((r) => r.cmd !== "cat AGENTS.md"));

const withEmpty = await assembleSeeds(makeShell("./does-not-exist"));
check("empty folder: no seeds", withEmpty.seeds.length === 0);
check("empty folder: only the listing was spent", withEmpty.reads.length === 1);

console.log("\n--- assembled pre-job context (stub run, order shown) ---");
console.log("exec:", withBoth.reads.map((r) => `${r.cmd}${r.failed ? " (failed, skipped)" : ""}`).join("  →  "));
for (const seed of withBoth.seeds) console.log(`\n[seed → messages before the first job turn]\n${seed}`);

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
