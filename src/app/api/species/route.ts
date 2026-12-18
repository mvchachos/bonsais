import { auth } from "@/auth";

const dataset = "7ddf754f-d193-4cc9-b351-99906754a03b";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) return new Response(null, { status: 401 });

  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (query.length < 2 || query.length > 100) return Response.json([], { status: 400 });

  const url = new URL(`https://api.gbif.org/v2/taxon/suggest/${dataset}`);
  url.search = new URLSearchParams({ q: query, taxonID: "P", limit: "10" }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(5000), cache: "no-store" });
  if (!response.ok) return new Response("Species search unavailable", { status: 502 });

  const result: unknown = await response.json();
  if (!Array.isArray(result)) return new Response("Invalid species response", { status: 502 });
  const suggestions = result.flatMap((item: unknown) => {
    if (typeof item !== "object" || item === null || !("scientificName" in item) || !("taxonID" in item) ||
        typeof item.scientificName !== "string" || typeof item.taxonID !== "string") return [];

    return [{ name: item.scientificName, id: item.taxonID, dataset }];
  });

  return Response.json(suggestions);
}
