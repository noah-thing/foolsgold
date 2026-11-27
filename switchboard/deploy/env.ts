import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const deployDir = dirname(fileURLToPath(import.meta.url));
export const repoRoot = join(deployDir, "..", "..");
export const hostsFile = join(deployDir, "data", "hosts.json");

// Reads KEY=value lines without overriding what the shell already exported.
export function loadEnv(path = join(repoRoot, ".env")): void {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return;
  }
  for (const line of text.split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    const [, key, value] = m ?? [];
    if (key && value !== undefined && process.env[key] === undefined) process.env[key] = value;
  }
}

export function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set (see .env.example)`);
  return v;
}
