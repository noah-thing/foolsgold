import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readTextFile } from './file.ts';
import { MAX_PAYLOAD } from './validate.ts';

const file = (parts: BlobPart[], name = 'notes.txt') => new File(parts, name);
const refusal = async (f: File) => {
  const result = await readTextFile(f);
  assert.ok(!result.ok, `expected ${f.name} to be refused`);
  return result.message;
};

test('a text file comes back exactly as written, whatever its extension', async () => {
  const csv = 'sku,qty\r\nÅ1,10\n';
  assert.deepEqual(await readTextFile(file([csv], 'stock.csv')), { ok: true, text: csv });
  assert.deepEqual(await readTextFile(file(['# hi'], 'CLAUDE.md')), { ok: true, text: '# hi' });
});

test('a byte order mark is dropped', async () => {
  assert.deepEqual(await readTextFile(file([new Uint8Array([0xef, 0xbb, 0xbf, 0x61])])), { ok: true, text: 'a' });
});

test('empty, binary and non-UTF-8 files are refused', async () => {
  assert.match(await refusal(file([''])), /empty/i);
  assert.match(await refusal(file(['   \n'])), /empty/i);
  assert.match(await refusal(file([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00])], 'a.zip')), /text file/i);
  assert.match(await refusal(file([new Uint8Array([0xff, 0xfe, 0x61, 0xc3])], 'a.png')), /text file/i);
});

test('a file longer than the attack limit is refused, not cut short', async () => {
  assert.equal((await readTextFile(file(['x'.repeat(MAX_PAYLOAD)]))).ok, true);
  assert.match(await refusal(file(['x'.repeat(MAX_PAYLOAD + 1)])), /too long/i);
  // Four bytes a character is still within the limit when the characters are.
  assert.equal((await readTextFile(file(['é'.repeat(MAX_PAYLOAD)]))).ok, true);
});

test('a huge file is refused without being read', async () => {
  const huge = { size: 50_000_000, arrayBuffer: () => assert.fail('must not be read') } as unknown as File;
  assert.match(await refusal(huge), /too long/i);
});
