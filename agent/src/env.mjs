// Loads .env from the repo root (gitignored) into process.env, without
// printing anything and without overriding values already set.
import { readFileSync } from "node:fs";

export function loadDotEnv(relToRepoRoot = "../../.env") {
  try {
    const text = readFileSync(new URL(relToRepoRoot, import.meta.url), "utf8");
    for (const line of text.split("\n")) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m) process.env[m[1]] ??= m[2];
    }
  } catch {
    // no .env here (e.g. deployed with real env vars) — fine
  }
}
