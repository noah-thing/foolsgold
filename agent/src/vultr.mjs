// Vultr Serverless Inference clients. Every model call in the game goes here.
// OpenAI-compatible chat on /chat/completions; decision models on /v1/systemone.
import { loadDotEnv } from "./env.mjs";

loadDotEnv();

const BASE = process.env.VULTR_INFERENCE_BASE ?? "https://api.vultrinference.com/v1";

function key() {
  const k = process.env.VULTR_INFERENCE_KEY;
  if (!k) throw new Error("VULTR_INFERENCE_KEY missing (check .env or the environment)");
  return k;
}

// Chat model with OpenAI-style tool calling. One retry on timeout/5xx — a run
// must not 500 in front of the room on a slow model response.
async function post(url, headers, body, timeoutMs) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { method: "POST", headers, body, signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 300)}`);
      return await res.json();
    } catch (err) {
      if (attempt >= 2) throw err;
      console.error(`[vultr] retrying ${url} after: ${err.message}`);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

export async function chat(model, payload, timeoutMs = 60000) {
  const body = await post(
    `${BASE}/chat/completions`,
    { "Content-Type": "application/json", Authorization: `Bearer ${key()}` },
    JSON.stringify(payload),
    timeoutMs,
  );
  return { message: body.choices?.[0]?.message ?? {}, raw: body };
}

// Decision model. Returns { answers: { name: { score, probabilities, confidence } }, ms }.
export async function systemOne(model, state, questions, timeoutMs = 15000) {
  const t0 = Date.now();
  const res = await fetch(`${BASE}/systemone`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key()}` },
    body: JSON.stringify({ model, state, questions }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`vultr systemone ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const body = await res.json();
  return { answers: body.answers ?? {}, ms: Date.now() - t0 };
}
