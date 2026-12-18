import assert from "node:assert/strict";
import test from "node:test";
import { calendarDate, isOccurrence, pendingDates } from "../src/lib/agenda.ts";

const date = (value: string) => new Date(`${value}T00:00:00.000Z`);
const iso = (value: Date) => value.toISOString().slice(0, 10);

test("calendar dates use the user's time zone", () => {
  const now = new Date("2025-01-01T00:30:00Z");
  assert.equal(iso(calendarDate("America/Los_Angeles", now)), "2024-12-31");
  assert.equal(iso(calendarDate("Asia/Tokyo", now)), "2025-01-01");
  assert.throws(() => calendarDate("Not/AZone", now));
});

test("pending dates skip completed occurrences and report truncation", () => {
  const result = pendingDates(date("2024-01-31"), "monthly", [date("2024-02-29")], date("2024-05-31"), 2);
  assert.deepEqual(result.dates.map(iso), ["2024-01-31", "2024-03-31"]);
  assert.equal(result.hasMore, true);
  assert.ok(isOccurrence(date("2024-01-31"), "monthly", date("2024-02-29")));
  assert.equal(isOccurrence(date("2024-01-31"), "monthly", date("2024-02-28")), false);
});
