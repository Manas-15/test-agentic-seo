import { appRedirectUrl } from "@/lib/app-url";
import {
  googleProfileFromIdToken,
  googleSignInEnabled,
} from "@/lib/google-signin";
import { signInWithGoogle } from "@/lib/google-account";

/**
 * Google One Tap: the browser sends the ID token Google gave it. Signs the person in
 * and returns the path to continue to. Only log in uses One Tap; sign-up stays on the waitlist.
 */
export async function POST(req: Request) {
  if (!googleSignInEnabled())
    return Response.json({ error: "Google sign-in is not set up." }, { status: 404 });
  // A cross-site page cannot forge this request: the browser sends the Origin of the page that
  // made it, and it must be this app.
  const origin = req.headers.get("origin");
  if (!origin || origin !== appRedirectUrl("/").origin)
    return Response.json({ error: "Google sign-in did not match. Try again." }, { status: 403 });

  let credential: unknown;
  try {
    ({ credential } = (await req.json()) as { credential?: unknown });
  } catch {
    return Response.json({ error: "Google sign-in did not finish. Try again." }, { status: 400 });
  }
  if (typeof credential !== "string" || !credential)
    return Response.json({ error: "Google sign-in did not finish. Try again." }, { status: 400 });

  try {
    const profile = await googleProfileFromIdToken(credential);
    return Response.json({ path: await signInWithGoogle(profile, "login") });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
