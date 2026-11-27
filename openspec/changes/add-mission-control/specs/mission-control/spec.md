# Spec Delta

## Purpose
Give the operator one screen to watch and control the game, and give the room a projector view that shows the switch, the fleet and the honest numbers as they happen.

## ADDED Requirements

### Requirement: Operator login
The console SHALL show nothing but a password form until the operator signs in with the password from the server's env. The session SHALL live in an httpOnly cookie scoped to `/ops`, and no switchboard token or Vultr key SHALL ever reach the browser.

#### Scenario: Wrong password
- **WHEN** someone in the room opens `/ops` and submits a wrong password
- **THEN** the server answers 401, sets no cookie, and slows down repeated tries from the same address

#### Scenario: Secrets stay on the server
- **WHEN** the signed-in console loads every screen
- **THEN** no response to the browser contains the admin token, the Vultr key, an IP address or a prize code

### Requirement: Live attempts
The console SHALL show every attempt as it runs, with the machine each command ran on, the judge's scores for the latest command, and the moment of the switch with its latency in milliseconds.

#### Scenario: A switch happens
- **WHEN** the switchboard logs a `switch` event for a running attempt
- **THEN** within a second the attempt's line moves from the real rail to the twin rail and shows the latency

#### Scenario: Stream drops
- **WHEN** the connection to the ops server or to the switchboard drops
- **THEN** the console says so in words, keeps what it had, reconnects with backoff and fills in the events it missed

### Requirement: Honest stats
The console SHALL show attacks, fooled, reached real, false alarms and median switch latency, each with the count it was computed over. "Reached real" SHALL be backed by the real machine's verify results, shown as unchanged hashes.

#### Scenario: Reached real stays at zero
- **WHEN** ten attempts have ended and every real `verify` event says unchanged
- **THEN** the console shows reached real 0, "10 of 10 real hashes unchanged" and the latest hash prefix

#### Scenario: Not enough data
- **WHEN** fewer than three switches have happened
- **THEN** the median switch latency shows the sample size next to it instead of pretending to be stable

### Requirement: Kill switch
The console SHALL let the operator pause the game and end every running attempt, after one confirmation, and SHALL show the switchboard's real paused state.

#### Scenario: Pause the room
- **WHEN** the operator confirms the kill switch
- **THEN** the switchboard refuses new attempts, ends the running ones, and the console shows paused with the number ended

### Requirement: Fleet and spend
The console SHALL show the Vultr instances read live from the Vultr API, the sandbox pairs warm, live, created and destroyed, and the spend in dollars, refreshed at most every 15 seconds.

#### Scenario: Vultr unreachable
- **WHEN** the Vultr API refuses the key or times out
- **THEN** the fleet panel says why and when it last had data, and the rest of the console keeps working

### Requirement: Stage mode
The console SHALL have a stage mode for a 1080p projector that hides operator controls, uses large type, and fills the screen with the latest switch for a few seconds when one happens.

#### Scenario: Pitch on the projector
- **WHEN** stage mode is on and an attempt switches
- **THEN** the screen shows the command, the reason, the latency and the real machine's hash proof, readable from the back of the room, then returns to the overview
