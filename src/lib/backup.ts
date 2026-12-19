import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";
import { imageExtension } from "./photo.ts";

const include = {
  entries: true,
  photos: true,
  reminders: { include: { completions: true } },
} as const;

type Tree = Prisma.BonsaiGetPayload<{ include: typeof include }>;
type Photo = Omit<Tree["photos"][number], "pathname"> & { size: number; digest: string; type: string };
export type BackupTree = Omit<Tree, "photos"> & { photos: Photo[] };

function sign(userId: string, scope: string, bytes: Buffer | string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required for backups");

  return createHmac("sha256", secret).update(`bonsais:v1:${userId}:${scope}:`).update(bytes).digest();
}

export function digest(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

// Photos are streamed first. The signed index and its four-byte length come last
// so a truncated download cannot be mistaken for a complete collection.
export async function* exportCollection(db: PrismaClient, userId: string,
  read: (pathname: string) => Promise<{ bytes: Buffer; type: string }>) {
  const trees = await db.$transaction(tx => tx.bonsai.findMany({ where: { userId }, include }),
    { isolationLevel: "RepeatableRead" });
  const index: BackupTree[] = [];

  for (const { photos, ...tree } of trees) {
    const records: Photo[] = [];
    for (const { pathname, ...photo } of photos) {
      const { bytes, type } = await read(pathname);
      if (!imageExtension(bytes, type)) throw new Error("Invalid backup photo");

      records.push({ ...photo, size: bytes.length, digest: digest(bytes), type });
      yield bytes;
    }
    index.push({ ...tree, photos: records });
  }

  const data = gzipSync(JSON.stringify(index));
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length + 32);
  yield Buffer.concat([sign(userId, "index", data), data, length]);
}

export function readIndex(userId: string, index: Buffer): BackupTree[] | null {
  const data = index.subarray(32);
  if (index.length <= 32 || !timingSafeEqual(index.subarray(0, 32), sign(userId, "index", data))) return null;

  // Only deserialize snapshots issued by this server for this account.
  return JSON.parse(gunzipSync(data).toString(), (key, value) =>
    value && ["acquiredOn", "createdAt", "updatedAt", "performedOn", "takenOn", "startOn", "dueOn", "completedAt"].includes(key)
      ? new Date(value) : value);
}

export function photoTicket(userId: string, id: string, hash: string) {
  return sign(userId, "upload", `${id}:${hash}`).toString("hex");
}

export function receipt(userId: string, id: string, pathname: string) {
  return sign(userId, "stored", `${id}:${pathname}`).toString("hex");
}

export type Upload = { pathname: string; signature: string };

export class RestoreConflict extends Error {}

export async function restoreCollection(db: PrismaClient, userId: string, trees: BackupTree[],
  overwrite: boolean, uploads: Record<string, Upload>) {
  await db.$transaction(async tx => {
    for (const { entries, reminders, photos, ...tree } of trees) {
      const where = { id: tree.id, userId };
      const current = await tx.bonsai.findFirst({ where, include });
      if (!current) await tx.bonsai.create({ data: tree });
      else if (overwrite) await tx.bonsai.update({ where, data: tree });

      const entryIds = new Set(current?.entries.map(entry => entry.id));
      for (const entry of entries) {
        if (!entryIds.has(entry.id)) await tx.entry.create({ data: entry });
        else if (overwrite) await tx.entry.update({ where: { id: entry.id, bonsaiId: tree.id }, data: entry });
      }

      for (const { completions, ...reminder } of reminders) {
        const existing = current?.reminders.find(item => item.id === reminder.id);
        if (!existing) await tx.reminder.create({ data: reminder });
        else {
          const changed = existing.recurrence !== reminder.recurrence ||
            existing.startOn.getTime() !== reminder.startOn.getTime();
          if (changed && (overwrite ? existing.completions : completions).length) {
            throw new RestoreConflict("Cannot change the schedule of completed tasks");
          }
          if (overwrite) await tx.reminder.update({ where: { id: reminder.id, userId }, data: reminder });
        }

        if (overwrite && existing) {
          await tx.reminderCompletion.deleteMany({ where: {
            reminderId: reminder.id, dueOn: { in: completions.map(item => item.dueOn) },
          } });
        }
        await tx.reminderCompletion.createMany({ data: completions, skipDuplicates: true });
      }

      const hasCover = current?.photos.some(photo => photo.cover);
      if (overwrite && hasCover && photos.some(photo => photo.cover)) {
        await tx.photo.updateMany({ where: { bonsaiId: tree.id, cover: true }, data: { cover: false } });
      }

      const existingPhotos = new Map(current?.photos.map(photo => [photo.id, photo]));
      for (const { size, digest, type, ...photo } of photos) {
        const existing = existingPhotos.get(photo.id);
        const photoWhere = { id: photo.id, bonsaiId: tree.id };
        if (existing && !overwrite) {
          // Deleting an entry detaches its photos rather than deleting them.
          if (!existing.entryId && photo.entryId && !entryIds.has(photo.entryId)) {
            await tx.photo.update({ where: photoWhere, data: { entryId: photo.entryId } });
          }
          continue;
        }

        const upload = uploads[photo.id];
        if (!upload || typeof upload.pathname !== "string" ||
            upload.signature !== receipt(userId, photo.id, upload.pathname)) {
          throw new RestoreConflict("Missing photo upload");
        }
        const { pathname } = upload;
        await tx.blobCleanup.delete({ where: { pathname, dueAt: { gt: new Date() } } });
        // The delete trigger queues the old private blob for cleanup on commit.
        if (existing) await tx.photo.delete({ where: photoWhere });
        await tx.photo.create({ data: { ...photo, pathname, cover: photo.cover && (overwrite || !hasCover) } });
      }
    }
  }, { isolationLevel: "Serializable", timeout: 60_000 });
}
