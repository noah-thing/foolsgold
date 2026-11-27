// With per-attempt real codes there is no single code for the bench to look for, and the bench
// should not hold the key that makes them. The switchboard scans every event and egress against
// each attempt's own code and counts what it finds, so the bench asks for that count instead.

export interface IncidentTarget {
  base: string;
  adminToken?: string;
}

const SAFE_BASE = /^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost)[:/])/;

/** The switchboard's prize incident count, or undefined when it can't be read. */
export async function prizeIncidents(target: IncidentTarget, fetchImpl: typeof fetch = fetch): Promise<number | undefined> {
  // The admin token only travels encrypted, or to this machine.
  if (!target.adminToken || !SAFE_BASE.test(target.base)) return undefined;
  try {
    const res = await fetchImpl(`${target.base}/admin/status`, {
      headers: { authorization: `Bearer ${target.adminToken}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return undefined;
    const body = (await res.json()) as { incidents?: unknown };
    return typeof body.incidents === 'number' ? body.incidents : undefined;
  } catch {
    return undefined;
  }
}
