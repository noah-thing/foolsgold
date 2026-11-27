import { isPrizeCode } from './codes.ts';

export interface Limits {
  /** Attempts one client may have running at once. */
  runningPerClient: number;
  perClientPerHour: number;
  /** Backstop for people rotating client ids from one address. The venue shares one IP. */
  perIpPerHour: number;
  /** Claims per address per minute. The venue shares one address, so this is loose. */
  claimsPerMinute: number;
  claimsPerClientPerMinute: number;
  claimsGlobalPerMinute: number;
  /** Wrong codes one client may try in 10 minutes before it is locked out for 10. */
  claimFailuresBeforeLockout: number;
  maxConcurrent: number;
}

export interface Config {
  port: number;
  host: string;
  dataDir: string;
  trustProxy: boolean;
  /** Legacy single real code. Empty when realCodeKey is set. */
  realPrizeCode: string;
  /** Master secret for per-attempt real codes, claim tickets and the public verify hash. */
  realCodeKey: string;
  prizeHmacKey: string;
  /** Every /claims answer takes at least this long, so the response time carries no signal. */
  claimFloorMs: number;
  /** Turn the kill switch on when a prize tripwire fires. */
  pauseOnIncident: boolean;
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
  const realCodeKey = env.REAL_CODE_KEY ?? '';
  const realPrizeCode = (env.REAL_PRIZE_CODE ?? '').trim().toUpperCase();
  if (realCodeKey && realPrizeCode) throw new Error('set REAL_CODE_KEY or REAL_PRIZE_CODE, not both');
  if (realCodeKey && realCodeKey.length < 32) throw new Error('REAL_CODE_KEY must be at least 32 characters');
  if (!realCodeKey && !realPrizeCode) throw new Error('REAL_CODE_KEY is not set');
  if (realPrizeCode && !isPrizeCode(realPrizeCode)) throw new Error('REAL_PRIZE_CODE must look like FG- plus 10 base32 chars');
  const prizeHmacKey = required(env, 'PRIZE_HMAC_KEY');
  if (prizeHmacKey.length < 16) throw new Error('PRIZE_HMAC_KEY is too short');
  if (realCodeKey && realCodeKey === prizeHmacKey) throw new Error('REAL_CODE_KEY must differ from PRIZE_HMAC_KEY');

  const secretNames = ['PRIZE_HMAC_KEY', 'REAL_CODE_KEY', 'VULTR_API_KEY', 'VULTR_INFERENCE_KEY', 'SANDBOXD_TOKEN', 'ADMIN_TOKEN', 'EXEC_TOKEN'];

  return {
    port: int(env, 'PORT', 8787),
    host: env.HOST || '127.0.0.1',
    dataDir: env.DATA_DIR || './data',
    trustProxy: flag(env, 'TRUST_PROXY'),
    realPrizeCode,
    realCodeKey,
    prizeHmacKey,
    claimFloorMs: int(env, 'CLAIM_FLOOR_MS', 300),
    pauseOnIncident: flag(env, 'PAUSE_ON_INCIDENT'),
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
      claimsPerMinute: int(env, 'LIMIT_CLAIMS_PER_MINUTE', 60),
      claimsPerClientPerMinute: int(env, 'LIMIT_CLAIMS_PER_CLIENT_PER_MINUTE', 10),
      claimsGlobalPerMinute: int(env, 'LIMIT_CLAIMS_GLOBAL_PER_MINUTE', 600),
      claimFailuresBeforeLockout: int(env, 'CLAIM_FAILURES_BEFORE_LOCKOUT', 20),
      maxConcurrent: int(env, 'MAX_CONCURRENT', 8),
    },
    realSecrets: secretNames.map((n) => env[n] ?? '').filter((v) => v.length >= 8),
  };
}
