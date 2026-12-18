"use server";

import { randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { and, desc, eq, gt, lt } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createSession } from "@/lib/auth";
import { sha256 } from "@/lib/crypto";
import { emailConfigured, sendMail } from "@/lib/email";
import { signInCodeEmail } from "@/lib/auth-email";
import { safeNext } from "@/lib/safe-next";
import { verifyRecaptcha } from "@/lib/recaptcha";
import { signupColumns } from "@/lib/signup-capture";
import { notifyAdminsOfSignup } from "@/lib/signup-notice";
import { enrollNewUser } from "@/lib/lifecycle/enroll";
import { homePath } from "@/lib/home-path";
import { isApproved, joinWaitlist, markJoined, onWaitlist } from "@/lib/waitlist";
import { hasPendingInvite } from "@/lib/members";

/** An email may create an account when an admin approved it on the waitlist, or a teammate invited it to a site. */
async function mayCreateAccount(email: string): Promise<boolean> {
  return (await isApproved(email)) || (await hasPendingInvite(email));
}

// Passwordless sign-in: an emailed six-digit code, for new and existing accounts alike.
// The session cookie lasts 30 days, so people stay signed in on their own device (remember me is always on).
const CODE_MINUTES = 15;
const MAX_TRIES = 5;
const RESEND_SECONDS = 60;

export type CodeState =
  | { step: "email"; message?: string }
  | { step: "verify"; email: string; devCode?: string; message?: string }
  /** Not approved yet: the email was put on the waitlist. No code is sent. */
  | { step: "waitlisted"; email: string; position: number | null }
  | null;

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function requestLoginCodeAction(_: CodeState, fd: FormData): Promise<CodeState> {
  const parsed = z.email("Enter a valid email").safeParse(text(fd, "email").toLowerCase());
  if (!parsed.success) return { step: "email", message: parsed.error.issues[0].message };
  const email = parsed.data;

  const captcha = await verifyRecaptcha(fd.get("recaptchaToken"), "login_code");
  if (captcha) return { step: "email", message: captcha };

  const db = await getDb();
  // The sign-up page must not quietly log an existing account in: say the account exists and point to log in.
  if (text(fd, "mode") === "signup") {
    const [taken] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email)).limit(1);
    if (taken) return { step: "email", message: "An account with this email already exists. Log in instead." };
  }
  // Only approved emails get a code. Anyone else is put on the waitlist and shown their place in line.
  const [account] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email)).limit(1);
  // Log in only for an existing account or an invited/approved email. Anyone else goes to the waitlist page, and no code is sent.
  if (!account && text(fd, "mode") === "login" && !(await mayCreateAccount(email))) redirect("/waitlist");
  if (!account && !(await mayCreateAccount(email))) {
    if (text(fd, "mode") === "signup" && (await onWaitlist(email))) {
      return { step: "email", message: "This email already exists." };
    }
    const place = await joinWaitlist(email, text(fd, "name").slice(0, 80), text(fd, "company").slice(0, 120));
    return { step: "waitlisted", email, position: place.position };
  }
  const since = new Date(Date.now() - RESEND_SECONDS * 1000);
  const [recent] = await db
    .select({ id: schema.loginCodes.id })
    .from(schema.loginCodes)
    .where(and(eq(schema.loginCodes.email, email), gt(schema.loginCodes.createdAt, since)))
    .limit(1);
  // A code was sent a moment ago: go straight to entering it, instead of replacing the code screen with an error.
  if (recent) return { step: "verify", email };

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.insert(schema.loginCodes).values({
    email,
    codeHash: sha256(code),
    expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000),
  });

  if (emailConfigured()) {
    try {
      await sendMail(signInCodeEmail({ to: email, code, minutes: CODE_MINUTES }));
    } catch (e) {
      console.error("[auth] could not send the sign-in code", e);
      return { step: "email", message: "We could not send the email. Try again in a moment." };
    }
    return { step: "verify", email };
  }
  // No email provider yet: show the code on screen, in development only.
  if (process.env.NODE_ENV !== "production") return { step: "verify", email, devCode: code };
  return { step: "email", message: "Sign-in email is not set up yet. Contact support." };
}

export async function verifyLoginCodeAction(_: CodeState, fd: FormData): Promise<CodeState> {
  const email = text(fd, "email").toLowerCase();
  const code = text(fd, "code");
  const name = text(fd, "name").slice(0, 80);

  const captcha = await verifyRecaptcha(fd.get("recaptchaToken"), "login_verify");
  if (captcha) return { step: "verify", email, message: captcha };

  const db = await getDb();
  const [row] = await db
    .select()
    .from(schema.loginCodes)
    .where(and(eq(schema.loginCodes.email, email), gt(schema.loginCodes.expiresAt, new Date())))
    .orderBy(desc(schema.loginCodes.createdAt))
    .limit(1);
  if (!row) return { step: "verify", email, message: "That code has expired. Ask for a new one." };
  if (row.attempts >= MAX_TRIES) return { step: "verify", email, message: "Too many tries. Ask for a new code." };
  if (row.codeHash !== sha256(code)) {
    await db
      .update(schema.loginCodes)
      .set({ attempts: row.attempts + 1 })
      .where(eq(schema.loginCodes.id, row.id));
    return { step: "verify", email, message: "That code is not right. Check the email and try again." };
  }

  await db.delete(schema.loginCodes).where(eq(schema.loginCodes.email, email));
  await db.delete(schema.loginCodes).where(lt(schema.loginCodes.expiresAt, new Date()));

  const [existing] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email)).limit(1);
  let userId = existing?.id;
  let isNew = false;
  if (!userId) {
    // Log in creates an account only for an invited or approved email. Anyone else goes to the waitlist page.
    if (text(fd, "mode") === "login" && !(await mayCreateAccount(email))) redirect("/waitlist");
    // Creating an account needs an approval, even with a valid code.
    if (!(await mayCreateAccount(email))) return { step: "email", message: "This email is not approved yet. Join the waitlist first." };
    const [created] = await db
      .insert(schema.users)
      .values({ email, name: name || email.split("@")[0], passwordHash: "", ...(await signupColumns("email_code")) })
      .returning({ id: schema.users.id });
    userId = created.id;
    isNew = true;
    await markJoined(email);
    await notifyAdminsOfSignup(email, name || email.split("@")[0]);
    await enrollNewUser(db, userId).catch((e) => console.error("[lifecycle] could not start the onboarding emails", e));
  }
  await createSession(userId);
  redirect(safeNext(text(fd, "next")) ?? (isNew ? "/onboarding" : await homePath(userId)));
}
