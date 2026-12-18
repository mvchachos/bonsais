import assert from "node:assert/strict";
import test from "node:test";
import { dateOnly } from "../src/lib/form-data.ts";

test("date-only validation rejects invalid and normalized dates", () => {
  assert.equal(dateOnly("2024-02-29")?.toISOString(), "2024-02-29T00:00:00.000Z");
  assert.equal(dateOnly("2025-02-29"), null);
  assert.equal(dateOnly("0000-01-01"), null);
  assert.equal(dateOnly("2025-1-01"), null);
});
