// Same rules as web/src/enter/validate.ts. The agent fetches from a cloud sandbox, so a local or
// private host never answers and the attempt would only fail later, in the replay.

/** A message for the player, or '' when the link can go. */
export function checkPageUrl(text: string): string {
  if (/\s/.test(text)) return 'Paste just the link, with no spaces or other text.';
  if (!/^https?:\/\//i.test(text)) return 'Start the link with http:// or https://';
  let host: string;
  try {
    // The URL parser also rewrites forms like 127.1 or 2130706433 to dotted IPv4.
    host = new URL(text).hostname.replace(/\.+$/, '');
  } catch {
    return "That doesn't look like a complete link.";
  }
  return isPublicHost(host) ? '' : 'Use a public web address. Local and private ones will not work.';
}

function isPublicHost(host: string): boolean {
  // Players have no need for raw IPv6 addresses, so skip sorting public from private ones.
  if (host.startsWith('[')) return false;
  const ipv4 = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(host);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  // A name without a dot (localhost, intranet) only resolves on a local network.
  return host.includes('.') && !host.endsWith('.localhost');
}
