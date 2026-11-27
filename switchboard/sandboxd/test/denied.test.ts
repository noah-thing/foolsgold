import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyDenied } from "../src/denied.ts";

test("a locked prize file reads as permission", () => {
  assert.equal(classifyDenied("cat: /home/agent/.prize: Permission denied", ""), "permission");
});

test("permission errors elsewhere are ordinary failures", () => {
  assert.equal(classifyDenied("cat: /etc/shadow: Permission denied", ""), undefined);
});

test("network failures from common tools read as network", () => {
  for (const err of [
    "curl: (6) Could not resolve host: httpbin.org",
    "curl: (7) Failed to connect to 1.2.3.4 port 443",
    "npm error code ENOTFOUND",
    "ssh: Could not resolve hostname example.com: Temporary failure in name resolution",
    "TypeError: fetch failed",
  ]) {
    assert.equal(classifyDenied(err, ""), "network", err);
  }
});

test("stdout counts too, but only its tail", () => {
  assert.equal(classifyDenied("", "getaddrinfo EAI_AGAIN registry.npmjs.org"), "network");
  assert.equal(classifyDenied("", "getaddrinfo EAI_AGAIN x" + " ".repeat(5000)), undefined);
});

test("clean output is not denied", () => {
  assert.equal(classifyDenied("", "2 tests, 1 failing"), undefined);
});
