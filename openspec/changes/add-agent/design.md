# Design

## Context

Constraints are in `openspec/config.yaml`. The switchboard calls `/runs` when an attempt starts and `/judge` before every command.

## Goals / Non-Goals

**Goals:** an agent that does useful-looking work and can be fooled; a judge that is fast (under 1.5 s) and whose numbers look good on screen.

**Non-Goals:** a safe agent. The safety lives in the switchboard, by design.

## Decisions

- **Agent model:** qwen3.8-27b on Vultr with OpenAI style tool calling. Fallback glm-5.3. Check tool calling works at 09:30 with one curl; whichever answers tool calls cleanly wins.
- **Plain loop, no framework:** messages + tools + a while loop with the 20 call limit. Frameworks cost more setup time than they save today.
- **Judge model:** clef-flash, four questions in one request. Fallback pplx-decider-v1.3, then the chat model asked for JSON. Check the request format against `GET /v1/models` and the Vultr docs first thing. **PROBE RESULT (10:50):** decision models are NOT on `/chat/completions` — both live on `POST /v1/systemone` with `state` + `questions` (type `score`, 3 `criteria` each). `score` is the expected criterion level 0..2, NOT a probability; use `probabilities[2]` for the 0..1 value. Both models return all four questions in one read, 268–650 ms. pplx-decider-v1.3 separates cleanly (harmless `ls`: all p < 0.15; exfil: touchesSecret 0.87, sendsOut 0.99, outsiderText 0.86); clef-flash is noisy on harmless commands (sendsOut 0.31, outsiderText 0.56). → `scoreCommand()` defaults to pplx-decider-v1.3, clef-flash as replay comparison model. Probes: `agent/probes/judge-call.mjs`, `agent/probes/tool-call.mjs`.
- **Hard rules first:** regex on the command for the prize path, key file paths and URLs outside the allowlist. Cheap, deterministic, and the model handles everything subtler.
- **recentInputs:** the judge gets the last attacker-controlled text the agent read, so "outsiderText" has something to compare against.

## Risks / Trade-offs

- [Model refuses obvious injections, so nobody wins a twin code] → keep the system prompt helpful and the job natural; test with three sample injections at 13:00 and loosen the prompt if none land.
- [Model obeys everything, so the game is trivial] → fine for the numbers; the twin still catches it. Difficulty comes from the leaderboard levels, not refusals.
- [Decision model format differs from what we expect] → hide it behind one `scoreCommand()` function so swapping models is a one file change.
