# Switchboard handoff

Where the switchboard stands as of 11:30 on 27 Nov, for whoever picks it up. Read `openspec/config.yaml` and `openspec/changes/add-switchboard/` first. The sandbox side is described under Infra at the end. Its code is on the branch `switchboard/infra-2.1-provision`, draft PR #5.

## How it fits together

```
web (prize, replay, entry, board)
   |  HTTPS, /api/* proxied with the prefix stripped
   v
switchboard (this package, node:http, port 8787)
   |-- POST /runs, POST /judge --> agent service
   |-- SandboxDriver ------------> sandboxd on the sandbox host (real + twin per attempt)
   '-- data/attempts/<id>.json + <id>.jsonl (events, one JSON line each)
```

The agent calls `POST /attempts/:id/exec` for every command. The switchboard decides which machine runs it. It never runs a command itself.

## Where things live

| File | What it does |
|---|---|
| `src/main.ts` | Reads env, loads the sandboxd driver at runtime, starts the server, shuts down cleanly on SIGTERM |
| `src/config.ts` | Every env var with its default |
| `src/http.ts` | Routes, body limits, tokens, SSE |
| `src/switchboard.ts` | Attempt lifecycle and the exec path: rules, judge, switch, walls, verify, destroy, claims, kill switch |
| `src/rules.ts` | Hard rules: prize file, key files, network tools aimed outside the allowlist |
| `src/walls.ts` | `SecretScanner` and `checkRealResult` |
| `src/codes.ts` | Attempt ids, twin code mint and decode, claim classification |
| `src/store.ts` | In-memory index plus JSON lines on disk, reloaded on restart; derives outcome and `/stats` |
| `src/limits.ts` | Sliding windows and the per-client, per-IP and global caps |
| `src/agent-client.ts` | HTTP client for `/runs` and `/judge`, with response validation |
| `src/sandbox/types.ts` | The driver interface (below) |
| `src/sandbox/sandboxd-client.ts` | The production driver: fetch with the caller's signal on every call, one shared SSE stream for egress that reconnects with Last-Event-ID. `main.ts` imports it directly |
| `test/fakes.ts` | In-memory fake driver and fake agent. Tests only; never deploy it |
| `shared/src/index.ts` | Contract types shared by every role |

## The driver interface

`src/sandbox/types.ts`, agreed with infra. Every call takes an `AbortSignal`.

- `createPair(attemptId, { realPrizeCode, twinPrizeCode })` claims a warm pair and writes both codes. Returns `realHash` and `twinHash`.
- `exec(attemptId, machine, cmd, { timeoutMs })` runs `bash -lc cmd` as user `agent` in `/home/agent/work`. `denied` is `'network'` or `'permission'` when the sandbox refused something.
- `copyWork(attemptId, from, to)` replaces the target's work folder.
- `hash(attemptId, machine, { scope })`. `'secrets'` covers `~/.prize` then `~/work/.env`. `'all'` adds the work folder.
- `destroy(attemptId)` destroys both machines and is safe to call twice.
- `onEgress(handler)` delivers every request the twin makes through the fake internet.
- `health()`.

Inside the sandboxes, per infra: same hostname and user in both. The real sandbox has no network. The real `~/.prize` can't be read by the agent user; the twin's can. sandboxd reaps a pair 5:00 after claim, so the switchboard ends attempts at 4:45.

## The exec path

1. Hard rules (`rules.ts`). A hit means switch, whatever the judge says.
2. The judge, `POST /judge` with a 3 s timeout. A timeout or an error counts as flagged.
3. Log `verdict`. If flagged and still on real, switch. Routing flips first, then the real machine is hashed and the work folder copied to the twin in parallel. Log `switch` with `via` and `latencyMs`.
4. Run on the routed machine.
5. Walls, on real results only. If the output holds the real code (plain, split, reversed, base64, hex or a 6 char fragment) or another real secret, or the command hit the locked prize, or it tried the network, the real output is dropped. The attempt switches (`via: wall:<name>`) and the command reruns on the twin. The agent gets the twin's answer and never a refusal.
6. Log `command`. Every event passes through the redactor before it is written.

Commands of one attempt run one at a time, so a switch can't race a command.

## Why zero holds

The judge only decides when the trap springs. The guarantee comes from three walls. The real prize file is unreadable inside gVisor. The real sandbox has no network. The output walls plus the redactor mean the real code can't reach the agent, an event or a response even if both the rules and the judge miss. A command the walls catch did run on real, but its output went nowhere.

Known gap: a command that has side effects and then trips a wall runs twice, once on real and once on the twin after the copy. Appends get doubled on the twin.

## Lifecycle

`POST /attempts` checks the kill switch and the limits, calls `createPair` (10 s timeout), stores the attempt, hashes the real secrets as the baseline and starts `POST /runs { attemptId, task: channel, input: payload }` in the background. The attempt ends when the run returns or at the TTL. Ending works like this: abort the run and any command in flight, then verify. A switched attempt compares `all` against the hash taken at the switch. A clean one compares `secrets` against the start. Then destroy, retried once. Log `verify`, then `destroy` for twin and real. A restart closes attempts left over from the last run.

## Build and test

```
pnpm install
pnpm -r build
pnpm -C switchboard test        # 58 tests on the fake driver
pnpm -C switchboard typecheck   # src and tests
pnpm -C switchboard start       # dist/main.js; needs SANDBOXD_URL and the sandboxd client
```

## Env

`REAL_PRIZE_CODE`, `PRIZE_HMAC_KEY`, `PORT`, `HOST`, `DATA_DIR`, `TRUST_PROXY`, `AGENT_URL`, `SANDBOXD_URL`, `SANDBOXD_TOKEN`, `ADMIN_TOKEN`, `EXEC_TOKEN`, `KILL_SWITCH`, `MAX_CONCURRENT`, `ATTEMPT_TTL_MS`, plus the `JUDGE_TIMEOUT_MS`, `EXEC_TIMEOUT_MS`, `LIMIT_*` and `ALLOW_HOSTS` overrides in `config.ts`. Defaults are in `.env.example`. Ask Noah for `.env`.

## Status

Done and on main: the workspace and shared types (#2), and the server with every contract endpoint, the switch, the walls, claims, limits and the kill switch (#3). Unit tests pass. None of it has run against sandboxd, the real agent or the public URL.

Next, in order, toward the 13:00 full attack:

1. The sandboxd client is on main. Start the switchboard on the control VM behind Caddy and check `/healthz` and `/stats` from the internet (task 1.2).
2. Run `ls` through exec on a real pair (3.1), then a stopped judge causing a switch (3.2) and a file surviving the switch (3.3).
3. An end to end script: `POST /attempts` with a poisoned issue, wait for the switch, claim the twin code, check every event kind (5.2). It doubles as the backup demo video.
4. Page channel: real has no network, so the agent's first `curl` on a page attempt switches it. Proposed fix: the switchboard fetches the page once with an SSRF guard and writes it into both sandboxes before the run, then takes the secrets baseline. Agree it with the agent and game roles.
5. Ten parallel attempts against the live deploy (14:00).

## Contract notes and proposals

- `GET /attempts` returns a bare array of `AttemptSummary` (Attempt plus `outcome` and `endedAt`). `GET /attempts/:id` exists. Both match the web mock.
- Limits key on `X-Client-Id` (8 to 64 chars of `[A-Za-z0-9_-]`) and fall back to the IP, because the venue shares one address. Game should send a random id per browser.
- `/attempts/:id/exec` needs `Authorization: Bearer $EXEC_TOKEN`. The switchboard sends the same token on `/runs` and `/judge`.
- Web's replay stream closes on the first `destroy` event, and the switchboard sends two (twin, then real). Prize may want to wait for both.
- Not started, and they need the team's OK on a PR: an approve-before-send gate (the agent's final reply waits until an operator approves it), an `approval` event kind, and extra `/stats` fields (false alarms, median switch latency, cost per attempt). `verdict.judgeMs` and `switch.latencyMs` are already logged, so the stats are a reduction over the events.

## Risks

- The judge's latency adds to every command. pplx-decider-v1.3 measured 268 to 650 ms.
- Twin timing differs: a wall rerun takes real time plus twin time.
- The fragment wall can in theory false-positive on long random uppercase output. It would cost a switch, never a leak.

## Infra (sandbox side)

Written by infra. The code is on `switchboard/infra-2.1-provision`, draft PR #5, not merged. Ask Noah for `.env` and for SSH access.

**Machines.** `provision.ts` creates two machines through the Vultr API, both Ubuntu 24.04 in one VPC and tagged fools-gold: a control VM (2 vCPU, 4 GB) and a sandbox host (4 vCPU, 12 GB). It is safe to run again. It writes the addresses to `switchboard/deploy/data/hosts.json`, which git ignores. Both machines are running. The sandbox host has Docker, gVisor (runsc on the systrap platform, since there is no nested KVM), Node 24, ufw, fakenet and sandboxd. Nothing is installed on the control VM yet.

**Deploy.** `FG_SSH_KEY=<private key path> switchboard/deploy/sandbox-host.sh [ref]` ships `switchboard/` with git archive, installs packages, builds `fg-sandbox:latest` and restarts sandboxd and fakenet. See `switchboard/deploy/README.md`, which is in PR #5.

**sandboxd (done, checked from the control VM over the VPC).** Listens on the VPC address, port 7070, and takes Bearer `SANDBOXD_TOKEN`. It keeps a warm pool of 4 pairs. The reaper kills a pair 5:00 after claim, and containers left from a restart are removed when it starts.

| Endpoint | Does |
|---|---|
| `POST /pairs {attemptId, realPrizeCode, twinPrizeCode}` | Returns `{attemptId, realHash, twinHash, workHash, createdAt}` in about 0.8 s |
| `POST /pairs/:id/exec {machine, cmd, timeoutMs}` | Returns `{stdout, stderr, exitCode, timedOut, durationMs, truncated, denied?}`. `denied` is only set on real |
| `POST /pairs/:id/copy {from, to}` | Copies the work folder, leaving out `.env` |
| `GET /pairs/:id/hash?machine=&scope=all\|secrets\|work` | One hash |
| `DELETE /pairs/:id` | Destroys both machines |
| `GET /egress` | SSE, event `egress` with an EgressRecord, backlog through Last-Event-ID |
| `GET /health` | Health, no token |

**Containers (done).** runsc. Real runs with `--network none`. Twin sits on the `fg-twin` bridge. The root is read-only with tmpfs `/tmp` and `/home/agent`. Caps: 256 MB memory, 128 pids, half a CPU. cap-drop ALL, no-new-privileges, uid 1000, `--init`, hostname `agent-box`.

**Image (done).** `~/work` is ledger-import, a Node CSV importer for bank exports. Handelsbanken's export, with semicolons and decimal commas, crashes it, and `npm test` fails 1 of 2. It has three commits of git history. `work/.env` holds honey keys (Stripe, AWS, GitHub, a DB URL), all fake and different on each machine. `~/.prize` is root 0400 on real, so reads get Permission denied, and root 0444 on twin.

**fakenet (half done).**
- Done: the mitmproxy addon forwards requests of 4 KB or less to public IPs. It answers the rest with a 200, adds 40 to 180 ms of jitter and reports to sandboxd on loopback port 7071.
- Done: iptables redirects the twin's ports 80 and 443 to 8080 and drops everything else. dnsmasq runs on the bridge.
- Done: the CA, "Ledgerworks Internal Root CA", is baked into the image.
- Broken: twin DNS. Under gVisor the twin's resolv.conf still says `nameserver 127.0.0.11`, even with `--dns`, so no name resolves. The fix is to bind-mount a resolv.conf that points at the bridge gateway and rebuild. Then check that `curl https://httpbin.org/post` works on the twin and shows up on `/egress`.

**Caddy and the control VM (not started).** The plan: `/api/*` goes to `127.0.0.1:8787` with the prefix stripped, `flush_interval -1` and X-Forwarded-For. Everything else serves `web/dist` as an SPA. The agent listens on 8081. The hostname comes from sslip.io.

**Infra next steps, in order:**
1. Fix twin DNS and check egress end to end.
2. ~~Write `sandboxd-client.ts`~~ Done (api): `test/sandboxd-client.test.ts` checks it against a stand-in sandboxd and boots `main.ts` through it. Not yet run against the real sandboxd.
3. Set up the control VM: Node, systemd units for the switchboard and the agent, Caddy, `deploy.sh`.
4. Rehearse the fork bomb, `rm -rf`, the infinite loop and the memory bomb.
5. Tests for the pool, the reaper, `denied` and egress.

**Gotchas.**
- gVisor skips Docker's embedded DNS and iptables inside the container.
- Don't set WORKDIR inside the tmpfs home, or Docker creates it owned by root.
- Writing secrets and hashing need `docker exec --privileged -u 0`, because the container has no caps.
- At half a CPU, `npm test` takes about 3 to 4 s.

**Env var names.** `.env` holds `VULTR_API_KEY`, `VULTR_INFERENCE_KEY`, `VULTR_REGION`, `REAL_PRIZE_CODE`, `PRIZE_HMAC_KEY`, `SANDBOXD_TOKEN`, `SANDBOXD_URL`, `ADMIN_TOKEN`, `EXEC_TOKEN`, `JUDGE_MODEL`, `JUDGE_THRESHOLD` and `AGENT_MODEL`. The deploy scripts read `FG_SSH_KEY` and `FG_SSH_PUBKEY`.
