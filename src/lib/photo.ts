export const maxPhotoBytes = 4_000_000;
export const photoTypes = ["image/jpeg", "image/png", "image/webp"];
export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function imageExtension(bytes: Uint8Array, type: string) {
  if (bytes.length < 12 || bytes.length > maxPhotoBytes) return null;
  const header = String.fromCharCode(...bytes.subarray(0, 12));
  if (type === "image/jpeg" && header.startsWith("\xff\xd8\xff")) return "jpg";
  if (type === "image/png" && header.startsWith("\x89PNG\r\n\x1a\n")) return "png";
  if (type === "image/webp" && header.startsWith("RIFF") && header.endsWith("WEBP")) return "webp";

  return null;
}
