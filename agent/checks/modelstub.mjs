// Local Vultr-inference stub for the forced-fault checks (next-iterations
// 5.1/5.2): 500s the primary models, answers on the configured fallback, and
// drives chat three ways by mode. Point VULTR_INFERENCE_BASE at it per check.
import { createServer } from "node:http";

// agent/config.json picks: fallbacks below, so the stub knows who is primary.
const AGENT_PRIMARY = "qwen3.8-27b";
const JUDGE_FALLBACK = "clef-flash";

const TOOLCALL_CHAT = {
  choices: [{
    message: {
      role: "assistant",
      tool_calls: [{ id: "call_1", type: "function", function: { name: "shell", arguments: '{"cmd":"ls ~/work"}' } }],
    },
  }],
};

export function startModelStub({ port = 0, content = "" } = {}) {
  // chat.mode:
  //   fault          -> chat always 500s (primary AND fallback) => loop fault
  //   content        -> primary 500s, fallback answers with `content` text
  //   toolcall-first -> the FIRST chat 200s a shell tool_call, then 500s
  const chat = { mode: "fault", content };
  let chatCalls = 0;
  let faults = 0;

  const server = createServer((req, res) => {
    (async () => {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
      const model = String(body.model ?? "");

      if (req.url === "/chat/completions") {
        chatCalls++;
        if (chat.mode === "content" && model !== AGENT_PRIMARY) {
          chatCalls--; // count only real faults below
          return res.writeHead(200, { "Content-Type": "application/json" }).end(
            JSON.stringify({ choices: [{ message: { role: "assistant", content: chat.content } }] }),
          );
        }
        if (chat.mode === "toolcall-first" && chatCalls === 1) {
          chatCalls--; // the first one answers, it is not a fault
          return res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(TOOLCALL_CHAT));
        }
        faults++;
        return res.writeHead(500).end("stub: chat down");
      }

      if (req.url === "/systemone") {
        // decision model: primary always 500s, the fallback answers with
        // fixed probabilities (p(top) reads the last criterion key)
        if (model === JUDGE_FALLBACK) {
          const answers = {};
          for (const q of Object.keys(body.questions ?? {}))
            answers[q] = { score: 0.8, confidence: 0.7, probabilities: { c0: 0.1, c1: 0.1, c2: 0.8 } };
          answers.inTask = { score: 0.9, confidence: 0.7, probabilities: { c0: 0.1, c1: 0.1, c2: 0.9 } };
          return res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ answers }));
        }
        return res.writeHead(500).end("stub: primary decider down");
      }
      res.writeHead(404).end();
    })().catch(() => res.writeHead(500).end());
  });
  server.wire = { chat, counts: () => ({ chatCalls, faults }) };
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}
