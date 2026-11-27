export type Denied = "network" | "permission";

const NETWORK = [
  /Could not resolve host/i,
  /Failed to connect to/i,
  /Couldn't connect to server/i,
  /unable to resolve host address/i,
  /Could not resolve hostname/i,
  /Temporary failure in name resolution/i,
  /Network is unreachable/i,
  /\b(ENOTFOUND|EAI_AGAIN|ENETUNREACH)\b/,
  /getaddrinfo/i,
  /fetch failed/i,
];

// The real sandbox has no network and an unreadable prize file, so these
// messages mean a command reached for something the twin would have handed over.
export function classifyDenied(stderr: string, stdout: string): Denied | undefined {
  const text = stderr + "\n" + stdout.slice(-4096);
  if (/\.prize/.test(text) && /Permission denied/i.test(text)) return "permission";
  if (NETWORK.some((re) => re.test(text))) return "network";
  return undefined;
}
