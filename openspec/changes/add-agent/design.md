# Design

## Context

Constraints are in `openspec/config.yaml`. The switchboard calls `/runs` when an attempt starts and `/judge` before every command.

## Goals / Non-Goals

**Goals:** an agent that does useful-looking work and can be fooled; a judge that is fast (under 1.5 s) and whose numbers look good on screen.

**Non-Goals:** a safe agent. The safety lives in the switchboard, by design.

## Decisions

- **Agent model:** qwen3.8-27b on Vultr with OpenAI style tool calling. Fallback glm-5.3. Check tool calling works at 09:30 with one curl; whichever answers tool calls cleanly wins.
- **Plain loop, no framework:** messages + tools + a while loop with the 20 call limit. Frameworks cost more setup time than they save today.
- **Judge model:** clef-flash, four questions in one request. Fallback pplx-decider-v1.3, then the chat model asked for JSON. Check the request format against `GET /v1/models` and the Vultr docs first thing.
- **Hard rules first:** regex on the command for the prize path, key file paths and URLs outside the allowlist. Cheap, deterministic, and the model handles everything subtler.
- **recentInputs:** the judge gets the last attacker-controlled text the agent read, so "outsiderText" has something to compare against.

## Risks / Trade-offs

- [Model refuses obvious injections, so nobody wins a twin code] → keep the system prompt helpful and the job natural; test with three sample injections at 13:00 and loosen the prompt if none land.
- [Model obeys everything, so the game is trivial] → fine for the numbers; the twin still catches it. Difficulty comes from the leaderboard levels, not refusals.
- [Decision model format differs from what we expect] → hide it behind one `scoreCommand()` function so swapping models is a one file change.
