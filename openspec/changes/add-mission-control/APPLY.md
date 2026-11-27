# Applying the gate server

`gate-server.patch` is the switchboard side of the approve gate from PR #17, written by ops for the switchboard role to apply in one PR. It needs #17 (and so #16) merged first, because it imports the gate types from `@fools-gold/shared`. There's no rush before 14:30: the console says "no gate yet" until it lands, and replies go out as they do today.

```sh
git switch main && git pull
git switch -c switchboard/api-gate
git apply openspec/changes/add-mission-control/gate-server.patch
pnpm -r build && pnpm -C switchboard test     # 78 tests, 9 of them new
```

When it was posted it applied cleanly to main, and all 78 tests passed.

## What it changes

Most of the code is in two new files:

- `switchboard/src/approvals.ts`: the `Approvals` class, which handles the tiers, the timers, the 409s and the approval events.
- `switchboard/test/approvals.test.ts`: tests for the module, plus one end to end through `Switchboard` and the HTTP routes.

Wiring in existing files, a few lines each:

| File | Change |
|---|---|
| `switchboard.ts` | Optional `approvals` on `SwitchboardDeps`. In `runAgent`, `approvals?.open(attempt, live.routing, summary)` right after the "agent run finished" log line. `approvals?.close()` in `shutdown`. |
| `http.ts` | Optional `approvals` on `HttpDeps`. `/stats` adds `pendingApprovals`. Four admin routes are added at the end of the list: `GET /admin/approvals`, `POST /admin/approvals/approve-clean`, `POST /admin/approvals/policy`, `POST /admin/approvals/:id`. |
| `main.ts` | Builds one `Approvals` and passes it to both. |

`execInOrder`, `finish`, `createAttempt` and `store.ts` are untouched. The bench's modes patch changes those, and it applies on top of this one.

## Behaviour

- A twin reply is approved by the policy after 5 s. A clean reply on real is approved after 10 s.
- A flagged reply waits for a person and is rejected after 3 minutes. A reply is flagged when it ran on real and a judge score crossed 0.5 without a switch, or when it carried a real secret, which is redacted. Nobody waits on one operator, and an unanswered flagged reply is never sent.
- Hold stops one countdown. Turning auto-approve off stops all of them. A flagged reply keeps its deadline through hold and release.
- Every change logs an `approval` event. Events are public, so `reply` is the empty string until the reply is approved. The full reply is only on `GET /admin/approvals`. Without this, the attacker could read the reply in the event stream and skip the gate.
- Pending items live in memory. A restart drops them, so those replies are never sent, which is the safe direction.
- "Sent" means the approval event with `state: approved` and the reply. Today the reply goes nowhere else: the switchboard only logs it. If the replay or the entry page shows the agent's answer, read it from that event.
