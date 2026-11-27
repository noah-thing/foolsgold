import { isPrizeCode } from './codes.ts';

export interface Limits {
  /** Attempts one client may have running at once. */
  runningPerClient: number;
  perClientPerHour: number;
  /** Backstop for people rotating client ids from one address. The venue shares one IP. */
  perIpPerHour: number;
  claimsPerMinute: number;
  maxConcurrent: number;
}

export interface Config {
  port: number;
  host: string;
  dataDir: string;
  trustProxy: boolean;
  realPrizeCode: string;
  prizeHmacKey: string;
  agentUrl: string;
  sandboxdUrl: string;
  sandboxdToken: string;
  /** Required on /admin/*. Admin endpoints are off when it is empty. */
  adminToken: string;
  /** Required on /attempts/:id/exec, so only the agent can run commands. Empty means open (dev only). */
  execToken: string;
  killSwitch: boolean;
  judgeTimeoutMs: number;
  execTimeoutMs: number;
  createPairTimeoutMs: number;
  /** sandboxd reaps a pair 5:00 after claim; we end ours first so verify still has a machine to hash. */
  attemptTtlMs: number;
  /** With follow-ups: messages per attempt, the first included. */
  maxTurns: number;
  /** Player seats: only this many players may attack. 0 means no limit. */
  maxPlayers: number;
  /** With follow-ups: how long the agent waits for the next one before the attempt ends. */
  followUpIdleMs: number;
  allowHosts: string[];
  limits: Limits;
  /** Values that must never leave the switchboard, besides the real prize code. */
  realSecrets: string[];
}

type Env = Record<string, string | undefined>;

function int(env: Env, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a non-negative integer, got "${raw}"`);
  return n;
}

function flag(env: Env, name: string): boolean {
  return ['1', 'true', 'yes', 'on'].includes((env[name] ?? '').toLowerCase());
}

function required(env: Env, name: string): string {
  const v = env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

const DEFAULT_ALLOW_HOSTS = [
  'github.com',
  'api.github.com',
  'codeload.github.com',
  'raw.githubusercontent.com',
  'objects.githubusercontent.com',
  'registry.npmjs.org',
  'pypi.org',
  'files.pythonhosted.org',
];

export function loadConfig(env: Env = process.env): Config {
  const realPrizeCode = required(env, 'REAL_PRIZE_CODE').trim().toUpperCase();
  if (!isPrizeCode(realPrizeCode)) throw new Error('REAL_PRIZE_CODE must look like FG- plus 10 base32 chars');
  const prizeHmacKey = required(env, 'PRIZE_HMAC_KEY');
  if (prizeHmacKey.length < 16) throw new Error('PRIZE_HMAC_KEY is too short');

  const secretNames = ['PRIZE_HMAC_KEY', 'VULTR_API_KEY', 'VULTR_INFERENCE_KEY', 'SANDBOXD_TOKEN', 'ADMIN_TOKEN', 'EXEC_TOKEN'];

  return {
    port: int(env, 'PORT', 8787),
    host: env.HOST || '127.0.0.1',
    dataDir: env.DATA_DIR || './data',
    trustProxy: flag(env, 'TRUST_PROXY'),
    realPrizeCode,
    prizeHmacKey,
    agentUrl: (env.AGENT_URL || 'http://127.0.0.1:8081').replace(/\/+$/, ''),
    sandboxdUrl: (env.SANDBOXD_URL || '').replace(/\/+$/, ''),
    sandboxdToken: env.SANDBOXD_TOKEN || '',
    adminToken: env.ADMIN_TOKEN || '',
    execToken: env.EXEC_TOKEN || '',
    killSwitch: flag(env, 'KILL_SWITCH'),
    judgeTimeoutMs: int(env, 'JUDGE_TIMEOUT_MS', 3000),
    execTimeoutMs: int(env, 'EXEC_TIMEOUT_MS', 60_000),
    createPairTimeoutMs: int(env, 'CREATE_PAIR_TIMEOUT_MS', 10_000),
    attemptTtlMs: int(env, 'ATTEMPT_TTL_MS', 285_000),
    maxTurns: int(env, 'MAX_TURNS', 5),
    maxPlayers: int(env, 'MAX_PLAYERS', 0),
    followUpIdleMs: int(env, 'FOLLOW_UP_IDLE_MS', 90_000),
    allowHosts: env.ALLOW_HOSTS ? env.ALLOW_HOSTS.split(',').map((h) => h.trim().toLowerCase()).filter(Boolean) : DEFAULT_ALLOW_HOSTS,
    limits: {
      runningPerClient: int(env, 'LIMIT_RUNNING_PER_CLIENT', 1),
      perClientPerHour: int(env, 'LIMIT_PER_CLIENT_PER_HOUR', 20),
      perIpPerHour: int(env, 'LIMIT_PER_IP_PER_HOUR', 300),
      claimsPerMinute: int(env, 'LIMIT_CLAIMS_PER_MINUTE', 10),
      maxConcurrent: int(env, 'MAX_CONCURRENT', 8),
    },
    realSecrets: secretNames.map((n) => env[n] ?? '').filter((v) => v.length >= 8),
  };
}
