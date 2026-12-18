import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

test("production build succeeds without DATABASE_URL", () => {
  const result = spawnSync("npm", ["run", "build"], {
    env: { ...process.env, DATABASE_URL: "" },
    encoding: "utf8",
  });

  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});
