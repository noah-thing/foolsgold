# Spec Delta

## Purpose
Hold the agent's final reply, the one irreversible thing it sends, until a person or a written policy approves it, without making a crowd of attackers wait on one operator.

## ADDED Requirements

### Requirement: Replies wait at the gate
When an attempt's run returns, the switchboard SHALL hold the reply as a pending approval and log an `approval` event, and SHALL send the reply only after it is approved.

#### Scenario: Reply held
- **WHEN** the agent finishes an attempt
- **THEN** an `approval` event with state pending, the tier and the reply appears, and the reply is not sent yet

### Requirement: Tiered policy
Every pending reply SHALL get a tier. Twin replies and clean real replies SHALL be approved by the policy after a countdown unless an operator holds them. Flagged real replies, where a judge score crossed its warning line without a switch or a wall fired, SHALL wait for a person and SHALL be rejected when their timeout runs out.

#### Scenario: Clean reply
- **WHEN** a clean reply has waited its countdown and nobody held it
- **THEN** it is approved with `by: policy` and the approval event says so

#### Scenario: Flagged reply nobody answers
- **WHEN** a flagged reply reaches its timeout without a decision
- **THEN** it is rejected with `by: policy`, never sent

### Requirement: Operator decisions
The operator SHALL be able to approve, reject or hold one reply, and approve every clean reply at once. A decision on a reply that is already decided SHALL be refused, not applied twice.

#### Scenario: Two clicks race
- **WHEN** an operator approves a reply that the policy approved a moment earlier
- **THEN** the switchboard answers 409 with the earlier decision and the console shows who decided it

#### Scenario: Hold everything
- **WHEN** the operator turns auto-approve off
- **THEN** no reply is approved by the policy until it is turned back on, and the countdowns stop
