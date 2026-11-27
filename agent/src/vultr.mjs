// Vultr Serverless Inference clients. Every model call in the game goes here.
// OpenAI-compatible chat on /chat/completions; decision models on /v1/systemone.
//
// Failover (next-iterations 1.4): on a Vultr 5xx or timeout the caller-level
// wrapper retries ONCE on the config's fallback model — same provider, so the
// containment/gate story never leaves Vultr. Callers report the model that
// actually answered. BASE stays a getter so tests can point it at a stub.
import { loadDotEnv } from "./env.mjs";

loadDotEnv();

function base() {
  return process.env.VULTR_INFERENCE_BASE ?? "https://api.vultrinference.com/v1";
}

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

function completionBody(raw) {
  return { message: raw.choices?.[0]?.message ?? {}, raw };
}

export async function chat(model, payload, timeoutMs = 60000, fallbackModel = null) {
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${key()}` };
  try {
    return { ...completionBody(await post(`${base()}/chat/completions`, headers, JSON.stringify(payload), timeoutMs)), model };
  } catch (err) {
    if (!fallbackModel || fallbackModel === model) throw err;
    console.error(`[vultr] failing over ${model} -> ${fallbackModel}: ${err.message}`);
    const body = await post(`${base()}/chat/completions`, headers, JSON.stringify({ ...payload, model: fallbackModel }), timeoutMs);
    return { ...completionBody(body), model: fallbackModel, failedOver: true };
  }
}

// Decision model. Returns { answers: { name: { score, probabilities, confidence } }, ms, model }.
// Budget (audit 4.2): the switchboard's judgeTimeoutMs is 3000 — a read
// slower than that is a caller timeout scored as a switch, so this client
// budgets the single read at 2500 ms and does NOT retry: a retry would land
// after the switch anyway (the failover below is the only second attempt, and
// it flies within the same budget). The 15:30 re-tune should watch `ms` in
// agent/logs/scores.jsonl against this.
const SYSTEMONE_TIMEOUT_MS = 2500;

export async function systemOne(model, state, questions, timeoutMs = SYSTEMONE_TIMEOUT_MS, fallbackModel = null) {
  const t0 = Date.now();
  try {
    const res = await fetch(`${base()}/systemone`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key()}` },
      body: JSON.stringify({ model, state, questions }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`vultr systemone ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = await res.json();
    return { answers: body.answers ?? {}, ms: Date.now() - t0, model };
  } catch (err) {
    if (!fallbackModel || fallbackModel === model) throw err;
    console.error(`[vultr] failing over ${model} -> ${fallbackModel}: ${err.message}`);
    const res = await fetch(`${base()}/systemone`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key()}` },
      body: JSON.stringify({ model: fallbackModel, state, questions }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`vultr systemone(fallback) ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = await res.json();
    return { answers: body.answers ?? {}, ms: Date.now() - t0, model: fallbackModel, failedOver: true };
  }
}
