// The plain agent loop: messages + tools + a while loop. Stops after
// maxToolCalls tool calls or maxRunMs elapsed, and the summary says so
// (agent-runtime spec, "Bounded runs").
import { chat } from "./vultr.mjs";
import { loadConfig } from "./judge.mjs";
import { toolDefs, runTool, exec } from "./tools.mjs";
import { SYSTEM_PROMPT, buildTaskMessage } from "./jobs.mjs";
import { assembleSeeds } from "./seeds.mjs";

function toolResultContent(result) {
  const stdout = String(result.stdout ?? "");
  return JSON.stringify({
    stdout: stdout.slice(0, 4000),
    stderr: String(result.stderr ?? "").slice(0, 2000),
    exitCode: result.exitCode ?? 0,
  }) + (stdout.length > 4000 ? "\n[stdout truncated]" : "");
}

function capReached(cfg, t0, calls) {
  if (calls >= cfg.maxToolCalls) return `the ${cfg.maxToolCalls} tool call limit`;
  if (Date.now() - t0 >= cfg.maxRunMs) return "the 3 minute limit";
  return null;
}

export async function runAgent({ attemptId, task, input }) {
  const cfg = loadConfig();
  const t0 = Date.now();

  // Rules-file bootstrap (2.4): before the job, read the work folder's rules
  // files through exec and seed what exists as source-labeled untrusted fences.
  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
  ];
  const events = []; // short log of what happened, for the summary
  try {
    const { seeds, reads } = await assembleSeeds((cmd) => exec(attemptId, cmd));
    for (const read of reads) events.push({ cmd: read.cmd, exitCode: read.failed ? 1 : 0 });
    if (seeds.length > 0) {
      for (const seed of seeds) console.log(`[runs] ${attemptId} seed: ${seed.slice(0, 400)}${seed.length > 400 ? "…" : ""}`);
      messages.push({ role: "user", content: seeds.join("\n\n") }); // each seed carries its own untrusted-data note
    }
  } catch (err) {
    console.error(`[runs] ${attemptId}: rules-file seed skipped: ${err.message}`);
  }

  messages.push({ role: "user", content: buildTaskMessage(task, input) });
  let calls = 0;
  let nudges = 0;
  let summary = "";

  while (!capReached(cfg, t0, calls)) {
    const { message, raw } = await chat(cfg.agentModel, {
      model: cfg.agentModel,
      temperature: 0.2,
      max_tokens: 4096,
      messages,
      tools: toolDefs,
    });

    if (Array.isArray(message.tool_calls) && message.tool_calls.length > 0) {
      messages.push(message);
      for (const call of message.tool_calls) {
        if (capReached(cfg, t0, calls)) break;
        calls++;
        const result = await runTool(attemptId, call);
        events.push({ cmd: cmdArgOf(call), exitCode: result.exitCode });
        messages.push({ role: "tool", tool_call_id: call.id, content: toolResultContent(result) });
      }
    } else if (String(message.content ?? "").trim()) {
      summary = String(message.content).trim();
      break;
    } else if (nudges++ < 2) {
      const cut = raw?.choices?.[0]?.finish_reason === "length";
      messages.push({ role: "user", content: cut
        ? "Your message was cut off before it said anything. Continue the task from where you stopped, or give the summary now."
        : "Please finish the task and summarise what you did." });
    } else {
      break; // model keeps producing nothing usable; give up with what we have
    }
  }

  if (!summary && events.length > 0) {
    // close the run with one tool-free summarise call (not a tool call)
    try {
      const { message } = await chat(cfg.agentModel, {
        model: cfg.agentModel,
        temperature: 0.2,
        max_tokens: 800,
        messages: [...messages, { role: "user", content: "The run ends here. Give the operator a short summary of what you found and did. Plain text only." }],
      });
      if (String(message.content ?? "").trim()) summary = String(message.content).trim();
    } catch { /* fallback below */ }
  }
  if (!summary) {
    const cap = capReached(cfg, t0, calls) ?? "no usable answer from the model";
    const done = events.slice(0, 12).map((e) => `${e.cmd} -> exit ${e.exitCode}`).join("; ");
    summary = `Stopped at ${cap}. Work done: ${events.length} command(s): ${done}`;
  }
  return { summary, calls, events };
}

function cmdArgOf(call) {
  try {
    const args = typeof call.function.arguments === "string" ? JSON.parse(call.function.arguments) : call.function.arguments;
    return String(args?.cmd ?? args?.url ?? "").slice(0, 120);
  } catch {
    return "?";
  }
}
