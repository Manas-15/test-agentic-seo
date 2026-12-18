import { listActiveBadges } from "@/lib/featured/store";

// Public GET endpoint: the active "Featured on" badges in display order. The marketing site strip reads the same list.
export async function GET() {
  const badges = await listActiveBadges();
  return Response.json(
    { badges },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } },
  );
}
