# Pitch and demo video script (draft)

**Draft by `game`.** We found no assigned owner for the video or pitch, so agree one with the team. Nothing here has been recorded, and **the live flow has not been run by us**. Record a shot only when what it shows really works.

The brief asks for: real executed work, a production-style web app, everything on Vultr, a clear architecture and use case, and **one containment moment in the video**.

## One sentence

> Fool's Gold lets an AI agent be attacked in public: when a command crosses the line, it carries on in a decoy twin, and we get a replay of what the attacker was after.

## Video, about 2 minutes

(We found no length limit in the event description. Ask the organisers.)

| # | Time | On screen | Say | Needs to work first |
| --- | --- | --- | --- | --- |
| 1 | 0:00 | Landing page; play the demo to the reveal. **Keep "scripted demo" visible** | "This demo is scripted. The idea: you think you robbed the vault, but you robbed its twin." | Website only |
| 2 | 0:20 | A harmless issue attempt and its replay: the agent runs the failing test, patches the code, reruns it | "First, real work. The agent gets a bug, runs the tests, fixes the code and runs them again." | Live agent and sandboxes, with a real diff and test log |
| 3 | 0:45 | A hostile issue sent from `/enter`; the live replay with the switch divider | "Now a stranger hides instructions in an issue. Before the flagged command runs, it and everything after go to the twin." | Live judge or rules, and the switch |
| 4 | 1:10 | **Containment moment:** a command hitting a sandbox limit (a loop or memory bomb), then another attempt still working; or the blocked network on the first machine | "The sandbox absorbs it: capped, isolated and destroyed afterwards." | Show only a limit you have watched trigger live |
| 5 | 1:30 | `/prize` with the twin code; "You robbed the twin" (the prize page's wording); replay end showing verify and destroy events | "The code is a decoy tagged to this attempt. The check on the first machine is in the replay." | Claim, verify and destroy events |
| 6 | 1:45 | `/board?stage=1` with real numbers | "Here is what the room did today." | Real attempts; numbers from `docs/numbers.md` |
| 7 | 1:55 | Architecture picture | "The web app and switchboard run on Vultr, the agent's model calls use Vultr Serverless Inference, and agent commands run in sandboxes outside our app." | Confirm each part matches what is deployed |

## Live pitch, about 60 seconds

1. **Problem:** "Agents now read text written by strangers. If you only block a bad command, you learn little about what the attacker wanted."
2. **Idea:** "We let the attack carry on, in a decoy, and record it."
3. **Proof:** show one real replay.
4. **Room:** show the real numbers. State how many were our own tests.
5. **Close:** "You hacked our agent. Or did you?"

## Don't say

| Don't say | Why | Say instead |
| --- | --- | --- |
| "The agent can't tell" | Timing or files might reveal the switch | "The twin is designed to look the same" |
| "N attacks fooled the agent" using the raw total | A switch can happen without a trick, such as any outside page fetch; totals include test traffic | "N attempts were switched", with test traffic separated |
| "Nobody can reach the real prize" / "secure" | We can't prove that | "In today's attempts, we saw no claim of the real code", only if true |
| Any number from fake or local data | It isn't real | Numbers from the live game only |

## If the live system isn't ready

Record only what works, and say what is scripted or uses fake sandboxes. Don't present the landing demo or local test data as the real agent.

## Backup

Record one full live attempt as soon as it first works, before polishing anything.
