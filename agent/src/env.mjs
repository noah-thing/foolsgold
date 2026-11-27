// Loads .env from the repo root (gitignored) into process.env, without
// printing anything and without overriding values already set.
//
// Parser hygiene (audit 4.3): values are trimmed, one pair of matching
// surrounding quotes is stripped (FOO="quoted" must load as `quoted`, not
// `"quoted"` — 401s dressed up as "key missing"), and keys stay all-caps
// (lowercase lines are ignored rather than half-loaded).
import { readFileSync } from "node:fs";

export function parseDotEnvLine(line) {
  const m = String(line ?? "").match(/^([A-Z_]+)=(.*)$/);
  if (!m) return null;
  let value = m[2].trim();
  const q = value.length >= 2 ? value[0] : "";
  if ((q === '"' || q === "'") && value.endsWith(q)) value = value.slice(1, -1);
  return { key: m[1], value };
}

export function loadDotEnv(relToRepoRoot = "../../.env") {
  try {
    const text = readFileSync(new URL(relToRepoRoot, import.meta.url), "utf8");
    for (const line of text.split("\n")) {
      const parsed = parseDotEnvLine(line);
      if (parsed) process.env[parsed.key] ??= parsed.value;
    }
  } catch {
    // no .env here (e.g. deployed with real env vars) — fine
  }
}
