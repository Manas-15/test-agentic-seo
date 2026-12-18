import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { encrypt, randomToken } from "@/lib/crypto";
import { requireSite } from "@/lib/auth";
import { GOOGLE_CONNECT_STATE_COOKIE, googleConnectUrl } from "@/lib/integrations/google-connect";

/** "Connect with Google" for one site: sends the owner to Google. The state cookie stops a forged return. */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const siteId = params.get("siteId") ?? "";
  const back = params.get("back") === "analytics" ? "analytics" : "integrations";
  await requireSite(siteId);
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) redirect(`/sites/${siteId}/settings/${back}?google=unavailable`);
  const state = randomToken();
  const jar = await cookies();
  jar.set(GOOGLE_CONNECT_STATE_COOKIE, encrypt(JSON.stringify({ state, siteId, back })), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/integrations/google",
    maxAge: 600,
  });
  redirect(googleConnectUrl(state));
}
