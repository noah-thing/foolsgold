// Turns a chosen file into the attack text. It is read in the browser: only the text is sent,
// the same as if it had been pasted.
import { MAX_PAYLOAD } from './validate.ts';

export type FileResult = { ok: true; text: string } | { ok: false; message: string };

const TOO_LONG = `That file is too long. The limit is ${MAX_PAYLOAD} characters.`;
const NOT_TEXT = 'Choose a text file, such as .txt, .md or .csv.';
// UTF-8 takes at most 4 bytes a character, so anything bigger can't fit and isn't worth reading.
const MAX_BYTES = MAX_PAYLOAD * 4;

export async function readTextFile(file: File): Promise<FileResult> {
  if (file.size > MAX_BYTES) return { ok: false, message: TOO_LONG };
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    return { ok: false, message: NOT_TEXT };
  }
  if (text.includes('\0')) return { ok: false, message: NOT_TEXT };
  if (!text.trim()) return { ok: false, message: 'That file is empty.' };
  return text.length > MAX_PAYLOAD ? { ok: false, message: TOO_LONG } : { ok: true, text };
}
