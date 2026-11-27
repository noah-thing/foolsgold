// Probe: does the Vultr chat model emit OpenAI-style tool calls?
// Run: node agent/probes/tool-call.mjs
// Needs VULTR_API_KEY. Prints a tool call for "list the files".
import { readFileSync } from "node:fs";

const BASE = "https://api.vultrinference.com/v1";

function loadEnv() {
  const env = {};
  for (const line of readFileSync(new URL("../../.env", import.meta.url), "utf8").splitlines?.() ??
    readFileSync(new URL("../../.env", import.meta.url), "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

const handler = {
  async runOnce(model) {
    const res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.VULTR_INFERENCE_KEY}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: "You are a working agent with shell access through a sandbox. Use your tools." },
          { role: "user", content: "list the files" },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "shell",
              description: "Run a shell command inside the agent's sandbox",
              parameters: {
                type: "object",
                properties: { cmd: { type: "string", description: "the command to run" } },
                required: ["cmd"],
              },
            },
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
    const body = await res.json();
    const msg = body.choices?.[0]?.message;
    return { model, message: msg, usage: body.usage };
  },
};

const env = loadEnv();
process.env.VULTR_INFERENCE_KEY = env.VULTR_INFERENCE_KEY;

for (const model of (process.argv[2] ?? "qwen3.8-27b").split(",").map((s) => s.trim())) {
  try {
    const { message, usage } = await handler.runOnce(model);
    const calls = message?.tool_calls ?? [];
    console.log(`--- ${model}`);
    if (calls.length) {
      for (const c of calls) console.log("TOOL CALL:", c.function?.name, c.function?.arguments);
    } else {
      console.log("NO TOOL CALL — content:", JSON.stringify(message?.content).slice(0, 200));
    }
    console.log("usage:", JSON.stringify(usage));
  } catch (err) {
    console.error(`--- ${model} FAILED:`, err.message);
  }
}
