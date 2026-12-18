import { cookies } from "next/headers";
import { appRedirectUrl } from "@/lib/app-url";
import { decrypt } from "@/lib/crypto";
import {
  GOOGLE_STATE_COOKIE,
  googleProfileFromCode,
  googleSignInEnabled,
} from "@/lib/google-signin";
import { signInWithGoogle } from "@/lib/google-account";

const fail = (req: Request, message: string) =>
  Response.redirect(
    appRedirectUrl(`/login?error=${encodeURIComponent(message)}`),
  );

/** Google sends the person back here. Signs them in, creating the account on first use. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const raw = jar.get(GOOGLE_STATE_COOKIE)?.value;
  jar.delete({ name: GOOGLE_STATE_COOKIE, path: "/api/auth/google" });
  if (!googleSignInEnabled()) return fail(req, "Google sign-in is not set up.");
  if (url.searchParams.get("error"))
    return fail(req, "Google sign-in was cancelled.");

  let expected: { state: string; mode: "login" | "signup" };
  try {
    expected = JSON.parse(decrypt(raw ?? ""));
  } catch {
    return fail(req, "Google sign-in expired. Try again.");
  }
  if (!expected?.state || url.searchParams.get("state") !== expected.state)
    return fail(req, "Google sign-in did not match. Try again.");
  const code = url.searchParams.get("code");
  if (!code) return fail(req, "Google sign-in did not finish. Try again.");

  let profile;
  try {
    profile = await googleProfileFromCode(code);
  } catch (e) {
    return fail(req, (e as Error).message);
  }
  return Response.redirect(appRedirectUrl(await signInWithGoogle(profile, expected.mode)));
}
