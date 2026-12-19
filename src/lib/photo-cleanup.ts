import { del } from "@vercel/blob";
import { getDb } from "@/lib/db";

export async function cleanupPhotos(bonsaiId?: string) {
  const db = getDb();
  const batchSize = 500;
  const dueAt = { lte: new Date() };

  do {
    const expired = await db.blobCleanup.findMany({
      where: {
        dueAt,
        ...(bonsaiId && { pathname: { startsWith: `photos/${bonsaiId}/`, mode: "insensitive" } }),
      },
      orderBy: { dueAt: "asc" },
      take: batchSize,
    });
    if (!expired.length) return;

    const paths = expired.map(row => row.pathname);
    await del(paths);
    await db.blobCleanup.deleteMany({ where: { pathname: { in: paths } } });
    if (expired.length < batchSize) return;
  } while (bonsaiId);
}
