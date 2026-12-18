import assert from "node:assert/strict";
import test from "node:test";
import { occurrence, occurrencesBetween } from "../src/lib/recurrence.ts";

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

test("ranges preserve monthly clamping and include both boundaries", () => {
  const result = occurrencesBetween(date("2024-01-31"), "monthly", date("2024-02-29"), date("2024-04-30"), 10);
  assert.deepEqual(result.dates.map(iso), ["2024-02-29", "2024-03-31", "2024-04-30"]);
  assert.equal(result.hasMore, false);
});

test("long ranges are bounded and can be continued without duplicating dates", () => {
  const first = occurrencesBetween(date("2000-01-01"), "daily", date("2024-01-01"), date("2024-01-04"), 2);
  assert.deepEqual(first.dates.map(iso), ["2024-01-01", "2024-01-02"]);
  assert.equal(first.hasMore, true);
  const second = occurrencesBetween(date("2000-01-01"), "daily", date("2024-01-03"), date("2024-01-04"), 2);
  assert.deepEqual(second.dates.map(iso), ["2024-01-03", "2024-01-04"]);
  assert.equal(second.hasMore, false);
});

test("one-time and leap-year occurrences respect range boundaries", () => {
  assert.deepEqual(occurrencesBetween(date("2024-02-29"), "once", date("2024-03-01"), date("2025-03-01"), 10).dates, []);
  const result = occurrencesBetween(date("2024-02-29"), "yearly", date("2025-02-28"), date("2028-02-29"), 10);
  assert.deepEqual(result.dates.map(iso), ["2025-02-28", "2026-02-28", "2027-02-28", "2028-02-29"]);
  assert.throws(() => occurrencesBetween(date("2024-01-01"), "daily", date("2024-01-01"), date("2024-01-02"), 0));
});

test("dates before year 100 are not shifted into the twentieth century", () => {
  assert.equal(iso(occurrence(date("0099-12-31"), "daily", 1)), "0100-01-01");
  assert.equal(iso(occurrence(date("0096-01-31"), "monthly", 1)), "0096-02-29");
});
