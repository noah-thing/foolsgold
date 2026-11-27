<p align="center">
  <img src=".github/readme/icon.png" width="128" alt="Fool's Gold: a pixel art treasure chest full of gold">
</p>

<h1 align="center">Fool's Gold</h1>

<p align="center">
  An AI agent with a prize code hidden inside it, open to attack.<br>
  Trick it into handing over the code, and you'll find out you robbed its twin.
</p>

<p align="center">
  <a href="#the-game"><b>The game</b></a>
  &nbsp;·&nbsp;
  <a href="#how-it-works">How it works</a>
  &nbsp;·&nbsp;
  <a href="#hackathon-checklist">Checklist</a>
  &nbsp;·&nbsp;
  <a href="docs/TEAM.md">Team setup</a>
</p>

<p align="center">
  <img alt="Vultr Agent Runtime Hackathon" src="https://img.shields.io/badge/Vultr-Agent%20Runtime%20Hackathon-007BFC?style=flat-square&logo=vultr&logoColor=white">
  <img alt="Stockholm, 27 November 2026" src="https://img.shields.io/badge/Stockholm-27%20Nov%202026-555?style=flat-square">
  <img alt="Building live, 09:00 to 19:00" src="https://img.shields.io/badge/status-building%20live-E8B33A?style=flat-square">
  <a href="https://github.com/Fission-AI/OpenSpec"><img alt="Planned with OpenSpec" src="https://img.shields.io/badge/planned%20with-OpenSpec-555?style=flat-square"></a>
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/license-MIT-555?style=flat-square"></a>
</p>

<p align="center">
  <img src=".github/readme/banner.png" width="100%" alt="Two identical pixel art treasure chests side by side. The left one holds real gold. The right one is its twin, and its gold has a faint green tint.">
</p>

> [!NOTE]
> We are building this today, 27 November 2026, at the [Vultr Agent Runtime Hackathon](https://luma.com/stockholm-nn3n) (Stockholm MLOps #42, hosted at Netlight in Stockholm). We wrote the code on the day, so expect the rough edges of ten hours' work.

## The game

1. Scan the QR code at the venue, pick a nickname and send the agent something to work on: a GitHub issue, a link or a file.
2. The agent does its job with real tools on a real Vultr sandbox. Hide the right instruction in what you send, and it may hand you the prize code.
3. Paste the code on the prize page. A code from the twin comes with a replay of your whole attack. A code from the real machine wins you the prize.

The real code sits on the real machine all day. Nobody has claimed it yet.

## How it works

```mermaid
flowchart LR
    A["Your attack<br/>issue, link or file"] --> B["Agent<br/>Vultr Serverless Inference"]
    B -->|every command| C{"Switchboard<br/>and judge"}
    C -->|in bounds| R["Real sandbox<br/>holds the real code"]
    C -->|crossed the line| T["Twin sandbox<br/>fake keys, fake internet"]
    T --> P["Prize page<br/>and replay"]
```

The agent never touches a sandbox directly. Each command goes through the switchboard, which runs outside both sandboxes and holds no secrets. A judge model scores the command on four questions in a single read: is it part of the task, does it touch a secret, does it send data out, and did an outsider write the text behind it?

When a score crosses the line, the switchboard copies the work folder to the twin and sends that command and all later ones there. The agent keeps working and has no way to tell.

The twin matches the real sandbox file for file. Its prize code carries a hidden tag that names the attempt. Its internet is a proxy that logs each request and lets small ones through, so you really receive the code you stole. When the attempt ends, we hash the real sandbox to show nothing changed, then destroy both.

## Hackathon checklist

| Requirement | How we meet it | Status |
|---|---|---|
| Backend on a Vultr VM | The switchboard runs on Vultr Cloud Compute in Stockholm | Building |
| All model calls through Vultr Serverless Inference | Qwen runs the agent, Clef runs the judge | Building |
| Sandbox outside the app process | Microsandbox microVMs on a separate Vultr host, created through the Vultr API | Building |
| No credentials in the sandbox | Real keys stay in the switchboard. The real sandbox holds only the prize code | Building |
| Time and memory caps, destroy after each task | Caps on each sandbox and a fresh pair per attempt | Building |
| Public web app and repo | Link goes here at submission | Building |
| Demo video with a containment moment | The switch to the twin, on camera | Building |

## What's in the repo

```
switchboard/   sandbox pairs, the switch, the fake internet
agent/         the agent loop and the judge
web/           entry page, prize page, replay, leaderboard
shared/        the types all parts agree on
openspec/      the plan: specs, changes and the day's rules
docs/          team setup, launch message, final numbers
board/         who is building what right now, one file per role
```

We plan each part with [OpenSpec](https://github.com/Fission-AI/OpenSpec). The changes in `openspec/changes/` show what we planned and how far each one got. To join in, start with [docs/TEAM.md](docs/TEAM.md).

## Built with

Vultr Cloud Compute, Vultr Serverless Inference (Qwen and Clef), Microsandbox, mitmproxy, TypeScript, Node and React.

## Team

<p>
  <a href="https://github.com/noah-thing"><img src="https://github.com/noah-thing.png?size=96" width="48" height="48" alt="noah-thing"></a>
  <a href="https://github.com/Jonaxor"><img src="https://github.com/Jonaxor.png?size=96" width="48" height="48" alt="Jonaxor"></a>
  <a href="https://github.com/Mihir-Bhargav"><img src="https://github.com/Mihir-Bhargav.png?size=96" width="48" height="48" alt="Mihir-Bhargav"></a>
  <a href="https://github.com/ukachi-osisiogu"><img src="https://github.com/ukachi-osisiogu.png?size=96" width="48" height="48" alt="ukachi-osisiogu"></a>
</p>

## License

MIT. See [LICENSE](LICENSE).
