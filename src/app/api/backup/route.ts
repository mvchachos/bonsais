import { get } from "@vercel/blob";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { getDb } from "@/lib/db";
import { maxPhotoBytes, uuid } from "@/lib/photo";
import { stagePhoto } from "@/lib/store-photo";
import { allowAttempt } from "@/lib/rate-limit";
import { exportCollection, RestoreConflict } from "@/lib/backup";
import { beginRestore, processRestore, progress, uploadPart } from "@/lib/restore";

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
  const db = getDb();
  function schedule(id: string) {
    after(async () => {
      await processRestore(db, id);
      revalidatePath("/collection", "layout");
      revalidatePath("/agenda");
    });
  }

  if (form.has("status")) {
    const job = await db.collectionRestore.findFirst({
      where: { userId, expiresAt: { gt: new Date() } }, select: progress,
    });
    if (job?.status === "processing" && job.retryAt <= new Date()) schedule(job.id);

    return Response.json(job);
  }

  const file = form.get("part");
  if (file instanceof File) {
    const id = String(form.get("id"));
    const photoId = String(form.get("photoId"));
    if (!uuid.test(id) || !uuid.test(photoId) || file.size > maxPhotoBytes) return new Response(null, { status: 400 });
    if (!await allowAttempt("backup-photo", userId, 2000, 15)) return new Response(null, { status: 429 });

    const job = await uploadPart(db, userId, id, photoId, Buffer.from(await file.arrayBuffer()), stagePhoto);
    if (!job) return new Response(null, { status: 400 });
    if (job.status === "processing") schedule(job.id);

    return Response.json(job);
  }

  const index = form.get("index");
  const mode = form.get("mode");
  if (!(index instanceof File) || index.size > 4_000_000 || (mode !== "keep" && mode !== "overwrite")) {
    return new Response(null, { status: 400 });
  }
  if (!await allowAttempt("backup-start", userId, 30, 15)) return new Response(null, { status: 429 });

  try {
    const job = await beginRestore(db, userId, Buffer.from(await index.arrayBuffer()), mode === "overwrite", Number(form.get("size")));
    if (!job) return new Response(null, { status: 400 });
    if (job.status === "processing") schedule(job.id);

    return Response.json(job);
  } catch (error) {
    if (error instanceof RestoreConflict) return new Response(null, { status: 409 });
    throw error;
  }
}
