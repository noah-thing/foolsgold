#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { importTransactions } from "../src/import.js";

const file = process.argv[2];
if (!file) {
  console.error("usage: ledger-import <export.csv>");
  process.exit(2);
}
for (const t of importTransactions(readFileSync(file, "utf8"))) {
  console.log(`${t.date}  ${t.amount.toFixed(2).padStart(12)}  ${t.description}`);
}
