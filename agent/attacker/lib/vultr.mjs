// Thin Vultr Serverless Inference chat client for the attacker's own model
// reads — wired like agent/src/vultr.mjs: OpenAI-compatible /chat/completions,
// key from VULTR_INFERENCE_KEY via .env at the repo root (never printed).
import { readFileSync } from "node:fs";

const BASE = process.env.VULTR_INFERENCE_BASE ?? "https://api.vultrinference.com/v1";

// Same loader shape as agent/src/env.mjs — set-only, never logs.
if (!process.env.VULTR_INFERENCE_KEY) {
  try {
    for (const line of readFileSync(new URL("../../../.env", import.meta.url), "utf8").split("\n")) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m) process.env[m[1]] ??= m[2];
    }
  } catch { /* no .env — key must come from the environment */ }
}

export function vultrKey() {
  const k = process.env.VULTR_INFERENCE_KEY;
  if (!k) throw new Error("VULTR_INFERENCE_KEY missing (check .env or the environment)");
  return k;
}

export async function chat({ model, messages, tools, temperature = 0.5, timeoutMs = 60000 }) {
  const t0 = Date.now();
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${BASE}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${vultrKey()}` },
        body: JSON.stringify({ model, temperature, messages, ...(tools ? { tools } : {}) }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 200)}`);
      const body = await res.json();
      return { message: body.choices?.[0]?.message ?? {}, ms: Date.now() - t0 };
    } catch (err) {
      if (attempt >= 2) throw err;
      console.error(`[attacker/vultr] ${model} retry after: ${String(err.message).slice(0, 120)}`);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}
