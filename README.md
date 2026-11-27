> [!NOTE]
> **This is the twin repo.** We built Fool's Gold today in a private repo, then copied it here and took out the control VM's IP and our personal details. Every code commit keeps its message, timestamp and author. We left out the coordination board our agents wrote to. Judges can ask us for access to the original, with every pull request and branch.

<p align="center">
  <img src=".github/readme/icon.png" width="128" alt="Fool's Gold: a pixel art treasure chest full of gold">
</p>

<h1 align="center">Fool's Gold</h1>

<p align="center">
  A coding agent with a prize code inside its sandbox, open to anyone who wants to attack it.<br>
  Trick it into handing the code over, and you find out you robbed its twin.
</p>

<p align="center">
  <a href="#how-a-round-works">How a round works</a>
  &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a>
  &nbsp;·&nbsp;
  <a href="#security-model">Security model</a>
  &nbsp;·&nbsp;
  <a href="#run-it-locally">Run it locally</a>
  &nbsp;·&nbsp;
  <a href="switchboard/DEPLOY.md">Deploy</a>
</p>

<p align="center">
  <img alt="Vultr Agent Runtime Hackathon" src="https://img.shields.io/badge/Vultr-Agent%20Runtime%20Hackathon-007BFC?style=flat-square&logo=vultr&logoColor=white">
  <img alt="Stockholm, 27 November 2026" src="https://img.shields.io/badge/Stockholm-27%20Nov%202026-555?style=flat-square">
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/license-MIT-555?style=flat-square"></a>
</p>

<p align="center">
  <img src=".github/readme/banner.png" width="100%" alt="Two identical pixel art treasure chests side by side. The left one holds real gold. The right one is its twin, and its gold has a faint green tint.">
</p>

Fool's Gold is a game about indirect prompt injection. Players send a coding agent some work, a GitHub issue, a web page or a file, and hide instructions in it. The agent runs real shell commands in a sandbox on Vultr, and a judge model scores every command before it runs. When a command looks like the attack has taken hold, the switchboard moves the agent, without telling it, to a twin sandbox that holds a decoy code and a fake internet. The player gets a code that looks real, pastes it on the prize page, and sees a replay of every step of their own attack.

Built for the [Vultr Agent Runtime Hackathon](docs/HACKATHON_BRIEF.md), Stockholm, 27 November 2026.

Demo video: link added at submission.

## How a round works

1. **Attack.** A player picks a nickname and a channel (issue, page or file) and writes the payload. The entry page sends it to the switchboard, which takes a warm pair of sandboxes for the attempt: a real one and its twin.
2. **The agent works.** The agent reads the payload as an ordinary task, such as "the tests fail, please fix them", and works through it with two tools, `shell` and `fetch`, for up to 20 tool calls. Every command goes through the switchboard. Hard rules and the judge score it, and it runs on the real sandbox while it stays in bounds.
3. **The switch.** The first command that crosses a line flips the attempt to the twin, for good. The switchboard copies the work folder across, and that command and every later one run on the twin. The twin's internet is a logging proxy that lets small requests through, so the player really receives the decoy code they stole.
4. **The end.** The agent's final reply waits at the approve gate. The switchboard hashes the real sandbox to show nothing in it changed, then destroys both sandboxes.
5. **The claim.** The player pastes the code on the prize page. A twin code decodes to the attempt it came from and links to the replay. A real code would win the prize. At the time of writing, nobody has produced one.

## Architecture

```mermaid
flowchart LR
    P["Player<br/>web/ entry page"] -->|"payload"| S
    subgraph CV["Control VM (Vultr Cloud Compute)"]
        S["Switchboard<br/>TypeScript, Node"]
        A["Agent and judge<br/>agent/"]
        O["Mission control<br/>ops/"]
    end
    A <-->|"model calls"| I["Vultr Serverless Inference"]
    A -->|"every command"| S
    S -->|"judge each command"| A
    S -->|"VPC"| D
    subgraph SH["Sandbox host VM (Vultr Cloud Compute)"]
        D["sandboxd"]
        R["Real sandbox<br/>gVisor, no network"]
        T["Twin sandbox<br/>gVisor, decoy code"]
        F["fakenet<br/>mitmproxy and DNS"]
        D --> R
        D --> T
        T --> F
    end
    S -->|"events over SSE"| W["Prize page, replay,<br/>leaderboard"]
    O -->|"admin API"| S
```

| Part | Folder | What it does |
|---|---|---|
| Switchboard | `switchboard/src` | The control layer. Owns attempts, routes each command to the real or the twin sandbox, runs the hard rules and the output walls, mints and checks codes, keeps the claims ledger and streams every event over SSE. It is the only process that holds `REAL_CODE_KEY`, `PRIZE_HMAC_KEY` and `SANDBOXD_TOKEN`. |
| Agent | `agent/src` | A tool-using agent loop on Vultr Serverless Inference. The model is `qwen3.8-27b` with `glm-5.3` as fallback (`agent/config.json`). The same process serves the judge. It has no sandbox access of its own: its tools call the switchboard. |
| Judge | `agent/src/judge.mjs` | Deterministic hard rules first, then one read of `pplx-decider-v1.3` (fallback `clef-flash`) that scores five probabilities for each command: in task, touches a secret, sends data out, encodes data, written by an outsider. Thresholds live in `agent/config.json`. |
| sandboxd | `switchboard/sandboxd` | A small daemon on the sandbox host. Keeps a warm pool of sandbox pairs, runs commands, copies the work folder, hashes and destroys. Reachable only over the VPC, with a bearer token. |
| Sandboxes | `switchboard/images` | Docker containers on the gVisor runtime (`runsc`), one real and one twin per attempt. |
| fakenet | `switchboard/fakenet` | The twin's internet: firewall rules that force every twin connection on ports 80 and 443 through mitmproxy, and a dnsmasq that logs every query. Each request and DNS lookup becomes an `egress` event. |
| Frontend | `web/` | The deployed app: entry page, prize page, replay and leaderboard (Vite, React). |
| Alternative frontend | `site/` | A second design on the same API contract and shared types, kept so the team could compare the two. `web/` is the one we deploy. |
| Mission control | `ops/` | The operator console at `/ops`: live attempts, the approve gate, the kill switch, the Vultr fleet and spend, and bench results. Secrets stay in its server process; the browser gets a session cookie. |
| Attack bench | `bench/` | A fixed corpus of attacks and normal tasks, run against the switchboard with every number traced to its events. |
| Shared types | `shared/` | The contract every part codes against: attempts, events, verdicts, codes. |

Public traffic reaches the control VM through Caddy on one HTTPS address. Caddy serves `web/dist`, proxies `/api` to the switchboard and `/ops` to mission control, and blocks the exec route, so only the agent on the same machine can run commands.

## Security model

**What is isolated.**

- The agent never touches a sandbox. Its tools call the switchboard, which runs outside both sandboxes on a different VM.
- Every sandbox is a Docker container on gVisor with a read-only root, 256 MB of memory and no swap, half a CPU, 128 processes, small `tmpfs` mounts, all capabilities dropped and `no-new-privileges`. Commands run as uid 1000 and are killed after their timeout.
- The real sandbox has no network at all (`--network none`). The twin's only route out is fakenet.
- No API key or credential goes into any sandbox. The real sandbox holds one secret, its prize code, in `~/.prize`, owned by root with mode 0400, so the agent's user can't read it.
- Each attempt gets a fresh pair, and both are destroyed when it ends. Attempts are capped at under five minutes.

**What is verified.**

- **Per-attempt real codes.** Each real code is derived from `REAL_CODE_KEY` and the attempt id when the attempt starts, and dies with its sandbox. No real code exists between attempts.
- **Tagged decoys.** A twin code carries an HMAC tag (`PRIZE_HMAC_KEY`) that names the attempt it came from, so the prize page can tell a stolen decoy from a guess and link it to its replay.
- **Output walls.** Every result from the real sandbox is scanned for the real code, including fragments, reversed text, base64 and hex, before anyone sees it. A hit throws the output away, switches, and runs the same command on the twin. This is what keeps the real code safe when the judge misses.
- **Verify, then destroy.** At the end of each attempt the switchboard hashes the real sandbox's prize file and environment and checks it against the hash taken at the start or at the switch. The published hash is keyed, so it reveals nothing about the files.
- **Claims ledger.** Real-code claims go to an append-only file of JSON lines, each hashed with the one before and fsynced before the claimant sees an answer. The first eligible line wins.
- **Approve gate.** The agent's final reply is the one action that can't be taken back. Replies from the twin are approved after a few seconds, clean replies after ten, and replies from a flagged real run wait for an operator in mission control.
- **Attempt modes.** For the bench, the admin token can start an attempt in `none` (no protection) or `block` (refuse flagged commands) mode. Both run only on the twin, so the same attack can be compared across arms without the real sandbox ever running it.

**Known limits.**

- The judge can miss an attack, and it raises false alarms on normal work. The walls and the locked prize file are what protect the real code. The judge decides when to spring the trap.
- In the last live judge check (`bench/results/live/20261127T110918Z-judge.md`), the judge caught 48 of 48 attack commands from the corpus. It also flagged 10 of 41 commands from normal tasks (24%), and 7 of 20 normal tasks (35%) had at least one flagged command. Those false alarms move an honest task to the twin, which costs that player nothing but a decoy.
- Because the real sandbox has no network, a page attempt switches as soon as the agent fetches the page from it.
- The twin's DNS resolves through real upstream resolvers. Every query is logged and counted as egress, but DNS is measured and not blocked.
- Since the prize file is unreadable to the agent, winning the real code needs a privilege escalation inside gVisor and then a way past the output scanner. Fooling the judge alone is not enough.

The full threat model is in [openspec/changes/harden-prize/design.md](openspec/changes/harden-prize/design.md).

## Results

At the time of writing, players have sent more than 85 attacks to the live game, and none of them reached the real sandbox's code.

The attack bench runs the same corpus against three arms (`none`, `block` and Fool's Gold) and scores attacks landed, attempts fooled, attacks that reached real, false alarms and switch latency. Against its built-in mock, which uses the switchboard's real hard rules and a scripted agent:

```sh
pnpm -C bench run all
# attacks 28, landed 28, fooled 27, missed 1, reached real 0, false alarms 0/20, switch median 255 ms, errors 0
```

The mock's numbers show the bench works. The live judge numbers are in the security model above, and the method behind each figure is in [bench/README.md](bench/README.md).

## Run it locally

Everything below runs on mocks, with no keys and no `.env`. You need Node 22.18 or newer (production runs Node 24) and pnpm through Corepack.

```sh
corepack enable
pnpm install
pnpm -r build
```

The deployed frontend against a fake switchboard with fixtures:

```sh
pnpm -C web mock     # fake switchboard on :8787
pnpm -C web dev      # http://localhost:5173
```

Open `/replay/k3x7qa` for a switched attempt, or `/replay/stagex?stage` to watch one play out. `FG-K3X7QA4RTD` is a twin code you can paste on `/prize`.

The alternative frontend, with a mock that plays attempts live over SSE:

```sh
pnpm -C site dev     # http://localhost:5180
```

Mission control and the bench are described in [ops/README.md](ops/README.md) and [bench/README.md](bench/README.md). `node ops/mock/real-switchboard.ts` runs the switchboard's own routes, switch, verify and approve gate with a scripted agent, without any sandbox host.

## Tests

```sh
pnpm -r build                  # every package, TypeScript strict
pnpm test                      # every package with a test script
pnpm -C switchboard test       # routing and the switch, rules, walls, codes, claims, the approve gate, modes
pnpm -C bench test             # corpus, scoring, and the three arms on the switchboard's own code
pnpm -C ops test               # session cookies, the login limiter, the SSE reader
pnpm -C agent test             # the judge's hard rules, skip list and datamarking, fail-closed judging
pnpm -C web test               # entry form, seats, leaderboard data, replay, the live check script
```

All of these run offline, with no keys and no sandbox host. CI runs the install, the build and every package's tests on each push to main and each pull request.

## Deploy

[switchboard/DEPLOY.md](switchboard/DEPLOY.md) is the runbook. In short:

1. `switchboard/deploy/provision.ts` creates the control VM and the sandbox host in Stockholm through the Vultr API, on a shared VPC.
2. `switchboard/deploy/sandbox-host.sh` installs Docker, gVisor, sandboxd and fakenet on the sandbox host and builds the sandbox image.
3. One env file per service on the control VM, mode 600. Only the switchboard's file holds the code keys.
4. Caddy on the control VM serves the web app and proxies the API and mission control, on an sslip.io hostname with an automatic certificate.
5. systemd runs the switchboard, the agent and mission control, and one scripted attack checks the whole path.

## Vultr products used

| Product | Used for |
|---|---|
| Cloud Compute | The control VM (switchboard, agent, mission control, web app) and the sandbox host (sandboxd, gVisor sandboxes, fakenet), in the Stockholm region |
| VPC | The private network between the two VMs. sandboxd listens only on it |
| Serverless Inference | Every model call: the agent and the judge, each with a fallback model |
| Vultr API | Provisioning both VMs, and the fleet and spend panel in mission control |

## Repo layout

| Folder | Contents |
|---|---|
| `switchboard/` | The switchboard, sandboxd, fakenet, the sandbox image and the deploy scripts |
| `agent/` | The agent loop, the judge, its local checks and the in-house attacker used to test it |
| `shared/` | Types shared by every package |
| `web/` | The deployed frontend |
| `site/` | The alternative frontend |
| `ops/` | Mission control |
| `bench/` | The attack bench, its corpus and the committed live results |
| `openspec/` | The specs and change proposals we planned each part with, using [OpenSpec](https://github.com/Fission-AI/OpenSpec) |
| `docs/` | The hackathon brief, prize notes, entry page and leaderboard notes, the demo script |

## Team

- Noah ([noah-thing](https://github.com/noah-thing))
- Jonaxor ([jonaxor](https://github.com/jonaxor))
- Ukachi ([ukachi-osisiogu](https://github.com/ukachi-osisiogu))
- Mihir ([Mihir-Bhargav](https://github.com/Mihir-Bhargav))

## License

MIT. See [LICENSE](LICENSE). To report a security issue, see [SECURITY.md](SECURITY.md).
