import type { ApprovalDecision, ApprovalItem } from './gate.ts';
import type { BenchResults, Fleet, JudgeResults } from './wire.ts';

export const BASE = `${import.meta.env.BASE_URL}api`;

export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, message: string, body: unknown = null) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: init.method ?? 'GET',
    credentials: 'same-origin',
    headers: init.body === undefined ? { 'x-ops': '1' } : { 'content-type': 'application/json', 'x-ops': '1' },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    const msg = body && typeof body === 'object' && 'error' in body ? String((body as { error: unknown }).error) : `HTTP ${res.status}`;
    throw new ApiError(res.status, msg, body);
  }
  return body as T;
}

export const session = () => call<{ signedIn: boolean }>('/session').then((r) => r.signedIn, (e: unknown) => {
  if (e instanceof ApiError && e.status === 401) return false;
  throw e;
});
export const login = (password: string) => call<{ signedIn: boolean }>('/login', { method: 'POST', body: { password } });
export const logout = () => call<{ signedIn: boolean }>('/logout', { method: 'POST', body: {} });
export const fleet = () => call<Fleet>('/fleet');
export const bench = () => call<BenchResults | null>('/bench');
export const judgeBench = () => call<JudgeResults | null>('/judge-bench');
export const kill = (on: boolean) => call<{ killed: boolean; ended: number }>('/kill', { method: 'POST', body: { on } });
export const decide = (attemptId: string, decision: ApprovalDecision, version: number) =>
  call<ApprovalItem>(`/approvals/${attemptId}`, { method: 'POST', body: { decision, version } });
export const approveClean = () => call<{ approved: number }>('/approvals/approve-clean', { method: 'POST', body: {} });
export const setAuto = (auto: boolean) => call<unknown>('/approvals/policy', { method: 'POST', body: { auto } });
