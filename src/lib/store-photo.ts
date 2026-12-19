import { put } from "@vercel/blob";
import { getDb } from "@/lib/db";
import { imageExtension } from "@/lib/photo";

export async function stagePhoto(bonsaiId: string, bytes: Buffer, type: string, dueAt = new Date(Date.now() + 3600_000)) {
  const extension = imageExtension(bytes, type);
  if (!extension) return null;

  const pathname = `photos/${bonsaiId}/${crypto.randomUUID()}.${extension}`;
  // Reserve cleanup before writing so even a terminated upload can be reconciled.
  await getDb().blobCleanup.create({ data: { pathname, dueAt } });
  await put(pathname, bytes, { access: "private", contentType: type, addRandomSuffix: false });

  return pathname;
}
