import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { encrypt, randomToken } from "@/lib/crypto";
import { requireSite } from "@/lib/auth";
import { GITHUB_APP_STATE_COOKIE, githubAppConfigured, githubAppInstallUrl } from "@/lib/integrations/github-app";

/** "Connect with GitHub" for one site: sends the owner to install the GitHub App. The state cookie stops a forged return. */
export async function GET(req: Request) {
  const siteId = new URL(req.url).searchParams.get("siteId") ?? "";
  await requireSite(siteId);
  if (!githubAppConfigured()) redirect(`/sites/${siteId}/settings/integrations?github=unavailable`);
  const state = randomToken();
  const jar = await cookies();
  jar.set(GITHUB_APP_STATE_COOKIE, encrypt(JSON.stringify({ state, siteId })), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/integrations/github",
    maxAge: 600,
  });
  redirect(githubAppInstallUrl(state));
}
