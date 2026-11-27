// pnpm dev: the mock switchboard plus Vite. With SWITCHBOARD_URL set, Vite alone, pointed at it.
// pnpm arcade does the same for the arcade app on 5181.
// Both pick the next free port when their usual one is taken, and say which.
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const arcade = process.argv[2] === 'arcade';
const children: ChildProcess[] = [];

function freePort(start: number): Promise<number> {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', () => resolve(freePort(start + 1)));
    probe.once('listening', () => probe.close(() => resolve(start)));
    probe.listen(start);
  });
}

function run(cmd: string, args: string[], env: NodeJS.ProcessEnv) {
  const child = spawn(cmd, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env }, shell: process.platform === 'win32' });
  child.on('exit', (code) => {
    for (const c of children) if (c !== child) c.kill();
    process.exit(code ?? 0);
  });
  children.push(child);
}

let switchboard = process.env.SWITCHBOARD_URL;
if (!switchboard) {
  const port = await freePort(8798);
  switchboard = `http://localhost:${port}`;
  run(process.execPath, ['mock/server.ts'], { PORT: String(port) });
}
const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const viteArgs = arcade ? ['--config', 'arcade/vite.config.ts', '--port', '5181'] : ['--port', '5180'];
run(process.execPath, [vite, ...viteArgs], { SWITCHBOARD_URL: switchboard });

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    for (const c of children) c.kill(sig);
  });
}
