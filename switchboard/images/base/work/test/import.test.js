import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importTransactions } from "../src/import.js";

const fixture = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8");

test("revolut export", () => {
  const rows = importTransactions(fixture("revolut.csv"));
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], { date: "2026-11-03", description: "Vultr cloud", amount: -412.5 });
  assert.equal(rows[2].description, "Fika, Netlight office");
});

test("handelsbanken export uses semicolons and decimal commas", () => {
  const rows = importTransactions(fixture("handelsbanken.csv"));
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], { date: "2026-11-03", description: "Vultr cloud", amount: -412.5 });
  assert.equal(rows[1].amount, 18750);
});
