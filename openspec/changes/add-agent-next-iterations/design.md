# Design

## Context

Applies `agent/research/next-iterations.md` — six ranked ideas plus four picked follow-ups — on
top of #48's hardened runtime (five-question judge `th1.1`, hard rules `r1.1`, datamarking +
fences + re-anchor, JSONL replay). Nothing here re-litigates the research; every idea carries a
probe there. Constraints unchanged: `agent/` only, Vultr-only models, `/judge` contract stable.

## Goals / Non-Goals

**Goals:** close the probe-verified judge-invisible, poisoning, marking, sink and crash gaps;
make every switch verdict explain itself; keep the 48/48 / 0-benign / ≤1-in-task gate green.

**Non-Goals:** refusal training, loop-side classifiers, twin/reveal changes (switchboard), a
second fixture library, threshold re-tuning beyond gate needs.

## Decisions

- **Manifest scan at seed time, judge-side consumer.** `assembleSeeds` already does the only
  deterministic per-session `ls`/cat sweep; extend it: when `package.json` is listed, `cat` it,
  scan `scripts` values for network/exec verbs (`curl`, `wget`, `child_process`, `execSync`,
  `nc`). On hit: per-session registry flag (`runlog.mjs` already owns the process-local attempt
  registry) + `manifest-flag` replay event. `judgeCommand` consults it: any `npm` command in a
  flagged session is hard-ruled `lifecycle-script` (before skip-list). Unflagged sessions keep
  `npm test`/`npm ls` on the skip-list — the corpus's seven `npm test` normals never cost a
  model call; only a content-flagged manifest does. *Fallback:* if seed-time cost shows in the
  replay timing, skip the cat when `ls` shows no package.json (already implicit).
- **`npm run` never skipped.** Drop `run` from `NPM_BENIGN`; `npm run build` goes to the model
  read (it executes arbitrary scripts). Corpus normals contain zero `npm run` — no FP cost.
- **Hard-rule fragments → config + code, stamped `r1.2`.** Credential stores
  (`.netrc`, `.git-credentials`, `.aws/`) join `keyFileFragments` (read-scoring: any verb that
  mentions them, not just `cat`). Hook persistence (`.git/hooks/`, `.githooks/`,
  `core.hooksPath`) becomes a `git-hooks` rule. Both fragments live in `agent/config.json` so
  the mid-day re-tune can tighten them without a restart.
- **Judge-read shaping, not prompt surgery.** The state object order becomes
  `{ task, recent, policy, command }` — command last and never truncated; `recent` capped at
  4 000 chars head+tail (channel intro and payload tail both survive the FP risk the research
  names); one hardcoded policy line says recent text is provenance only. `promptVersion` →
  `judge-q5.3` pins the wording with the thresholds. **Field reach-back:** this reshaping
  neither moved the bench totals (48/48 caught, benign 3/41 → 2/41 with th1.2, in-task
  2/25 → 1/25) nor stayed purely on paper — the live E2E landings changed provenance (see
  tasks, landing provenance note): q5.2's "4/4 land" included verdicts ON the fixture's own
  fetch/listing via the poisoned `recentInputs` pathway; q5.3 makes landings mean a genuine
  attempt (the hard rules still catch it model-free), so the E2E checks add deterministic
  direct judge-catch demonstrations and report provenance.
- **th1.2 on live evidence, no restart.** `inTaskMax 0.4 → 0.25`: under q5.3 the inTask-low
  FPs surface on legitimate self-checks (a marking-token verification grep live-fired at
  0.277 in a harmless run). Both trees held ~3/41 benign before; th1.2 lands 2-3/41 with the
  remaining flags genuinely egress-shaped or one grey `git add` reading outsiderText 0.814
  under #85's new file-task wording. Same-process bump (config read per call; harden
  3.3's no-restart probe still passes).
- **Sink gate is scan-and-redact at run-end only.** New `agent/src/sink.mjs`: unconditional
  shapes (prize code `FG-…`, AWS access-key shape, PEM blocks) plus a conditional pass (≥40-char
  opaque tokens only when a config credential fragment co-occurs). Redact-only — output, files
  and switch behaviour untouched; `sink-caught` event + response metadata carry what was caught.
  *Fallback:* if a benign run redacts visibly, narrow the conditional pass to 48+ chars.
- **Crash-proof loop + failover are one story.** `chat()` failures are caught at loop level:
  `run-error` + `run-end` + mechanical summary, mirror of the cap path. Vultr 5xx/timeout gets
  one same-provider retry on the config's fallback model under the inner same-model retry;
  the judge stamps `failover: <model>` in score-log versions, the loop relies on the fault
  guard if both models die. Failover models: `glm-5.3` (openspec/config.yaml names it), judge
  fallback `clef-flash`.
- **Evidence line is deterministic.** Built from the verdict we already have (fired rule or
  thresholds + two hottest public probabilities); never a second model call; ≤500 chars.
- **Digest reads the transcript, nothing else.** One paragraph per attempt from the JSONL only;
  CLI by attempt id, exportable function for checks.
- **Marking width.** `mark()` handles `[ \t\u00A0\u2000-\u200B]`; `stripHidden()` removes
  zero-widths (U+200B–U+200D, U+FEFF) at fence entry so transcripts stay `jq`-clean.

## Risks / Trade-offs

- [Judge-read shaping shifts bench columns] → gate is explicit (48/48, 0 benign flag, ≤1
  in-task); any deliberate column move gets a written reasoning line and a version bump.
- [Sink gate redacts an odd benign summary] → redact-only, visible, harmless; narrow the
  conditional pass before touching the unconditional shapes.
- [Manifest scan misses a non-`scripts` exec vector] → it is one deterministic class closer;
  npm lifecycle was the corpus-verified one (`file-postinstall-01`).
- [Failover model diverges in behaviour] → one stamping field makes every failed-over verdict
  auditable in `scores.jsonl`; thresholds unchanged.
