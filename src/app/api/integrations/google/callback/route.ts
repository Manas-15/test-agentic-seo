import { cookies } from "next/headers";
import { getDb, schema } from "@/db";
import { eq } from "drizzle-orm";
import { requireSite } from "@/lib/auth";
import { decrypt, decryptSecrets, encryptSecrets } from "@/lib/crypto";
import { GOOGLE_CONNECT_STATE_COOKIE, googleConnectFromCode } from "@/lib/integrations/google-connect";
import { appRedirectUrl } from "@/lib/app-url";

/** Google sends the owner back here. Saves the refresh token on the site, then returns to the Search Console settings. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const raw = jar.get(GOOGLE_CONNECT_STATE_COOKIE)?.value;
  jar.delete({ name: GOOGLE_CONNECT_STATE_COOKIE, path: "/api/integrations/google" });

  let expected: { state: string; siteId: string; back?: string };
  try {
    expected = JSON.parse(decrypt(raw ?? ""));
  } catch {
    return Response.redirect(appRedirectUrl("/?google=expired"));
  }
  const page = expected.back === "analytics" ? "analytics" : "integrations";
  const back = (flag: string) => Response.redirect(appRedirectUrl(`/sites/${expected.siteId}/settings/${page}?google=${flag}`));

  if (url.searchParams.get("error")) return back("cancelled");
  if (url.searchParams.get("state") !== expected.state) return back("mismatch");
  const code = url.searchParams.get("code");
  if (!code) return back("failed");

  const { site } = await requireSite(expected.siteId);
  try {
    const { refreshToken, email } = await googleConnectFromCode(code);
    const secrets = decryptSecrets(site.secrets);
    secrets.googleOAuth = { refreshToken, email };
    const db = await getDb();
    await db.update(schema.sites).set({ secrets: encryptSecrets(secrets) }).where(eq(schema.sites.id, site.id));
    return back("connected");
  } catch (e) {
    console.error("[google-connect]", (e as Error).message);
    return back("failed");
  }
}
