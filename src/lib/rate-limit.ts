import { createHash } from "node:crypto";
import { getDb } from "@/lib/db";

export async function allowAttempt(scope: string, subject: string, limit: number, minutes: number): Promise<boolean> {
  const key = createHash("sha256").update(`${scope}:${subject}`).digest("hex");
  const expiresAt = new Date(Date.now() + minutes * 60_000);
  const rows = await getDb().$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "expiresAt")
    VALUES (${key}, 1, ${expiresAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."expiresAt" <= NOW() THEN 1 ELSE "RateLimit"."count" + 1 END,
      "expiresAt" = CASE WHEN "RateLimit"."expiresAt" <= NOW() THEN ${expiresAt} ELSE "RateLimit"."expiresAt" END
    RETURNING "count"
  `;

  return rows[0].count <= limit;
}
