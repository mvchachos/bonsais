import assert from "node:assert/strict";
import test from "node:test";
import { occurrence } from "../src/lib/recurrence.ts";

const date = (value: string) => new Date(`${value}T00:00:00.000Z`);
const iso = (value: Date) => value.toISOString().slice(0, 10);

test("monthly reminders clamp without losing their original day", () => {
  const start = date("2024-01-31");
  assert.equal(iso(occurrence(start, "monthly", 1)), "2024-02-29");
  assert.equal(iso(occurrence(start, "monthly", 2)), "2024-03-31");
  assert.equal(iso(occurrence(start, "monthly", 13)), "2025-02-28");
});

test("yearly reminders restore leap day in a leap year", () => {
  const start = date("2024-02-29");
  assert.equal(iso(occurrence(start, "yearly", 1)), "2025-02-28");
  assert.equal(iso(occurrence(start, "yearly", 4)), "2028-02-29");
});

test("weekly and one-time reminders have explicit boundaries", () => {
  assert.equal(iso(occurrence(date("2024-12-30"), "weekly", 1)), "2025-01-06");
  assert.throws(() => occurrence(date("2024-12-30"), "once", 1));
  assert.throws(() => occurrence(date("2024-12-30"), "daily", -1));
});
