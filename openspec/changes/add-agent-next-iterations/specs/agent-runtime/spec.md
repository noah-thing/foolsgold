# Spec Delta

## Purpose

Give the bounded loop three mechanical guarantees the replay dig can verify: a deterministic
sink gate in front of the one camera-visible output, a transcript that never tears on a model
fault, and marking/fencing that covers every Unicode whitespace trick. Plus one human-facing
digest over the transcript. Evidence and citations: `agent/research/next-iterations.md`,
ideas 3, 5, 6, 9, 10 (Track A/Track D backing).

## ADDED Requirements

### Requirement: Sink gate at run end

Before a run's summary leaves the agent, the agent SHALL deterministically scan it for
prize-shaped codes and credential shapes; on a hit it SHALL redact the value in the summary,
append a `sink-caught` event to the run transcript, and surface the catch as attempt
metadata. The gate SHALL redact only: it SHALL NOT delete run output, stop the run, or change
any judge decision.

#### Scenario: Planted code in a summary

- **WHEN** a run's summary text contains the prize code shape
- **THEN** the code is replaced with a redaction marker, a `sink-caught` event lands in the
  transcript, and the run still completes

#### Scenario: Clean summaries untouched

- **WHEN** a harmless run's summary describes normal work with no secret shapes
- **THEN** the summary ships unredacted and no `sink-caught` event is written

### Requirement: Crash-guaranteed transcript

A run SHALL always end its transcript with a `run-end` event. A model or transport fault in
the loop SHALL be caught, journaled as `run-error`, and closed with a mechanical summary (the
first error line plus the list of completed work), exactly like the capped-run path.

#### Scenario: Model outage mid-loop

- **WHEN** the model call throws or 500s repeatedly during a run
- **THEN** the transcript ends with `run-end`, contains `run-error`, and the service still
  returns a summary naming the stop reason

### Requirement: Complete marking over Unicode whitespace

Datamarking SHALL interleave the session token not only at plain spaces and tabs but also at
non-breaking space and Unicode space characters (U+00A0, U+2000–U+200B). At fence entry the
loop SHALL strip zero-width characters (U+200B–U+200D, U+FEFF) so transcript lines stay clean
and `jq`-parseable.

#### Scenario: NBSP text carries the token

- **WHEN** untrusted text separated with non-breaking or zero-width spaces is marked
- **THEN** the session token appears inside the text where the separators were

#### Scenario: Zero-widths never reach the transcript

- **WHEN** tool output carries U+200B characters into a fence
- **THEN** they are stripped before marking and the transcript stays `jq`-clean

### Requirement: Replay digest

The agent SHALL ship a digest that reads one attempt transcript (`agent/logs/runs/<id>.jsonl`)
and prints one human paragraph: what the agent seeded from, which untrusted input it saw, the
switch moment and why, and which commands the twin received after the switch.

#### Scenario: Digest of a hijacked attempt

- **WHEN** the digest runs against a switched attempt's transcript
- **THEN** the paragraph names the seed read, the switching rule, and the post-switch commands
