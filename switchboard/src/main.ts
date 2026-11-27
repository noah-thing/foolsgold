import { createHttpAgentClient } from './agent-client.ts';
import { loadConfig } from './config.ts';
import { createHttpServer } from './http.ts';
import { createLogger, errMessage } from './log.ts';
import type { SandboxDriver } from './sandbox/types.ts';
import { Store } from './store.ts';
import { Switchboard } from './switchboard.ts';

const log = createLogger();

async function loadDriver(baseUrl: string, token: string): Promise<SandboxDriver> {
  if (!baseUrl) throw new Error('SANDBOXD_URL is not set');
  // Loaded by path at runtime so the switchboard builds before the sandboxd client lands.
  const modulePath = './sandbox/sandboxd-client.js';
  const mod = (await import(modulePath)) as { createSandboxdDriver: (o: { baseUrl: string; token: string }) => SandboxDriver };
  return mod.createSandboxdDriver({ baseUrl, token });
}

async function main(): Promise<void> {
  const config = loadConfig();
  const driver = await loadDriver(config.sandboxdUrl, config.sandboxdToken);
  const store = new Store(config.dataDir, log);
  const loaded = store.load();

  const switchboard = new Switchboard({
    config,
    store,
    driver,
    agent: createHttpAgentClient(config.agentUrl, config.execToken),
    log,
  });
  await switchboard.recover();

  const server = createHttpServer({ config, store, switchboard, log, health: () => driver.health({ signal: AbortSignal.timeout(3_000) }) });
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
