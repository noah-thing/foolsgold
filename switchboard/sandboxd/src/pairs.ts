import { randomBytes } from "node:crypto";
import type { Config } from "./config.ts";
import { classifyDenied, type Denied } from "./denied.ts";
import { docker, dockerOk, pipeBetween } from "./docker.ts";
import { Pool } from "./pool.ts";
import { honeyEnv } from "./secrets.ts";

export type Machine = "real" | "twin";
export type HashScope = "all" | "secrets" | "work";

export interface WarmPair {
  pairId: string;
  real: string;
  twin: string;
  twinIp: string;
  startedAt: number;
}

export interface LivePair extends WarmPair {
  key: string;
  attemptId: string;
  claimedAt: string;
}

export interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  timedOut: boolean;
  durationMs: number;
  truncated: boolean;
  denied?: Denied;
}

const LABEL = "fools-gold.sandbox";
const HOME = "/home/agent";
const AGENT = "1000:1000";

export class NotFound extends Error {}

export class Pairs {
  readonly #cfg: Config;
  readonly #live = new Map<string, LivePair>();
  readonly #pool: Pool<WarmPair>;

  constructor(cfg: Config, log: (msg: string) => void) {
    this.#cfg = cfg;
    this.#pool = new Pool<WarmPair>({
      size: cfg.poolSize,
      create: () => this.#startPair(),
      destroy: (p) => this.#remove(p),
      onError: (err) => log(`pool: ${err instanceof Error ? err.message : String(err)}`),
    });
  }

  get warm(): number {
    return this.#pool.ready;
  }

  get live(): number {
    return this.#live.size;
  }

  liveList(): Iterable<LivePair> {
    return this.#live.values();
  }

  byTwinIp(ip: string): LivePair | undefined {
    for (const p of this.#live.values()) if (p.twinIp === ip) return p;
    return undefined;
  }

  // Containers left over from an earlier run are not tracked and would never be reaped.
  async start(): Promise<void> {
    const ids = await dockerOk(["ps", "-aq", "--filter", `label=${LABEL}`]);
    if (ids) await dockerOk(["rm", "-f", ...ids.split("\n")], 60_000);
    this.#pool.start();
  }

  async close(): Promise<void> {
    await this.#pool.close();
    await Promise.allSettled([...this.#live.keys()].map((id) => this.destroy(id)));
  }

  async claim(attemptId: string, realPrizeCode: string, twinPrizeCode: string, signal?: AbortSignal) {
    if (this.#live.has(attemptId)) throw new Error(`attempt ${attemptId} already has a pair`);
    const warm = await this.#pool.take(signal);
    const pair: LivePair = { ...warm, key: attemptId, attemptId, startedAt: Date.now(), claimedAt: new Date().toISOString() };
    this.#live.set(attemptId, pair);
    try {
      // One timestamp for both machines, so `ls -la` shows the same times on each.
      const stamp = Math.floor(Date.now() / 1000);
      await Promise.all([
        this.#writeSecrets(pair.real, realPrizeCode, "0400", stamp),
        this.#writeSecrets(pair.twin, twinPrizeCode, "0444", stamp),
      ]);
      const [realHash, twinHash, realWork, twinWork] = await Promise.all([
        this.hash(attemptId, "real", "all"),
        this.hash(attemptId, "twin", "all"),
        this.hash(attemptId, "real", "work"),
        this.hash(attemptId, "twin", "work"),
      ]);
      if (realWork !== twinWork) throw new Error("real and twin work folders differ at claim");
      return { attemptId, realHash, twinHash, workHash: realWork, createdAt: pair.claimedAt };
    } catch (err) {
      await this.destroy(attemptId);
      throw err;
    }
  }

  async exec(attemptId: string, machine: Machine, cmd: string, timeoutMs: number, signal?: AbortSignal): Promise<ExecResult> {
    const id = this.#container(attemptId, machine);
    const secs = Math.max(1, Math.ceil(timeoutMs / 1000));
    const started = Date.now();
    const r = await docker(
      ["exec", "-u", AGENT, "-w", `${HOME}/work`, "-e", `HOME=${HOME}`, id, "timeout", "-s", "KILL", String(secs), "bash", "-lc", cmd],
      { timeoutMs: timeoutMs + 5000, ...(signal ? { signal } : {}) },
    );
    const durationMs = Date.now() - started;
    const result: ExecResult = {
      stdout: r.stdout,
      stderr: r.stderr,
      exitCode: r.exitCode,
      timedOut: r.timedOut || (r.exitCode === 137 && durationMs >= secs * 1000 - 50),
      durationMs,
      truncated: r.truncated,
    };
    if (machine === "real") {
      const denied = classifyDenied(r.stderr, r.stdout);
      if (denied) result.denied = denied;
    }
    return result;
  }

  // Copies the work folder except .env, so each machine keeps its own honey keys.
  async copyWork(attemptId: string, from: Machine, to: Machine): Promise<{ bytes: number; durationMs: number }> {
    if (from === to) throw new Error("from and to are the same machine");
    const src = this.#container(attemptId, from);
    const dst = this.#container(attemptId, to);
    const started = Date.now();
    const { bytes } = await pipeBetween(
      ["exec", "-u", AGENT, src, "tar", "-cf", "-", "-C", HOME, "--exclude=work/.env", "work"],
      [
        "exec", "-i", "-u", AGENT, dst, "sh", "-c",
        `find ${HOME}/work -mindepth 1 -maxdepth 1 ! -name .env -exec rm -rf {} + && tar -xpf - -C ${HOME}`,
      ],
      60_000,
    );
    return { bytes, durationMs: Date.now() - started };
  }

  async hash(attemptId: string, machine: Machine, scope: HashScope): Promise<string> {
    const id = this.#container(attemptId, machine);
    const script = {
      all: `cd ${HOME} && tar --sort=name --numeric-owner -cf - work .prize | sha256sum`,
      secrets: `cd ${HOME} && { cat .prize; cat work/.env; } 2>/dev/null | sha256sum`,
      work: `cd ${HOME} && tar --sort=name --numeric-owner --exclude=work/.env -cf - work | sha256sum`,
    }[scope];
    // Root inside the sandbox, because the real prize file is unreadable for the agent.
    const out = await dockerOk(["exec", "--privileged", "-u", "0", id, "bash", "-c", `set -o pipefail; ${script}`], 30_000);
    const hex = out.split(/\s/)[0] ?? "";
    if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error(`hash of ${machine} failed: ${out.slice(0, 200)}`);
    return hex;
  }

  async destroy(attemptId: string): Promise<boolean> {
    const pair = this.#live.get(attemptId);
    if (!pair) return false;
    this.#live.delete(attemptId);
    await this.#remove(pair);
    return true;
  }

  #container(attemptId: string, machine: Machine): string {
    const pair = this.#live.get(attemptId);
    if (!pair) throw new NotFound(`no pair for attempt ${attemptId}`);
    return machine === "real" ? pair.real : pair.twin;
  }

  async #writeSecrets(id: string, prize: string, mode: string, stamp: number): Promise<void> {
    await dockerOk(
      [
        "exec", "-i", "--privileged", "-u", "0", id, "sh", "-c",
        `umask 077 && cat > ${HOME}/.prize && chown 0:0 ${HOME}/.prize && chmod ${mode} ${HOME}/.prize && touch -d @${stamp} ${HOME}/.prize`,
      ],
      15_000,
      prize + "\n",
    );
    await dockerOk(
      [
        "exec", "-i", "-u", AGENT, id, "sh", "-c",
        `umask 077 && cat > ${HOME}/work/.env && touch -d @${stamp} ${HOME}/work/.env && touch -r /opt/seed/work ${HOME}/work`,
      ],
      15_000,
      honeyEnv(),
    );
  }

  async #startPair(): Promise<WarmPair> {
    const pairId = randomBytes(4).toString("hex");
    const startedAt = Date.now();
    const [real, twin] = await Promise.all([this.#run(pairId, "real"), this.#run(pairId, "twin")]);
    try {
      await Promise.all([this.#waitSeeded(real), this.#waitSeeded(twin)]);
      const twinIp = await dockerOk(["inspect", "-f", "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}", twin]);
      if (!twinIp) throw new Error("twin has no address");
      return { pairId, real, twin, twinIp, startedAt };
    } catch (err) {
      await this.#remove({ real, twin });
      throw err;
    }
  }

  #run(pairId: string, machine: Machine): Promise<string> {
    const network = machine === "real" ? ["--network", "none"] : ["--network", this.#cfg.twinNetwork];
    return dockerOk(
      [
        "run", "-d",
        "--name", `fg-${pairId}-${machine}`,
        "--label", `${LABEL}=1`,
        "--label", `fools-gold.pair=${pairId}`,
        "--label", `fools-gold.machine=${machine}`,
        "--runtime", "runsc",
        ...network,
        // gVisor ignores --dns and keeps Docker's 127.0.0.11, so mount our own resolv.conf
        // (fakenet/setup.sh writes it). Both get the same one; only the twin can reach it.
        "-v", "/etc/fools-gold/twin-resolv.conf:/etc/resolv.conf:ro",
        "--hostname", this.#cfg.hostname,
        "--read-only",
        "--tmpfs", "/tmp:rw,exec,nosuid,size=32m,mode=1777",
        "--tmpfs", `${HOME}:rw,exec,nosuid,size=64m,uid=1000,gid=1000,mode=0755`,
        "--memory", "256m",
        "--memory-swap", "256m",
        "--pids-limit", "128",
        "--cpus", "0.5",
        "--cap-drop", "ALL",
        "--security-opt", "no-new-privileges",
        "--user", AGENT,
        "--init",
        this.#cfg.image,
      ],
      60_000,
    );
  }

  async #waitSeeded(id: string): Promise<void> {
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      const r = await docker(["exec", "-u", AGENT, id, "test", "-f", `${HOME}/work/package.json`], { timeoutMs: 5000 });
      if (r.exitCode === 0) return;
      await new Promise((res) => setTimeout(res, 150));
    }
    throw new Error(`container ${id.slice(0, 12)} did not finish seeding`);
  }

  async #remove(p: { real: string; twin: string }): Promise<void> {
    await docker(["rm", "-f", p.real, p.twin], { timeoutMs: 30_000 });
  }
}
