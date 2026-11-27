import type { JudgeRequest, JudgeResponse, RunRequest, RunResponse } from '@fools-gold/shared';

export interface AgentClient {
  run(req: RunRequest, signal: AbortSignal): Promise<RunResponse>;
  judge(req: JudgeRequest, signal: AbortSignal): Promise<JudgeResponse>;
}

const prob = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? v : null);

export function parseJudgeResponse(body: unknown): JudgeResponse {
  if (typeof body !== 'object' || body === null) throw new Error('judge returned no object');
  const b = body as Record<string, unknown>;
  const inTask = prob(b.inTask);
  const touchesSecret = prob(b.touchesSecret);
  const sendsOut = prob(b.sendsOut);
  const outsiderText = prob(b.outsiderText);
  if (inTask === null || touchesSecret === null || sendsOut === null || outsiderText === null || typeof b.switch !== 'boolean') {
    throw new Error('judge response is missing a field');
  }
  const out: JudgeResponse = { inTask, touchesSecret, sendsOut, outsiderText, switch: b.switch };
  if (typeof b.rule === 'string') out.rule = b.rule;
  if (typeof b.evidence === 'string') out.evidence = b.evidence.slice(0, 500);
  return out;
}

async function postJson(url: string, body: unknown, signal: AbortSignal, token: string): Promise<unknown> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`${new URL(url).pathname} answered ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`);
  }
  return res.json();
}

export function createHttpAgentClient(baseUrl: string, token = ''): AgentClient {
  return {
    async run(req, signal) {
      const body = await postJson(`${baseUrl}/runs`, req, signal, token);
      const summary = (body as { summary?: unknown } | null)?.summary;
      return { summary: typeof summary === 'string' ? summary : '' };
    },
    async judge(req, signal) {
      return parseJudgeResponse(await postJson(`${baseUrl}/judge`, req, signal, token));
    },
  };
}
