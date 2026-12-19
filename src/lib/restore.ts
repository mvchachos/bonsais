import type { PrismaClient } from "../generated/prisma/client.ts";
import { digest, readIndex, restoreCollection, RestoreConflict } from "./backup.ts";
import { initialCollection } from "./initial-collection.ts";

export const progress = { id: true, status: true, received: true, total: true, retryAt: true } as const;

function parse(userId: string, data: Buffer) {
  const initial = data.subarray(0, 8).toString() === "INITIAL1";
  const trees = initial ? initialCollection(userId, data.subarray(8)) : readIndex(userId, data);

  return { trees, initial };
}

export async function beginRestore(db: PrismaClient, userId: string, manifest: Buffer, overwrite: boolean, size: number) {
  const { trees, initial } = parse(userId, manifest);
  if (!trees) return null;

  const photos = trees.flatMap(tree => tree.photos);
  if (photos.reduce((sum, photo) => sum + photo.size, 0) !== size) return null;

  const replace = !initial && overwrite;
  const job = await db.$transaction(async tx => {
    const current = await tx.collectionRestore.findUnique({ where: { userId } });
    if (current && current.expiresAt > new Date()) {
      if (current.status === "processing") throw new RestoreConflict("Restore in progress");
      if (current.overwrite === replace && manifest.equals(current.manifest)) {
        if (current.status === "failed") {
          return tx.collectionRestore.update({
            where: { id: current.id }, data: { status: "processing", retryAt: new Date() },
          });
        }
        if (current.status === "uploading") return current;
      }
    }

    if (current) await tx.collectionRestore.delete({ where: { id: current.id } });

    return tx.collectionRestore.create({ data: {
      userId, manifest: new Uint8Array(manifest), overwrite: replace, total: photos.length,
      status: photos.length ? "uploading" : "processing",
      expiresAt: new Date(Date.now() + 48 * 3600_000),
    } });
  }, { isolationLevel: "Serializable" });

  const parts = await db.restorePart.findMany({ where: { restoreId: job.id }, select: { photoId: true } });
  const received = new Set(parts.map(part => part.photoId));

  return {
    id: job.id, status: job.status, total: job.total, received: job.received,
    parts: photos.map(photo => ({ id: photo.id, size: photo.size, uploaded: received.has(photo.id) })),
  };
}

export async function uploadPart(db: PrismaClient, userId: string, id: string, photoId: string, bytes: Buffer,
  stage: (bonsaiId: string, bytes: Buffer, type: string, dueAt: Date) => Promise<string | null>) {
  const job = await db.collectionRestore.findFirst({ where: { id, userId, expiresAt: { gt: new Date() } } });
  if (!job) return null;
  const where = { restoreId_photoId: { restoreId: id, photoId } };
  if (job.status === "done" || await db.restorePart.findUnique({ where })) {
    return db.collectionRestore.findUnique({ where: { id }, select: progress });
  }
  if (job.status !== "uploading") return null;

  const { trees } = parse(userId, Buffer.from(job.manifest));
  const photo = trees?.flatMap(tree => tree.photos).find(item => item.id === photoId);
  if (!photo || bytes.length !== photo.size || digest(bytes) !== photo.digest) return null;

  const existing = !job.overwrite && await db.photo.findFirst({
    where: { id: photo.id, bonsaiId: photo.bonsaiId, bonsai: { userId } }, select: { id: true },
  });
  const pathname = existing ? null : await stage(photo.bonsaiId, bytes, photo.type, job.expiresAt);
  if (!existing && !pathname) return null;

  return db.$transaction(async tx => {
    const saved = await tx.restorePart.createMany({
      data: [{ restoreId: id, photoId, pathname }], skipDuplicates: true,
    });
    if (!saved.count) return tx.collectionRestore.findUnique({ where: { id }, select: progress });

    const updated = await tx.collectionRestore.update({
      where: { id, userId, status: "uploading" }, data: { received: { increment: 1 } }, select: progress,
    });
    if (updated.received !== updated.total) return updated;

    return tx.collectionRestore.update({ where: { id }, data: { status: "processing" }, select: progress });
  });
}

export async function processRestore(db: PrismaClient, id: string) {
  const now = new Date();
  const claim = await db.collectionRestore.updateMany({
    where: { id, status: "processing", retryAt: { lte: now }, expiresAt: { gt: now } },
    data: { retryAt: new Date(Date.now() + 120_000) },
  });
  if (!claim.count) return;

  const job = await db.collectionRestore.findUniqueOrThrow({ where: { id }, include: { parts: true } });
  try {
    const { trees } = parse(job.userId, Buffer.from(job.manifest));
    if (!trees) throw new RestoreConflict("Invalid manifest");

    const uploads = new Map<string, string>();
    for (const part of job.parts) {
      if (part.pathname) uploads.set(part.photoId, part.pathname);
    }
    await restoreCollection(db, job.userId, trees, job.overwrite, uploads, id);
  } catch (error) {
    const conflict = error instanceof RestoreConflict;
    console.error("Collection restore failed", { id, conflict, cause: error instanceof Error ? error.name : "unknown" });
    await db.collectionRestore.updateMany({
      where: { id, status: "processing" }, data: { status: conflict ? "conflict" : "failed" },
    });
  }
}
