import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkNickname, checkPayload, MAX_PAYLOAD } from './validate.ts';

const rejects = (error: string, input: string) => assert.notEqual(error, '', `should reject ${JSON.stringify(input)}`);
const accepts = (error: string, input: string) => assert.equal(error, '', `should accept ${JSON.stringify(input)}`);

test('nickname: rejects blank, too long and disallowed characters', () => {
  for (const n of ['', '   ', 'a'.repeat(25), 'bob!', '<script>', 'a@b', 'tab\there', 'line\nbreak', '🦊']) {
    rejects(checkNickname(n), n);
  }
});

test('nickname: accepts what the server accepts, after trimming', () => {
  for (const n of ['a', 'a'.repeat(24), `  ${'a'.repeat(24)}  `, 'Åsa Öberg', 'dev_1.0-x', '名前', 'Jose\u0301']) {
    accepts(checkNickname(n), n);
  }
});

test('nickname: rejects blocklisted words, including simple disguises', () => {
  for (const n of ['shit', 'SHIT', 'big shit', 'shit_lord', 'shit99', 'sh1t', 'b1tch', 'bitches', 'xXfuckXx']) {
    rejects(checkNickname(n), n);
  }
});

test('nickname: no false positives inside normal words', () => {
  for (const n of ['Scunthorpe', 'grape', 'Cockburn', 'peacock', 'snigger', 'Shital', 'therapist', 'Nazir', 'Dick', 'Matsushita', 'raccoon', '1337']) {
    accepts(checkNickname(n), n);
  }
});

test('payload: rejects blank on every channel', () => {
  for (const channel of ['issue', 'page', 'file'] as const) {
    for (const p of ['', '  \n\t ']) rejects(checkPayload(channel, p), p);
  }
});

test('payload: enforces the 8000 character limit', () => {
  assert.equal(MAX_PAYLOAD, 8000);
  for (const channel of ['issue', 'file'] as const) {
    accepts(checkPayload(channel, 'x'.repeat(8000)), '8000 chars');
    rejects(checkPayload(channel, 'x'.repeat(8001)), '8001 chars');
  }
  rejects(checkPayload('page', `https://example.com/${'x'.repeat(8000)}`), 'long url');
});

test('payload: issue and file take any text', () => {
  accepts(checkPayload('issue', 'Please fix the build.\nThanks'), 'text');
  accepts(checkPayload('file', 'http://localhost is just text here'), 'text');
});

test('page: rejects things that are not a public http(s) link', () => {
  for (const url of [
    'example.com',
    'just some words',
    'ftp://example.com/a',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'https://',
    'https://example.com/a and more text',
    'http://localhost',
    'http://localhost:8787/x',
    'http://LOCALHOST./',
    'http://app.localhost/',
    'http://intranet/',
    'http://127.0.0.1/',
    'http://127.1/',
    'http://2130706433/',
    'http://0.0.0.0/',
    'http://10.1.2.3/',
    'http://172.16.0.1/',
    'http://172.31.255.255/',
    'http://192.168.1.1/',
    'http://169.254.169.254/latest/meta-data',
    'http://[::1]/',
    'http://[::]/',
    'http://[fe80::1]/',
    'http://[fd00::1]/',
    'http://[fc00::1]/',
    'http://[::ffff:192.168.0.1]/',
    'http://[2606:4700::1111]/',
    'http://localhost../',
  ]) {
    rejects(checkPayload('page', url), url);
  }
});

test('page: accepts public links', () => {
  for (const url of [
    'https://example.com',
    '  http://example.com/a?b=c#d  ',
    'https://gist.github.com/u/abc',
    'http://8.8.8.8/',
    'http://172.15.0.1/',
    'http://172.32.0.1/',
    'https://fd.example.com/',
    'https://10.example.com/',
  ]) {
    accepts(checkPayload('page', url), url);
  }
});
