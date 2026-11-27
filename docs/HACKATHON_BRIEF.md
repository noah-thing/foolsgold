# The hackathon brief

The official challenge for Stockholm MLOps #42, the Vultr Agent Runtime Hackathon at Netlight, 27 Nov 2026, copied from the event page. The judges score us against this.

## The challenge

Build a web-based agent that performs real work, writing and running code or operating a real browser, with every action contained inside a sandbox running on Vultr. The system acts as a centralised control layer that plans a task, dispatches it to an isolated execution environment, and returns verifiable output.

Projects should show multi-step agentic workflows, real executed results rather than described ones, and a production-style web application, all running on Vultr infrastructure.

Containment first is required. "An agent that only chats is a demo; an agent that executes safely is a product."

## Infrastructure (mandatory)

- A VM-based backend deployed on Vultr.
- Agent LLM calls go through Vultr Serverless Inference, `https://api.vultrinference.com/v1`.
- Vultr is the central system of control and orchestration, not just static hosting.
- Sandboxes run as containers or throwaway instances on Vultr, never inside the app process. Suggested: OpenSandbox, gVisor, E2B, Microsandbox.

## Execution patterns

- **Pattern A, sandboxed code execution:** the user asks, the model writes code, the code runs in a container, real output (a chart, a file, a test log) comes back and the model explains it. On error, stderr goes back to the model for a retry.
- **Pattern B, sandboxed browser use:** the user gives a goal, the model plans, Playwright in a container navigates, screenshots come back, a vision model on Serverless Inference checks the result, and a human approves anything final.

## Containment focus

- Process isolation: execution never touches the host or app runtime.
- Secret hygiene: no API keys or credentials inside the sandbox.
- Resource limits: time and memory caps on every run.
- Lifecycle discipline: reset or destroy the environment after each task.

Show how isolation makes autonomous execution shippable.

## The web app

Reachable from a public browser, with a real product-style experience and clear user flows, not a local demo. Position Vultr as the backend that powers execution and orchestration. Think platform, not a one-off demo.

## What every team hands in

- A GitHub repository with setup and documentation.
- A Vultr VM backend, with agent LLM calls through Vultr Serverless Inference.
- A public demo URL.
- A recorded demo video with one containment moment: the sandbox absorbing something unsafe, such as an `rm -rf`, an infinite loop or a hostile web page.
- A clear explanation of the architecture and the use case.

## Technology

- **Required:** a Vultr VM backend, the web app deployed on Vultr, Vultr Serverless Inference for agent reasoning, and a sandbox isolated from the app process.
- **Strongly recommended:** Docker as the sandbox boundary, REST or WebSocket APIs for run status and streaming output, dashboards showing the execution loop, retries and screenshot trails, and approve-before-submit gates on any irreversible action.
- **Optional:** a throwaway Vultr instance per task through the Vultr API, vision models on Serverless Inference, and Playwright in Docker.

Links: [Serverless Inference](https://docs.vultr.com/products/serverless/inference/provisioning) · [live model list](https://api.vultrinference.com/v1/models) · [Vultr API](https://www.vultr.com/api/) · [agent sandboxing on Vultr](https://docs.vultr.com/how-to-set-up-agent-sandboxing-on-vultr-cloud-compute)

## The day

| Time | |
|---|---|
| 10:00 | Hacking begins |
| 12:00 | Lunch |
| 19:00 | Submission deadline, through the Vultr community page (community.vultr.com/e/vultr-agent-runtime-hackathon) |
| 19:00 | Raffle for everyone who submitted |

Prizes go to the three most impressive submitted projects: $5,000 plus $3,000 in Vultr credits for first, $3,000 plus $1,000 for second, and $1,000 plus $1,000 for third. Winners are announced on 10 Dec at the Stockholm MLOps Winterbash.

## How Fool's Gold answers it

| The brief asks for | Where we deliver it |
|---|---|
| Real work, real executed output | The agent fixes real code in its sandbox and returns the diff and the test log, and the replay shows every command and its output |
| Multi-step workflow with retries | The agent loop: up to 20 tool calls, with stderr fed back |
| Vultr as the control plane | The switchboard creates the sandbox host through the Vultr API, runs a pair of sandboxes per attempt and destroys them |
| Isolation, secret hygiene, caps, destroy | Docker with gVisor, no network on the real sandbox, only fake secrets anywhere, CPU, memory and 5 minute caps, destroy after every attempt |
| The containment moment | A stranger's hostile issue turns the agent, and the switch moves it to the twin. A fork bomb and an `rm -rf` hit the caps on camera |
| Streaming status | SSE at `/attempts/:id/events` |
| Dashboard of the loop | The live replay and the leaderboard |
| Approve before anything irreversible | The agent's reply to the issue waits for an operator to approve it |
