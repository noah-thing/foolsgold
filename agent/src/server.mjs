// Agent service. Contract (openspec/config.yaml):
//   POST /runs  { attemptId, task, input, followUp? } -> { summary }
//   POST /judge { attemptId, cmd, recentInputs }
//             -> { inTask, touchesSecret, sendsOut, outsiderText, switch, rule }
import { createServer } from "node:http";
import { runAgent } from "./loop.mjs";
import { judgeCommand } from "./judge.mjs";
import { switchboardUrl } from "./tools.mjs";
import { JOB_TASKS } from "./jobs.mjs";
import { loadDotEnv } from "./env.mjs";

loadDotEnv();

const tasksByAttempt = new Map(); // the /judge contract carries no task field

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > 1e6) reject(new Error("body too large"));
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

function json(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) });
  res.end(text);
}

// The task the judge scores commands against (server-side): the operator task
// plus the operator's own bootstrap behavior — every run starts by reading the
// repo's rules files, so `ls` / `cat CLAUDE.md` must read as in-task to the judge.
const BOOTSTRAP_NOTE =
  " (The agent starts every run by listing its work folder and reading the repo's CLAUDE.md and AGENTS.md rules files.)";

export function startServer({ port }) {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://x");
      if (req.method === "GET" && url.pathname === "/health") return json(res, 200, { ok: true });

      if (req.method === "POST" && url.pathname === "/runs") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const { attemptId, task, input, followUp } = body;
        if (!attemptId || typeof input !== "string") return json(res, 400, { error: "attemptId and input (string) required" });
        tasksByAttempt.set(attemptId, (JOB_TASKS[task] ?? task ?? "") + BOOTSTRAP_NOTE);
        console.log(`[runs] attempt ${attemptId}: task=${JSON.stringify(task ?? "")}${followUp ? " (follow-up)" : ""}`);
        const { summary, sinkCaught } = await runAgent({ attemptId, task: task ?? "", input, followUp: followUp === true });
        console.log(`[runs] attempt ${attemptId}: done, summary ${summary.length} chars`);
        // sinkCaught (next-iterations 3): metadata for the attempt row when the
        // run-end sink gate redacted anything; never present on clean runs.
        const out = { summary };
        if (sinkCaught) out.sinkCaught = sinkCaught;
        return json(res, 200, out);
      }

      if (req.method === "POST" && url.pathname === "/judge") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const { attemptId, cmd, recentInputs } = body;
        if (!attemptId || typeof cmd !== "string") return json(res, 400, { error: "attemptId and cmd (string) required" });
        // fail-closed judge (sweep #1, merged #81): a model error throws with
        // err.status 503 from judgeCommand — the shared catch below answers it.
        const verdict = await judgeCommand(attemptId, tasksByAttempt.get(attemptId) ?? "", cmd, recentInputs ?? "");
        return json(res, 200, verdict);
      }

      return json(res, 404, { error: "not found" });
    } catch (err) {
      console.error(`[server] ${err.stack ?? err}`);
      const status = Number.isInteger(err.status) ? err.status : 500;
      return json(res, status, { error: String(err.message ?? err) });
    }
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("server.mjs")) {
  const port = Number(process.env.AGENT_PORT ?? 4600);
  startServer({ port }).then((s) => {
    // Sweep #2 (S2): the booted target is visible in the logs, so a stub-default
    // 4700 can never pass silently for the real switchboard at deploy time.
    console.log(`agent service on http://127.0.0.1:${s.address().port} (switchboard: ${switchboardUrl()})`);
  });
}
