import { createHash } from "node:crypto";
import type { BackupTree } from "./backup.ts";
import { dateOnly } from "./form-data.ts";
import { maxPhotoBytes, photoTypes, uuid } from "./photo.ts";

// Portable imports never supply database IDs, owner IDs or storage paths.
function localId(userId: string, key: string) {
  const bytes = createHash("sha256").update(`initial:${userId}:${key}`).digest();
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = bytes.toString("hex", 0, 16);

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function initialCollection(userId: string, data: Buffer): BackupTree[] | null {
  let items: unknown;
  try {
    items = JSON.parse(data.toString());
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
  if (!Array.isArray(items) || !items.length) return null;

  const trees: BackupTree[] = [];
  const seen = new Set<string>();
  const now = new Date();
  for (const item of items) {
    if (!item || typeof item.key !== "string" || !uuid.test(item.key) ||
        typeof item.species !== "string" || !item.species.trim() || item.species.length > 200 ||
        (item.alias !== null && (typeof item.alias !== "string" || item.alias.length > 200)) ||
        !Array.isArray(item.photos)) return null;

    const id = localId(userId, item.key);
    if (seen.has(id)) return null;
    seen.add(id);

    const photos: BackupTree["photos"] = [];
    for (const photo of item.photos) {
      if (!photo || typeof photo.date !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(photo.date) ||
          !Number.isInteger(photo.size) || photo.size < 12 || photo.size > maxPhotoBytes ||
          typeof photo.digest !== "string" || !/^[a-f0-9]{64}$/.test(photo.digest) ||
          !photoTypes.includes(photo.type)) return null;

      const takenOn = dateOnly(photo.date.slice(0, 10));
      const createdAt = new Date(photo.date);
      if (!takenOn || !Number.isFinite(createdAt.getTime()) || createdAt.toISOString().slice(0, 10) !== photo.date.slice(0, 10)) return null;

      const photoId = localId(userId, `${id}:${photo.date}:${photo.digest}`);
      if (seen.has(photoId)) return null;
      seen.add(photoId);
      photos.push({
        id: photoId, bonsaiId: id, entryId: null, cover: false, takenOn, createdAt,
        digest: photo.digest, size: photo.size, type: photo.type,
      });
    }

    trees.push({
      id, userId, species: item.species, alias: item.alias, photos, entries: [], reminders: [],
      speciesKey: null, speciesDataset: null, acquiredOn: null, notes: null, origin: null,
      price: null, createdAt: now, updatedAt: now,
    });
  }

  return trees;
}
