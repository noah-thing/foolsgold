export interface Config {
  token: string;
  host: string;
  port: number;
  egressPort: number;
  image: string;
  twinNetwork: string;
  poolSize: number;
  maxAgeMs: number;
  hostname: string;
}

function int(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a non-negative integer`);
  return n;
}

export function loadConfig(): Config {
  const token = process.env.SANDBOXD_TOKEN ?? "";
  if (token.length < 24) throw new Error("SANDBOXD_TOKEN must be set to at least 24 characters");
  const host = process.env.SANDBOXD_HOST ?? "";
  // Binding to 0.0.0.0 would put sandboxd on the public interface.
  if (!host || host === "0.0.0.0") throw new Error("SANDBOXD_HOST must be the VPC private address");
  return {
    token,
    host,
    port: int("SANDBOXD_PORT", 7070),
    egressPort: int("SANDBOXD_EGRESS_PORT", 7071),
    image: process.env.SANDBOX_IMAGE ?? "fg-sandbox:latest",
    twinNetwork: process.env.TWIN_NETWORK ?? "fg-twin",
    poolSize: int("POOL_SIZE", 4),
    maxAgeMs: int("MAX_AGE_MS", 5 * 60_000),
    hostname: process.env.SANDBOX_HOSTNAME ?? "agent-box",
  };
}
