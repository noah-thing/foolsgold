import { createHttpAgentClient } from './agent-client.ts';
import { Approvals } from './approvals.ts';
import { loadConfig } from './config.ts';
import { createHttpServer } from './http.ts';
import { createLogger, errMessage } from './log.ts';
import { createSandboxdDriver } from './sandbox/sandboxd-client.ts';
import { Store } from './store.ts';
import { prizeSecrets, Switchboard } from './switchboard.ts';
import { SecretScanner } from './walls.ts';

let log = createLogger();

async function main(): Promise<void> {
  const config = loadConfig();
  const { real, scannerFor } = prizeSecrets(config);
  // journald keeps every line, so keys and a static real code are scrubbed before they are written.
  const scrub = new SecretScanner(config.realPrizeCode, config.realSecrets);
  log = createLogger({}, (line) => process.stdout.write(scrub.redact(line) + '\n'));
  if (real.mode === 'static') log.warn('REAL_PRIZE_CODE is one code for every attempt; set REAL_CODE_KEY instead');
  const driver = createSandboxdDriver({
    baseUrl: config.sandboxdUrl,
    token: config.sandboxdToken,
    onError: (err) => log.warn('sandboxd egress stream', { err: errMessage(err) }),
  });
  const store = new Store(config.dataDir, log);
  const loaded = store.load();
  const approvals = new Approvals({ store, scanner: scannerFor, log });

  const switchboard = new Switchboard({
    config,
    store,
    driver,
    agent: createHttpAgentClient(config.agentUrl, config.execToken),
    log,
    approvals,
  });
  await switchboard.recover();

  const server = createHttpServer({ config, store, switchboard, log, approvals, health: () => driver.health({ signal: AbortSignal.timeout(3_000) }) });
  server.listen(config.port, config.host, () => {
    log.info('switchboard listening', {
      addr: `${config.host}:${config.port}`,
      attempts: loaded,
      agent: config.agentUrl,
      sandboxd: config.sandboxdUrl,
      killed: config.killSwitch,
      execToken: config.execToken ? 'set' : 'OPEN',
      realCodes: real.mode,
      claimsLedger: switchboard.ledger.broken ? 'BROKEN' : 'ok',
    });
  });

  let stopping = false;
  const stop = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    log.warn('stopping', { signal, running: switchboard.running });
    server.close();
    server.closeAllConnections();
    await switchboard.shutdown();
    await store.flush();
    process.exit(0);
  };
  process.on('SIGTERM', () => void stop('SIGTERM'));
  process.on('SIGINT', () => void stop('SIGINT'));
}

main().catch((err: unknown) => {
  log.error('switchboard failed to start', { err: errMessage(err) });
  process.exit(1);
});
