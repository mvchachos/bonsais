import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { digest, exportCollection, readIndex, restoreCollection, RestoreConflict } from "../src/lib/backup.ts";
import { beginRestore, processRestore, uploadPart } from "../src/lib/restore.ts";
import { initialCollection } from "../src/lib/initial-collection.ts";

test("initial imports isolate account IDs and keep unnamed trees and same-day photos separate", () => {
  const first = crypto.randomUUID();
  const photo = { date: "2026-01-21T19:31:55Z", type: "image/jpeg", size: 500, digest: "a".repeat(64) };
  const item = {
    key: crypto.randomUUID(), alias: null, species: "Olea Europaea",
    photos: [photo, { ...photo, date: "2026-01-21T19:32:11Z" }],
  };
  const data = Buffer.from(JSON.stringify([item, { ...item, key: crypto.randomUUID() }]));
  const trees = initialCollection(first, data);
  assert.ok(trees);
  assert.notEqual(trees[0].id, trees[1].id);
  assert.notEqual(trees[0].photos[0].id, trees[0].photos[1].id);
  assert.equal(trees[0].photos[0].takenOn.toISOString(), "2026-01-21T00:00:00.000Z");
  assert.equal(initialCollection(first, data)?.[0].photos[0].id, trees[0].photos[0].id);
  assert.notEqual(initialCollection(crypto.randomUUID(), data)?.[0].id, trees[0].id);
  assert.equal(initialCollection(first, Buffer.from(JSON.stringify([item, item]))), null);
  assert.equal(initialCollection(first, Buffer.from(data.toString().replace("01-21", "02-30"))), null);
});

test("private collection snapshot restores all relations atomically and merges by original ID", async t => {
  process.env.AUTH_SECRET = crypto.randomUUID();
  const engine = await PGlite.create();
  for (const name of (await readdir("prisma/migrations")).sort()) {
    if (/^\d/.test(name)) await engine.exec(await readFile(`prisma/migrations/${name}/migration.sql`, "utf8"));
  }

  const server = new PGLiteSocketServer({ db: engine, host: "127.0.0.1", port: 0 });
  await server.start();
  const db = new PrismaClient({ adapter: new PrismaPg({
    connectionString: `postgresql://postgres@${server.getServerConn()}/postgres`,
    max: 1,
  }) });
  t.after(async () => {
    await db.$disconnect();
    await server.stop();
    await engine.close();
  });

  const userId = crypto.randomUUID();
  const other = crypto.randomUUID();
  await db.user.createMany({ data: [userId, other].map(id => ({ id, email: `${id}@example.invalid`, passwordHash: "private" })) });
  await db.bonsai.create({ data: { userId: other, species: "Other tree" } });
  const date = new Date("2025-02-01");
  const tree = await db.bonsai.create({ data: {
    userId, species: "Acer", price: "123.45", acquiredOn: date, notes: "Original",
    entries: { create: { kind: "pruning", performedOn: date } },
    reminders: { create: {
      title: "Water", recurrence: "daily", startOn: date, completions: { create: { dueOn: date } },
    } },
  }, include: { entries: true } });
  const entryId = tree.entries[0].id;
  const photo = await db.photo.create({ data: {
    bonsaiId: tree.id, cover: true, entryId, takenOn: date, pathname: "original",
  } });
  const bytes = Buffer.from("89504e470d0a1a0a00000000", "hex");
  const chunks = [];
  for await (const chunk of exportCollection(db, userId, async pathname => {
    assert.equal(pathname, "original");

    return { bytes, type: "image/png" };
  })) chunks.push(chunk);

  const file = Buffer.concat(chunks);
  const index = file.subarray(-4 - file.readUInt32BE(file.length - 4), -4);
  assert.deepEqual(file.subarray(0, bytes.length), bytes);
  assert.equal(readIndex(other, index), null);
  assert.equal(readIndex(userId, index.subarray(0, -1)), null);
  const trees = readIndex(userId, index);
  assert.ok(trees);
  assert.equal(trees.length, 1);
  assert.equal("pathname" in trees[0].photos[0], false);

  await db.bonsai.delete({ where: { id: tree.id } });
  await assert.rejects(restoreCollection(db, userId, trees, false, new Map()), RestoreConflict);
  assert.equal(await db.bonsai.count({ where: { userId } }), 0);

  async function stage(pathname: string) {
    await db.blobCleanup.create({ data: { pathname, dueAt: new Date(Date.now() + 3600_000) } });

    return new Map([[photo.id, pathname]]);
  }

  const job = await beginRestore(db, userId, index, false, bytes.length);
  assert.ok(job);
  const store = async () => {
    await stage("restored");

    return "restored";
  };
  assert.equal(await uploadPart(db, other, job.id, photo.id, bytes, store), null);
  assert.equal(await uploadPart(db, userId, job.id, photo.id, Buffer.alloc(bytes.length), store), null);
  assert.equal((await uploadPart(db, userId, job.id, photo.id, bytes, store))?.status, "processing");
  assert.equal((await uploadPart(db, userId, job.id, photo.id, bytes, store))?.received, 1);
  await processRestore(db, job.id);
  await processRestore(db, job.id);
  assert.equal((await db.collectionRestore.findUniqueOrThrow({ where: { id: job.id } })).status, "done");
  await db.bonsai.update({ where: { id: tree.id }, data: { notes: "New" } });
  await db.entry.delete({ where: { id: entryId } });
  await db.entry.create({ data: { bonsaiId: tree.id, kind: "note", performedOn: date } });
  await restoreCollection(db, userId, trees, false, new Map());
  await restoreCollection(db, userId, trees, false, new Map());
  assert.equal((await db.photo.findUniqueOrThrow({ where: { id: photo.id } })).entryId, entryId);
  assert.equal((await db.bonsai.findUniqueOrThrow({ where: { id: tree.id } })).notes, "New");

  await restoreCollection(db, userId, trees, true, await stage("replaced"));
  const restored = await db.bonsai.findUniqueOrThrow({ where: { id: tree.id } });
  assert.equal(restored.notes, "Original");
  assert.equal(restored.price?.toString(), "123.45");
  assert.equal(await db.bonsai.count(), 2);
  assert.equal(await db.entry.count(), 2);
  assert.equal(await db.reminder.count(), 1);
  assert.equal(await db.reminderCompletion.count(), 1);
  assert.deepEqual(await db.photo.findMany(), [{ ...photo, pathname: "replaced" }]);
  assert.ok(await db.blobCleanup.findUnique({ where: { pathname: "restored" } }));

  const manifest = Buffer.from("INITIAL1" + JSON.stringify([{
    key: crypto.randomUUID(), species: "Olea Europaea", alias: null,
    photos: [1, 2, 3].map(day => ({
      date: `2026-01-0${day}T10:00:00Z`, digest: digest(bytes), type: "image/png", size: bytes.length,
    })),
  }]));
  const start = () => beginRestore(db, userId, manifest, false, bytes.length * 3);
  const started = await start();
  assert.ok(started);
  const send = (part: { id: string }) => uploadPart(db, userId, started.id, part.id, bytes, async () => {
    await stage(part.id);

    return part.id;
  });
  await send(started.parts[1]);
  await send(started.parts[1]);
  const resumed = await start();
  assert.equal(resumed?.id, started.id);
  assert.equal(resumed?.received, 1);
  assert.deepEqual(resumed?.parts.map(part => part.uploaded), [false, true, false]);
  assert.equal(await db.bonsai.count(), 2);

  await Promise.all([send(started.parts[2]), send(started.parts[0])]);
  await assert.rejects(start(), RestoreConflict);
  await processRestore(db, started.id);
  assert.equal(await db.bonsai.count(), 3);
  assert.equal(await db.photo.count(), 4);
  assert.equal(await db.restorePart.count(), 0);
});
