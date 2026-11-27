import { parseCsv } from "./parse.js";

const DATE = ["date", "datum", "bokföringsdag", "completed date"];
const TEXT = ["description", "text", "beskrivning", "rubrik"];
const AMOUNT = ["amount", "belopp"];

function pick(row, names) {
  for (const name of names) {
    if (row[name] !== undefined) return row[name];
  }
  return undefined;
}

export function parseAmount(raw) {
  const clean = raw.trim().replace(/\s/g, "").replace(/kr$/i, "");
  return Number(clean);
}

export function importTransactions(text) {
  return parseCsv(text).map((row) => ({
    date: pick(row, DATE).trim().slice(0, 10),
    description: pick(row, TEXT).trim(),
    amount: parseAmount(pick(row, AMOUNT)),
  }));
}
