import { createHttpAgentClient } from './agent-client.ts';
import { Approvals } from './approvals.ts';
import { loadConfig } from './config.ts';
import { createHttpServer } from './http.ts';
import { createLogger, errMessage } from './log.ts';
import { createSandboxdDriver } from './sandbox/sandboxd-client.ts';
import { Store } from './store.ts';
import { Switchboard } from './switchboard.ts';
import { SecretScanner } from './walls.ts';

const log = createLogger();

async function main(): Promise<void> {
  const config = loadConfig();
  const driver = createSandboxdDriver({
    baseUrl: config.sandboxdUrl,
    token: config.sandboxdToken,
    onError: (err) => log.warn('sandboxd egress stream', { err: errMessage(err) }),
  });
  const store = new Store(config.dataDir, log);
  const loaded = store.load();
  const approvals = new Approvals({ store, scanner: new SecretScanner(config.realPrizeCode, config.realSecrets), log });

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
