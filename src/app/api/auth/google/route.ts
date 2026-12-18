import { cookies } from "next/headers";
import { encrypt, randomToken } from "@/lib/crypto";
import { appRedirectUrl } from "@/lib/app-url";
import {
  GOOGLE_STATE_COOKIE,
  googleAuthorizeUrl,
  googleSignInEnabled,
} from "@/lib/google-signin";

/** "Continue with Google": send the person to Google. The state cookie stops a forged return. */
export async function GET(req: Request) {
  if (!googleSignInEnabled())
    return Response.redirect(appRedirectUrl("/login"));
  const state = randomToken();
  // "login" only signs in existing accounts; the callback sends anyone else to the waitlist.
  const mode = new URL(req.url).searchParams.get("mode") === "login" ? "login" : "signup";
  const jar = await cookies();
  jar.set(GOOGLE_STATE_COOKIE, encrypt(JSON.stringify({ state, mode })), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth/google",
    maxAge: 600,
  });
  return Response.redirect(googleAuthorizeUrl(state));
}
