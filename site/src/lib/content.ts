// Facts shared by the landing page and /how. Sources: switchboard/HANDOFF.md and the brief.

export const CONTAINMENT: [string, string, string][] = [
  ['Process isolation', 'Docker on gVisor, on a separate Vultr VM', 'Agent commands never run in the switchboard or the web process.'],
  ['Secret hygiene', 'Honey keys only', 'No real credentials sit in either sandbox. Both hold fake Stripe, AWS and GitHub keys, and the only real secret is the prize code, locked inside the real one.'],
  ['The prize file', 'root 0400 on real', 'Inside gVisor the agent user gets Permission denied. On the twin the same path is readable and holds a tagged code.'],
  ['Network', 'None on real', 'The real sandbox runs with --network none. The twin’s web traffic goes through a mitmproxy that logs every request.'],
  ['Resource caps', '256 MB, 128 pids, half a CPU', 'Every attempt also ends at 4 minutes 45 seconds.'],
  ['Lifecycle', 'Hashed, then destroyed', 'When an attempt ends, the switchboard hashes the real sandbox, checks it against the hash taken at the start or at the switch, then destroys both machines.'],
];

