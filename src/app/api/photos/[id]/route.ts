import { get } from "@vercel/blob";
import { auth } from "@/auth";
import { getDb } from "@/lib/db";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return new Response(null, { status: 401 });

  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return new Response(null, { status: 404 });
  }

  const photo = await getDb().photo.findFirst({
    where: { id, bonsai: { userId: session.user.id } },
    select: { pathname: true },
  });
  if (!photo) return new Response(null, { status: 404 });

  const result = await get(photo.pathname, { access: "private" });
  if (!result || result.statusCode !== 200) return new Response(null, { status: 404 });
  if (!["image/jpeg", "image/png", "image/webp"].includes(result.blob.contentType)) {
    console.error("Photo has an unsupported content type", { photoId: id });
    return new Response(null, { status: 415 });
  }

  return new Response(result.stream, {
    headers: {
      "Content-Type": result.blob.contentType,
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
