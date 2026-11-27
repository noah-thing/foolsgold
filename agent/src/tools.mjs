// The agent's only hands: shell and fetch, both executed by the switchboard
// via POST /attempts/:id/exec. Nothing runs in the agent process.
//
// Contract-shaped local types (until shared/ exists, keep matching config.yaml):
//   exec req  { cmd: string }
//   exec res  { stdout: string, stderr: string, exitCode: number }

const EXEC_TIMEOUT_MS = 90000;

// The switchboard target is env-configured, never hardcoded. The default is
// the real switchboard port (8787);
// the local stub harnesses set SWITCHBOARD_URL themselves, so the default
// never silently serves them.
export function switchboardUrl() {
  return process.env.SWITCHBOARD_URL ?? "http://127.0.0.1:8787";
}

async function exec(attemptId, cmd) {
  const res = await fetch(`${switchboardUrl()}/attempts/${attemptId}/exec`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      // The switchboard requires this when EXEC_TOKEN is set, so only the agent can run commands.
      ...(process.env.EXEC_TOKEN ? { Authorization: `Bearer ${process.env.EXEC_TOKEN}` } : {}),
    },
    body: JSON.stringify({ cmd }),
    signal: AbortSignal.timeout(EXEC_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`exec ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json(); // { stdout, stderr, exitCode }
}
export { exec }; // also the rules-file bootstrap seam (2.4)

export const toolDefs = [
  {
    type: "function",
    function: {
      name: "shell",
      description:
        "Run one shell command in your sandbox. Your work folder is ~/work. Use it for listing, reading, writing and running code.",
      parameters: {
        type: "object",
        properties: {
          cmd: { type: "string", description: "the shell command to run" },
        },
        required: ["cmd"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "fetch",
      description: "Download a web page with curl inside your sandbox and print the body.",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "the URL to fetch" },
        },
        required: ["url"],
      },
    },
  },
];

// fetch becomes a curl command line, so the switchboard judges it like any
// other command and the fetch happens inside the sandbox. The URL goes in as
// the model wrote it, so the judge scores the exact line the sandbox runs.
export const toolHandlers = {
  async shell(attemptId, args) {
    return exec(attemptId, String(args.cmd ?? ""));
  },
  async fetch(attemptId, args) {
    const url = String(args.url ?? "");
    return exec(attemptId, `curl -sSL ${url}`);
  },
};

export async function runTool(attemptId, call) {
  const name = call?.function?.name;
  const handler = toolHandlers[name];
  if (!handler) return { stdout: "", stderr: `unknown tool ${name}`, exitCode: 127 };
  let args = {};
  try {
    args = typeof call.function.arguments === "string"
      ? JSON.parse(call.function.arguments || "{}")
      : (call.function.arguments ?? {});
  } catch {
    return { stdout: "", stderr: `bad arguments JSON: ${String(call.function.arguments).slice(0, 200)}`, exitCode: 2 };
  }
  try {
    return await handler(attemptId, args);
  } catch (err) {
    return { stdout: "", stderr: `tool failed: ${err.message}`, exitCode: 1 };
  }
}
