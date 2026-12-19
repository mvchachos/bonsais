import { get } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { getDb } from "@/lib/db";
import { maxPhotoBytes, uuid } from "@/lib/photo";
import { stagePhoto } from "@/lib/store-photo";
import { initialCollection } from "@/lib/initial-collection";
import { allowAttempt } from "@/lib/rate-limit";
import { digest, exportCollection, photoTicket, readIndex, receipt, restoreCollection, RestoreConflict } from "@/lib/backup";

export const maxDuration = 300;

export async function GET() {
  const userId = (await auth())?.user?.id;
  if (!userId) return new Response(null, { status: 401 });

  const chunks = exportCollection(getDb(), userId, async pathname => {
    const result = await get(pathname, { access: "private" });
    if (result?.statusCode !== 200) throw new Error("Missing backup photo");

    return { bytes: Buffer.from(await new Response(result.stream).arrayBuffer()), type: result.blob.contentType };
  });

  return new Response(new ReadableStream({
    async pull(controller) {
      const chunk = await chunks.next();
      if (chunk.done) controller.close();
      else controller.enqueue(chunk.value);
    },
    async cancel() { await chunks.return(); },
  }), { headers: {
    "Cache-Control": "private, no-store",
    "Content-Type": "application/octet-stream",
    "Content-Disposition": "attachment; filename=collection.bonsais",
  } });
}

export async function POST(request: Request) {
  const userId = (await auth())?.user?.id;
  if (!userId) return new Response(null, { status: 401 });
  if (request.headers.get("x-backup") !== "1") return new Response(null, { status: 403 });
  if (Number(request.headers.get("content-length")) > 4_400_000) return new Response(null, { status: 413 });

  const form = await request.formData();
  const file = form.get("photo");
  if (file instanceof File) {
    const id = String(form.get("id"));
    const bonsaiId = String(form.get("bonsaiId"));
    if (!uuid.test(id) || !uuid.test(bonsaiId) || file.size > maxPhotoBytes) return new Response(null, { status: 400 });

    const bytes = Buffer.from(await file.arrayBuffer());
    if (form.get("ticket") !== photoTicket(userId, `${bonsaiId}:${id}`, digest(bytes))) {
      return new Response(null, { status: 400 });
    }
    if (!await allowAttempt("backup-photo", userId, 2000, 15)) return new Response(null, { status: 429 });

    const pathname = await stagePhoto(bonsaiId, bytes, file.type);
    if (!pathname) return new Response(null, { status: 415 });

    return Response.json({ pathname, signature: receipt(userId, id, pathname) });
  }

  const index = form.get("index");
  const mode = form.get("mode");
  if (!(index instanceof File) || (mode !== "keep" && mode !== "overwrite")) return new Response(null, { status: 400 });

  const data = Buffer.from(await index.arrayBuffer());
  const initial = data.subarray(0, 8).toString() === "INITIAL1";
  const trees = initial ? initialCollection(userId, data.subarray(8)) : readIndex(userId, data);
  if (!trees) return new Response(null, { status: 400 });

  const db = getDb();
  const uploads = form.get("uploads");
  if (uploads === null) {
    const existing = new Set(initial || mode === "keep" ? (await db.photo.findMany({
      where: { bonsai: { userId } }, select: { id: true },
    })).map(photo => photo.id) : []);

    return Response.json(trees.flatMap(tree => tree.photos.map(({ id, bonsaiId, digest, size, type }) => ({
      id, bonsaiId, size, type, digest,
      ticket: existing.has(id) ? null : photoTicket(userId, `${bonsaiId}:${id}`, digest),
    }))));
  }

  if (typeof uploads !== "string") return new Response(null, { status: 400 });
  try {
    const records = JSON.parse(uploads);
    if (!records || typeof records !== "object" || Array.isArray(records)) return new Response(null, { status: 400 });
    await restoreCollection(db, userId, trees, !initial && mode === "overwrite", records);
  } catch (error) {
    if (error instanceof SyntaxError) return new Response(null, { status: 400 });
    if (error instanceof RestoreConflict) return new Response(null, { status: 409 });
    throw error;
  }
  revalidatePath("/collection", "layout");
  revalidatePath("/agenda");

  return Response.json({ trees: trees.length });
}
