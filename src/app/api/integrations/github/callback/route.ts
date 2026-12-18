import { cookies } from "next/headers";
import { getDb, schema } from "@/db";
import { eq } from "drizzle-orm";
import { requireSite } from "@/lib/auth";
import { decrypt, decryptSecrets, encryptSecrets } from "@/lib/crypto";
import { GITHUB_APP_STATE_COOKIE, githubInstallation } from "@/lib/integrations/github-app";
import { appRedirectUrl } from "@/lib/app-url";

/** GitHub sends the owner back here after the install. Saves the installation on the site, then returns to the Integrations settings. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const raw = jar.get(GITHUB_APP_STATE_COOKIE)?.value;
  jar.delete({ name: GITHUB_APP_STATE_COOKIE, path: "/api/integrations/github" });

  let expected: { state: string; siteId: string };
  try {
    expected = JSON.parse(decrypt(raw ?? ""));
  } catch {
    return Response.redirect(appRedirectUrl("/?github=expired"));
  }
  const back = (flag: string) => Response.redirect(appRedirectUrl(`/sites/${expected.siteId}/settings/integrations?github=${flag}`));

  if (url.searchParams.get("state") !== expected.state) return back("mismatch");
  const installationId = url.searchParams.get("installation_id");
  if (!installationId) return back("cancelled");

  const { site } = await requireSite(expected.siteId);
  try {
    const install = await githubInstallation(installationId);
    const secrets = decryptSecrets(site.secrets);
    secrets.githubApp = { installationId: install.id, login: install.login, accountType: install.accountType };
    const db = await getDb();
    await db.update(schema.sites).set({ secrets: encryptSecrets(secrets) }).where(eq(schema.sites.id, site.id));
    return back("connected");
  } catch (e) {
    console.error("[github-app]", (e as Error).message);
    return back("failed");
  }
}
