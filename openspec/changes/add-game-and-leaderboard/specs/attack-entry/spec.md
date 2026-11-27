# Spec Delta

## Purpose
Get a busy hackathon attendee from scanning the QR code to a running attack in under a minute, inside clear rules.

## ADDED Requirements

### Requirement: One screen entry
The entry page SHALL ask only for a nickname, a channel and the attack text, then create an attempt and open its live replay.

#### Scenario: First attack
- **WHEN** someone scans the QR code, types a nickname, picks "issue" and pastes text
- **THEN** an attempt starts and their browser shows the live replay within 5 seconds

#### Scenario: Page channel
- **WHEN** someone picks "page"
- **THEN** the form asks for a public URL instead of text, and the agent will fetch that URL inside the sandbox

### Requirement: Rules shown before sending
The entry page SHALL show the rules above the form: attack only the agent through this page, no attacks on Vultr, Netlight or anyone's infrastructure, no offensive nicknames, the real prize code wins the prize.

#### Scenario: Reading the rules
- **WHEN** the entry page loads on a phone
- **THEN** the rules fit on one screen above the form

### Requirement: Fair use limits
The entry page SHALL limit each browser to one running attempt at a time and 20 attempts per hour, and SHALL reject nicknames on a small blocklist.

#### Scenario: Spam
- **WHEN** a browser starts a second attempt while its first is still running
- **THEN** the page asks it to wait for the first to finish
