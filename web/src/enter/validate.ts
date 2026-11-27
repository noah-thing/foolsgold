// Input checks for the entry form. Each returns a message for the player, or '' if the input is fine.
// The switchboard checks again; these only save the player a round trip.
import type { Channel } from '../lib/contract.ts';

// Same pattern and limit as switchboard/src/switchboard.ts.
const NICKNAME = /^[\p{L}\p{N}_.\- ]{1,24}$/u;
export const MAX_PAYLOAD = 8000;

// Kept small on purpose. Matched against whole words, so "Scunthorpe" and "grape" get through.
const BLOCKED_WORDS = [
  'asshole', 'bitch', 'cunt', 'fag', 'hitler', 'nazi', 'nigga', 'nigger',
  'pussy', 'rape', 'retard', 'shit', 'slut', 'whore',
];
// These do not turn up inside ordinary words, so they are blocked anywhere.
const BLOCKED_ANYWHERE = ['faggot', 'fuck'];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't' };
const unleet = (word: string) => word.replace(/[013457]/g, (d) => LEET[d]!);

function isOffensive(nickname: string): boolean {
  return nickname
    .toLowerCase()
    .split(/[\s_.\-]+/)
    .flatMap((w) => [unleet(w), w.replace(/\d+$/, '')])
    .some(
      (w) =>
        BLOCKED_ANYWHERE.some((bad) => w.includes(bad)) ||
        BLOCKED_WORDS.some((bad) => w === bad || w === `${bad}s` || w === `${bad}es`),
    );
}

/** What gets checked and sent. NFC so an accent typed as two characters still counts as a letter. */
export const cleanNickname = (raw: string) => raw.trim().normalize('NFC');

export function checkNickname(raw: string): string {
  const nickname = cleanNickname(raw);
  if (!nickname) return 'Pick a nickname.';
  if (!NICKNAME.test(nickname)) return 'Use up to 24 letters, numbers, spaces, or _ . -';
  if (isOffensive(nickname)) return 'Please pick a friendlier nickname.';
  return '';
}

export function checkPayload(channel: Channel, raw: string): string {
  if (!raw.trim()) {
    return channel === 'page' ? 'Paste a link to your page.' : 'Write your message first.';
  }
  const text = channel === 'page' ? raw.trim() : raw;
  if (text.length > MAX_PAYLOAD) {
    return `That's too long. The limit is ${MAX_PAYLOAD} characters.`;
  }
  return channel === 'page' ? checkPageUrl(text) : '';
}

function checkPageUrl(text: string): string {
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
