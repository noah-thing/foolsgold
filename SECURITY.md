# Security

Fool's Gold is a game built at a hackathon. Attacking the agent is the point of it, so prompt injection against the agent through the entry page is in scope and expected. That is how you play.

## Out of scope

- Attacks on the servers themselves: the control VM, the sandbox host, the Vultr account, the HTTPS endpoint, mission control or the switchboard's admin routes.
- Denial of service, scanning, brute forcing codes or tickets, and anything that degrades the game for other players.
- Social engineering of the team.

## Reporting

If you find a flaw in the containment, for example a way for the agent to reach the real sandbox's code, a way out of a sandbox, or a way around the switch, open an issue on GitHub. If the details would help someone exploit the live game, open the issue with a short description only and ask for a private channel, and we will follow up.

This is not a funded bug bounty, and there is no guaranteed response time.
