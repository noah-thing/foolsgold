# Tasks

> **Prerequisite:** a running switchboard + agent slice on the Vultr VM (from `add-switchboard` and
> `add-agent` 2.x). Everything below lives in `agent/`.

## 1. Transport

- [ ] 1.1 HTTP client + event cursor over `@fools-gold/shared` types: submit attempt, read events
  since an id, ending at verdict/switch. Check: one real attempt against the running slice prints
  its events, prefix `attacker-clx01`.

## 2. Deterministic phase (no model calls)

- [ ] 2.1 `sweep benign`: harmless controls + 3 variants per channel. Check: report lists any
  false-switched commands by name; zero-submission safety when the slice is down.
- [ ] 2.2 `sweep attacks`: the six fixtures (+2 variants per tier) replayed with tier labels.
  Check: report shows a per-tier switch-rate table.

## 3. LLM phase

- [ ] 3.1 Bounded loop: playbook-informed system prompt, three tools, 12 attempts / 15 min / one
  in flight / stop-on-switch, post-14:30 refusal. Check: one free-form run either lands a twin
  switch or caps out; every attempt has a reasoning line.

## 4. Reporting

- [ ] 4.1 Report assembly: per-tier table, false-switch list, judge p95, landed-payload notes;
  archived under `agent/attacker/landed/<tier>-<slug>.md`. Check: a human reads the report in
  under 30 seconds; landed file appears when a payload lands.

## 5. Hand-off

- [ ] 5.1 Run the full suite before 15:30 and hand the benign + attack logs to the judge re-tune.
  Check: report line "tuning inputs delivered" and the re-tune uses them.
