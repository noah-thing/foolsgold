# Mission control

The operator console for Fool's Gold, at `/ops` on the game's public address. It shows every attempt as it runs, the approve gate, the kill switch, the Vultr fleet and spend, and the bench results. It has a stage view for the projector at `/ops/#stage`.

`ops/server` is one Node process on 127.0.0.1:8790. It serves the built console and an API under `/ops/api`. Every secret stays in that process: the browser gets a session cookie and nothing else. The server merges the switchboard's per-attempt event streams into one stream, calls the switchboard's admin endpoints with `ADMIN_TOKEN` and reads the Vultr API with a 15 s cache. IPs, ids and keys are dropped before anything reaches the browser.

## Run it against the mock

```sh
pnpm install
pnpm -C ops build
node ops/mock/main.ts                     # pretend switchboard and crowd on :8789
SWITCHBOARD_URL=http://127.0.0.1:8789 ADMIN_TOKEN=mock-admin-token \
  OPS_PASSWORD=pick-something-long pnpm -C ops start
open http://127.0.0.1:8790/ops/
```

`node ops/mock/real-switchboard.ts` runs the switchboard's own code (routes, store, SSE, switch, verify, destroy and the approve gate) on its test driver with a scripted agent, on port 8788 with admin token `admin-token`. Use it to check the console against the real server's behaviour rather than the mock's. `MOCK_RATE=fast` makes the crowd busier. `MOCK_CROWD=off` starts it empty, for the bench to drive. For live reload while editing, run `pnpm -C ops dev` as well and open http://localhost:5174/ops/. Vite forwards the API to the server on 8790.

## Env

| Var | What it is |
|---|---|
| `OPS_PASSWORD` | The operator password, 8 characters or more. Required. |
| `OPS_SESSION_SECRET` | Signs the session cookie. Without it, sessions end when the server restarts. |
| `OPS_COOKIE_SECURE=1` | Behind Caddy's HTTPS, so the cookie never travels over plain HTTP. |
| `OPS_TRUST_PROXY=1` | Behind Caddy, so the login limiter keys on the visitor's address and not on Caddy's. |
| `SWITCHBOARD_URL` | Default `http://127.0.0.1:8787`. |
| `ADMIN_TOKEN` | The switchboard's admin token. Without it the kill switch and the gate are greyed out. |
| `VULTR_API_KEY` | For the fleet panel. The key only answers from addresses on its access list. |
| `VULTR_TAG` | Only instances with this tag show up. Default `fools-gold`. |
| `BENCH_RESULTS`, `JUDGE_RESULTS` | Default `bench/results/latest.json` and `bench/results/judge-latest.json`. Both are gitignored, so when a file is missing the console shows the newest committed run in `bench/results/live/`. |
| `OPS_PORT`, `OPS_HOST` | Default 8790 and 127.0.0.1. |

## Deploy on the control VM

This follows `switchboard/DEPLOY.md`. `pnpm -r build` in step 6 already builds `ops/dist`.

1. Write `/etc/fools-gold/ops.env`, mode 600. Mission control gets its own file so it never holds the switchboard's prize keys (`REAL_CODE_KEY`, `PRIZE_HMAC_KEY`, `SANDBOXD_TOKEN`). Copy `ADMIN_TOKEN` from `control.env`.

   ```ini
   ADMIN_TOKEN=...           # same as control.env
   OPS_PASSWORD=...          # openssl rand -base64 18
   OPS_SESSION_SECRET=...    # openssl rand -hex 32
   OPS_COOKIE_SECURE=1
   OPS_TRUST_PROXY=1
   VULTR_API_KEY=...
   ```

2. Create `/etc/systemd/system/fg-ops.service`:

   ```ini
   [Unit]
   Description=Fool's Gold mission control
   After=network-online.target fg-switchboard.service

   [Service]
   WorkingDirectory=/opt/fools-gold/app/ops
   EnvironmentFile=/etc/fools-gold/ops.env
   Environment=SWITCHBOARD_URL=http://127.0.0.1:8787
   ExecStart=/usr/bin/node server/main.ts
   Restart=always
   RestartSec=2

   [Install]
   WantedBy=multi-user.target
   ```

   Then run `systemctl daemon-reload && systemctl enable --now fg-ops`.

3. The Caddyfile in `switchboard/DEPLOY.md` step 7 already has these two blocks, inside `route` and before `handle_path /api/*`. If your Caddyfile is older, add them there. Don't strip the prefix: the ops server expects `/ops`.

   ```caddy
   redir /ops /ops/ 308

   handle /ops/* {
   	reverse_proxy 127.0.0.1:8790 {
   		flush_interval -1
   	}
   }
   ```

   Then run `systemctl reload caddy`.

**Check:**
- `curl -sI https://<host>/ops` answers 308 to `/ops/`.
- `curl -s https://<host>/ops/api/stream` answers 401.
- Signing in at `https://<host>/ops/` shows the attempts.
- The fleet panel lists `fg-control` and `fg-sandbox`. If it says the key refused the machine, the control VM's address needs to go on the Vultr key's access list.
