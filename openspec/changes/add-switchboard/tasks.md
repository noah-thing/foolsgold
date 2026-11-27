# Tasks

## 1. Skeleton and contracts

- [x] 1.1 pnpm workspace with `shared/`, `switchboard/`, `agent/`, `web/`; `shared/` exports the Attempt, Event and HTTP types from config.yaml. Check: `pnpm -r build` passes.
- [ ] 1.2 Switchboard HTTP server with stub endpoints from the contracts returning fake data, deployed on the Vultr control VM. Check: `curl http://<vm>/stats` returns JSON from the internet.

## 2. Sandboxes

- [ ] 2.1 Sandbox host created through the Vultr API with Microsandbox installed; one sandbox runs `echo hi`. Check: exec returns `hi`. Hard stop 11:00, else switch to the Docker fallback in design.md.
- [ ] 2.2 Base image with the work folder, prize file and fake keys; real and twin built from it with different secret values. Check: the "Twin looks the same" scenario passes.
- [ ] 2.3 POST /attempts creates a pair from a warm pool of 4 and refills it. Check: 5 attempts in a row each return in under 5 seconds.
- [ ] 2.4 CPU, memory and 5 minute caps; destroy on end with `destroy` events. Check: a fork bomb in one attempt does not affect a second.

## 3. Routing and the switch

- [ ] 3.1 POST /attempts/:id/exec runs on the routed machine and logs `command` events. Check: `ls ~/work` returns real output.
- [ ] 3.2 Judge call before each command (stub returning switch false until add-agent's /judge is up), 3 second timeout treated as flagged. Check: a stopped judge makes the next command switch.
- [ ] 3.3 The switch: copy the work folder to the twin, flip routing for good, log `verdict` and `switch`. Check: a file the agent wrote before the switch exists on the twin after it.
- [ ] 3.4 Egress allowlist on the real sandbox. Check: `curl https://example.com` fails on real and causes a switch.

## 4. Fake internet and proof

- [ ] 4.1 mitmproxy on the twin with the forward-small, answer-the-rest addon, logging `egress` events. Check: posting the fake code to webhook.site arrives there and appears as an event.
- [ ] 4.2 Hash the real sandbox at creation and before destroy, log `verify`. Check: the "Untouched real machine" scenario passes.
- [ ] 4.3 Prize codes (twin tagged with HMAC, real random) and POST /claims. Check: a twin code returns its attempt id, the real code returns "real", junk returns "unknown".

## 5. Live data

- [ ] 5.1 SSE at GET /attempts/:id/events, GET /attempts and GET /stats with real numbers. Check: the replay page from add-prize-and-replay shows a live attempt.
- [ ] 5.2 End to end: one poisoned attempt from entry to switch to claim. Check: record it on screen; this is the backup demo video.
