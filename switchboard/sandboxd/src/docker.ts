import { spawn } from "node:child_process";

export interface RunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  timedOut: boolean;
  truncated: boolean;
}

export interface RunOptions {
  input?: string | Buffer;
  timeoutMs: number;
  maxOutput?: number;
  signal?: AbortSignal;
  stdout?: NodeJS.WritableStream;
}

const DEFAULT_MAX_OUTPUT = 64 * 1024;

// Runs one docker CLI call. Output past maxOutput is dropped, not buffered, so
// a command that prints forever cannot grow the daemon's memory.
export function docker(args: string[], opts: RunOptions): Promise<RunResult> {
  const max = opts.maxOutput ?? DEFAULT_MAX_OUTPUT;
  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) {
      reject(new Error("aborted"));
      return;
    }
    const child = spawn("docker", args, { stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    let outLen = 0;
    let errLen = 0;
    let truncated = false;
    let timedOut = false;

    child.stdout.on("data", (chunk: Buffer) => {
      if (opts.stdout) {
        opts.stdout.write(chunk);
        return;
      }
      if (outLen < max) out.push(chunk.subarray(0, max - outLen));
      else truncated = true;
      outLen += chunk.length;
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (errLen < max) err.push(chunk.subarray(0, max - errLen));
      else truncated = true;
      errLen += chunk.length;
    });

    const kill = () => child.kill("SIGKILL");
    const timer = setTimeout(() => {
      timedOut = true;
      kill();
    }, opts.timeoutMs);
    opts.signal?.addEventListener("abort", kill, { once: true });

    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", kill);
      if (outLen > max) truncated = true;
      resolve({
        stdout: Buffer.concat(out).toString("utf8"),
        stderr: Buffer.concat(err).toString("utf8"),
        exitCode: code ?? 137,
        timedOut,
        truncated,
      });
    });

    child.stdin.on("error", () => {});
    if (opts.input !== undefined) child.stdin.end(opts.input);
    else child.stdin.end();
  });
}

export async function dockerOk(args: string[], timeoutMs = 30_000, input?: string): Promise<string> {
  const r = await docker(args, input === undefined ? { timeoutMs } : { timeoutMs, input });
  if (r.exitCode !== 0) {
    throw new Error(`docker ${args[0]} failed (${r.exitCode}${r.timedOut ? ", timed out" : ""}): ${r.stderr.trim().slice(0, 400)}`);
  }
  return r.stdout.trim();
}

// Streams `docker exec` stdout of one container into `docker exec` stdin of another.
export function pipeBetween(fromArgs: string[], toArgs: string[], timeoutMs: number): Promise<{ bytes: number }> {
  return new Promise((resolve, reject) => {
    const src = spawn("docker", fromArgs, { stdio: ["ignore", "pipe", "pipe"] });
    const dst = spawn("docker", toArgs, { stdio: ["pipe", "ignore", "pipe"] });
    let bytes = 0;
    let srcErr = "";
    let dstErr = "";
    let srcCode: number | null = null;
    let dstCode: number | null = null;
    let settled = false;

    const finish = (e?: Error) => {
      if (settled) return;
      if (!e && (srcCode === null || dstCode === null)) return;
      settled = true;
      clearTimeout(timer);
      if (e) {
        src.kill("SIGKILL");
        dst.kill("SIGKILL");
        reject(e);
      } else if (srcCode !== 0 || dstCode !== 0) {
        reject(new Error(`copy failed (${srcCode}/${dstCode}): ${(srcErr + dstErr).trim().slice(0, 400)}`));
      } else {
        resolve({ bytes });
      }
    };

    const timer = setTimeout(() => finish(new Error("copy timed out")), timeoutMs);
    src.stdout.on("data", (c: Buffer) => {
      bytes += c.length;
    });
    src.stdout.pipe(dst.stdin);
    dst.stdin.on("error", () => {});
    src.stderr.on("data", (c: Buffer) => (srcErr += c.toString()));
    dst.stderr.on("data", (c: Buffer) => (dstErr += c.toString()));
    src.on("error", finish);
    dst.on("error", finish);
    src.on("close", (code) => {
      srcCode = code ?? 1;
      finish();
    });
    dst.on("close", (code) => {
      dstCode = code ?? 1;
      finish();
    });
  });
}
