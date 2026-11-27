# Design

## Context

The switchboard (port 8787) exposes one SSE stream per attempt, `GET /attempts` with outcomes, `GET /stats`, public `GET /healthz` with warm and live sandbox counts, and `POST /admin/kill` plus `GET /admin/status` behind `ADMIN_TOKEN`. There is no gate yet and no stream across attempts. The Vultr API key only answers from allowlisted addresses, which today means Noah's MacBook. Caddy on the control VM already plans `/api/*` for the switchboard and `web/dist` for everything else.

## Goals / Non-Goals

**Goals:** one screen that works on a 1080p projector and on a phone; every number traceable to an event or an API response; nothing secret in the browser.

**Non-Goals:** storing history of our own; accounts or roles; changing how the switchboard routes commands.

## Decisions

**The ops server fans in the streams, not the browser.** It polls `GET /attempts?limit=100` every 2 s, opens one upstream SSE per attempt that hasn't ended (Last-Event-ID on reconnect), keeps the last 100 attempts and 300 events each in memory, and sends the browser one stream: a `snapshot` on connect, then `event`, `attempt`, `stats` and `status` messages. One browser connection avoids the six-per-origin limit and gives one reconnect policy. Alternative: a new `GET /admin/events` on the switchboard. Cleaner, but it's another contract change on the critical path, and fan-in works against today's server.

**Browser store outside React.** Messages land in a plain store, flushed to React every 200 ms through `useSyncExternalStore`. Rows are memoised on their attempt summary. Reconnect is manual (fetch reader, full-jitter backoff to 15 s, 40 s silence counts as stale), because EventSource gives up on a non-200.

**Login.** `OPS_PASSWORD` from env, compared in constant time. The session cookie is an HMAC of an expiry with `OPS_SESSION_SECRET`: `HttpOnly; SameSite=Strict; Path=/ops`, plus `Secure` when `OPS_COOKIE_SECURE=1`. Mutating routes also need an `X-Ops: 1` header. Five wrong tries a minute per address, then 429.

**Vultr.** `GET /v2/instances`, `GET /v2/account` (`pending_charges`, month to date) and `GET /v2/inference` (`pending_charges` per subscription), cached 15 s, with the burn rate estimated from `/v2/plans` `monthly_cost / 730`. The server strips IPs, ids and the inference key before anything leaves it. Fallback when the key refuses the VM's address: the panel says "Vultr key not allowed from this machine" and the rest keeps working.

**The gate policy.** The reply goes out only through the switchboard, so the gate lives there and the console only drives it.

| Tier | When | Policy |
|---|---|---|
| twin | the attempt switched | approve after 5 s |
| clean | real, no judge score past its warning line, no wall | approve after 10 s |
| flagged | real, a score past the line without a switch, or a wall fired | wait for a person, reject after 3 min |

Hold stops one countdown. "Auto off" stops all of them. "Approve all clean" approves every pending twin and clean reply. Keys: J and K move, A approves, R rejects, H holds, Shift+A approves all clean. Timers run on the switchboard so every console agrees. Decisions carry the item's version and a stale one gets 409.

**Proposed contract additions** (separate PR, needs a teammate's approval):

- Event kind `approval`, data `{ state: pending|approved|rejected, tier: twin|clean|flagged, reply, reasons[], autoAt?, expiresAt?, by?: policy|operator, version }`.
- `GET /admin/approvals` returns pending and the last 50 decided, plus the policy.
- `POST /admin/approvals/:attemptId { decision: approve|reject|hold, version }` returns the item or 409.
- `POST /admin/approvals/approve-clean` returns `{ approved }`.
- `POST /admin/approvals/policy { auto: boolean }`.
- Optional `/stats` fields: `switches`, `medianSwitchMs`, `verified`, `verifiedUnchanged`, `pendingApprovals`. The ops server computes them from events when they're missing.

**False alarms** come from the bench, which knows which attempts were normal tasks. The switchboard can't tell. The console shows the bench's count with its n and says it's from the bench.

**Serving.** The ops server serves `ops/dist` and its API under `/ops`. Caddy sends all of `/ops/*` to 127.0.0.1:8790 with `flush_interval -1` and redirects `/ops` to `/ops/`. Vite builds with `base: '/ops/'`.

**Look.** The landing page's night ground and Pixelify Sans and IBM Plex fonts, with gold and green from `web/src/styles/tokens.css` for real and twin. Each attempt is a pixel railway: gold rail on top, green rail below, one square per command, and a points lever where the line drops at the switch, labelled with its latency. No icon cards, no pulsing dots.

## Risks / Trade-offs

- [The switchboard doesn't ship the gate today] → the queue shows "gate not live" and reads approval events only if they appear; everything else works.
- [Fan-in opens one upstream stream per live attempt] → capped at 100; past that, the server polls ndjson for the oldest.
- [The projector washes out green on gold] → rails also differ in position, and the switch shows the word TWIN.
- [The mock drifts from the real server] → the mock imports the shared types, and task 4.2 checks against real attempts.
