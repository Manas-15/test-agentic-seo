import { getSiteIconPng, isValidSiteHost } from "@/lib/site-icon-source";

// A site's icon, read from the site itself (see lib/site-icon-source). Used by the site list, switcher and onboarding.
export async function GET(req: Request) {
  const host = (new URL(req.url).searchParams.get("host") ?? "").trim().toLowerCase();
  if (!isValidSiteHost(host)) return new Response("Not found", { status: 404 });
  const png = await getSiteIconPng(host);
  if (!png) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(png), {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=3600" },
  });
}
