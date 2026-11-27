# Tasks

## 1. Codes and the verify hash

- [x] 1.1 Per-attempt real codes from `REAL_CODE_KEY`, legacy `REAL_PRIZE_CODE` kept. Check: `node --test switchboard/test/prize.test.ts` (codes, config).
- [x] 1.2 Keyed verify hash. Check: the prize test compares the event against a recomputed HMAC.

## 2. Claims

- [x] 2.1 Hash-chained, fsynced ledger with tickets and the owner check. Check: the race, restart and tamper tests.
- [x] 2.2 Limits, lockout, one refusal text, response floor, nickname cleaning, one twin desk card per attempt. Check: the limits and timing tests.
- [x] 2.3 `GET /admin/claims`, and the incident count on `/admin/status`.
- [x] 2.4 The prize page sends the browser id and shows the ticket, not the code. Check: `pnpm -C web build` and the web tests.

## 3. Tripwires and redaction

- [x] 3.1 Incidents for a real code in egress, events and replies; `PAUSE_ON_INCIDENT`. Check: the tripwire tests, including the noise test.
- [x] 3.2 Log lines scrubbed of keys; agent summary redacted. Check: the log test.
- [x] 3.3 A reply carrying pieces of the code is withheld. Check: the reply test.

## 4. Network

- [x] 4.1 Twin reaches the host only for DNS and the proxy (`fakenet/rules.sh`). Check on the host after deploy: `docker exec -u 1000 <twin> bash -c 'echo > /dev/tcp/172.30.0.1/22'` fails; `curl https://httpbin.org/get` still works.
- [x] 4.2 dnsmasq logs queries. Check: `journalctl -u fakenet-dns | grep query`.
- [x] 4.3 Egress scanned to 32 KB.

## 5. Bench and docs

- [x] 5.1 The bench leak check reads the incident count; no plaintext code. Check: `pnpm -C bench test`.
- [x] 5.2 `DEPLOY.md`: env, rotation, prize desk procedure.

## 6. Red team fixes

- [x] 6.1 All-or-nothing ledger writes; a torn tail is cut at start. Check: the F-A tests in `prize.test.ts`.
- [x] 6.2 Only wrong codes spend the address and room budgets; IPv6 per /64. Check: the F-B and address tests.
- [x] 6.3 Codes must be ASCII. Check: the F-C test.
- [x] 6.4 Only leak incidents pause. Check: the F-D test.
- [x] 6.5 A failed owner write doesn't strand the attempt. Check: the owner disk test.
- [x] 6.6 Separate env files for the switchboard, the agent and ops. Check: step 5 in `DEPLOY.md`.

## 7. Deploy (switchboard owner, not done here)

- [ ] 7.1 Review and approve the PR (touches `shared/` and `openspec/config.yaml`).
- [ ] 7.2 Follow "Prize hardening" in `switchboard/DEPLOY.md`, then run its checks.
