import { put } from "@vercel/blob";
import { auth } from "@/auth";
import { getDb } from "@/lib/db";
import { dateOnly, journalData } from "@/lib/form-data";
import { imageExtension, maxPhotoBytes, uuid } from "@/lib/photo";
import { allowAttempt } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const userId = (await auth())?.user?.id;
  if (!userId) return new Response(null, { status: 401 });
  if (request.headers.get("x-photo-upload") !== "1") return new Response(null, { status: 403 });
  if (Number(request.headers.get("content-length")) > maxPhotoBytes + 16_384) {
    return new Response(null, { status: 413 });
  }
  if (!await allowAttempt("photos", userId, 60, 15)) return new Response(null, { status: 429 });

  const form = await request.formData();
  const bonsaiId = String(form.get("bonsaiId"));
  const entryId = String(form.get("entryId") || "") || null;
  const entry = form.has("kind") ? journalData(form) : null;
  if (form.has("kind") && (!entry || entryId)) return new Response(null, { status: 400 });
  const takenOn = entry?.performedOn ?? dateOnly(String(form.get("takenOn")));
  const file = form.get("photo");
  if (!uuid.test(bonsaiId) || (entryId && !uuid.test(entryId)) || !takenOn ||
      !(file instanceof File) || file.size > maxPhotoBytes || form.getAll("photo").length !== 1) {
    return new Response(null, { status: 400 });
  }

  const db = getDb();
  const tree = await db.bonsai.findFirst({
    where: { id: bonsaiId, userId, ...(entryId && { entries: { some: { id: entryId } } }) },
    select: { id: true },
  });
  if (!tree) return new Response(null, { status: 404 });

  const bytes = Buffer.from(await file.arrayBuffer());
  const extension = imageExtension(bytes, file.type);
  if (!extension) return new Response(null, { status: 415 });

  const pathname = `photos/${bonsaiId}/${crypto.randomUUID()}.${extension}`;
  // Reserve cleanup before writing so even a terminated upload can be reconciled.
  await db.blobCleanup.create({ data: { pathname, dueAt: new Date(Date.now() + 3600_000) } });
  await put(pathname, bytes, { access: "private", contentType: file.type, addRandomSuffix: false });
  const newEntry = entry && { ...entry, bonsaiId, id: crypto.randomUUID() };
  const linkedId = newEntry?.id ?? entryId;
  await db.$transaction([
    db.blobCleanup.delete({ where: { pathname, dueAt: { gt: new Date() } } }),
    ...(newEntry ? [db.entry.create({ data: newEntry })] : []),
    db.photo.create({ data: { pathname, takenOn, bonsaiId, entryId: linkedId } }),
  ]);

  return Response.json({ entryId: linkedId }, { status: 201 });
}
