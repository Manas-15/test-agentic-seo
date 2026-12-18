import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createSession } from "@/lib/auth";
import { homePath } from "@/lib/home-path";
import { enrollNewUser } from "@/lib/lifecycle/enroll";
import { signupColumns } from "@/lib/signup-capture";
import { notifyAdminsOfSignup } from "@/lib/signup-notice";
import { isApproved, joinWaitlist, markJoined } from "@/lib/waitlist";
import { hasPendingInvite } from "@/lib/members";
import type { GoogleProfile } from "@/lib/google-signin";

/**
 * Signs in a Google-verified person (redirect flow or One Tap), creating the account on first use.
 * Returns the app path to send them to. Errors come back as /login?error=... so callers only redirect.
 */
export async function signInWithGoogle(
  profile: GoogleProfile,
  mode: "login" | "signup",
): Promise<string> {
  const db = await getDb();
  const [existing] = await db
    .select({ id: schema.users.id, disabled: schema.users.disabled })
    .from(schema.users)
    .where(eq(schema.users.email, profile.email))
    .limit(1);
  if (existing?.disabled)
    return loginError("This account is disabled. Contact support.");

  let userId = existing?.id;
  let isNew = false;
  if (!userId) {
    // An invited or approved email may create its account. Log in never creates one for anyone else.
    const allowed = (await isApproved(profile.email)) || (await hasPendingInvite(profile.email));
    if (mode === "login" && !allowed) return "/waitlist";
    const name = profile.name || profile.email.split("@")[0];
    // New accounts need an approval or an invite. Anyone else is put on the waitlist.
    if (!allowed) {
      const place = await joinWaitlist(profile.email, name);
      const message = place.position
        ? `You are number ${place.position} on the waitlist. We email you a link when your spot comes up.`
        : "You are on the waitlist. We email you a link when your spot comes up.";
      return `/waitlist?error=${encodeURIComponent(message)}`;
    }
    const [created] = await db
      .insert(schema.users)
      .values({ email: profile.email, name, passwordHash: "", ...(await signupColumns("google")) })
      .returning({ id: schema.users.id });
    userId = created.id;
    isNew = true;
    await markJoined(profile.email);
    await notifyAdminsOfSignup(profile.email, name);
    await enrollNewUser(db, userId).catch((e) =>
      console.error("[lifecycle] could not start the onboarding emails", e),
    );
  }

  await createSession(userId);
  return isNew ? "/onboarding" : await homePath(userId);
}

function loginError(message: string) {
  return `/login?error=${encodeURIComponent(message)}`;
}
