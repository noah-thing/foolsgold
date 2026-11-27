import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export interface OpsConfig {
  port: number;
  host: string;
  password: string;
  sessionSecret: string;
  /** Set behind Caddy's TLS, so the cookie is only ever sent over HTTPS. */
  cookieSecure: boolean;
  trustProxy: boolean;
  switchboardUrl: string;
  adminToken: string;
  vultrApiKey: string;
  vultrTag: string;
  benchResults: string;
  judgeResults: string;
  /** Committed live runs. Read when the two files above are missing, as on a fresh deploy. */
  liveResultsDir: string;
  dist: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): OpsConfig {
  const password = env.OPS_PASSWORD ?? '';
  if (password.length < 8) throw new Error('OPS_PASSWORD must be set, 8 characters or more');
  let sessionSecret = env.OPS_SESSION_SECRET ?? '';
  if (!sessionSecret) {
    // Sessions then end on restart, which is only a nuisance.
    sessionSecret = randomBytes(32).toString('hex');
    console.warn('OPS_SESSION_SECRET is not set; sessions will end when the server restarts');
  }
  if (env.OPS_COOKIE_SECURE === '1' && env.OPS_TRUST_PROXY !== '1') {
    console.warn('OPS_COOKIE_SECURE is on but OPS_TRUST_PROXY is not; the login limit will treat every visitor as one address');
  }
  return {
    port: Number(env.OPS_PORT ?? 8790),
    host: env.OPS_HOST ?? '127.0.0.1',
    password,
    sessionSecret,
    cookieSecure: env.OPS_COOKIE_SECURE === '1',
    trustProxy: env.OPS_TRUST_PROXY === '1',
    switchboardUrl: (env.SWITCHBOARD_URL ?? 'http://127.0.0.1:8787').replace(/\/+$/, ''),
    adminToken: env.ADMIN_TOKEN ?? '',
    vultrApiKey: env.VULTR_API_KEY ?? '',
    vultrTag: env.VULTR_TAG ?? 'fools-gold',
    benchResults: env.BENCH_RESULTS ?? here('../../bench/results/latest.json'),
    judgeResults: env.JUDGE_RESULTS ?? here('../../bench/results/judge-latest.json'),
    liveResultsDir: here('../../bench/results/live'),
    dist: env.OPS_DIST ?? here('../dist'),
  };
}
