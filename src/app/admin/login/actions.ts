"use server";

import { redirect } from "next/navigation";
import { adminPasswordConfigured, checkAdminCredentials, createAdminSession, destroyAdminSession } from "@/lib/auth";
import { verifyRecaptcha } from "@/lib/recaptcha";
import type { FormState } from "@/app/actions";

// Light brake on guessing: 5 wrong tries per email in 15 minutes (per server process), on top of reCAPTCHA.
const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60_000;
const fails = new Map<string, { n: number; since: number }>();

export async function adminLoginAction(_: FormState, fd: FormData): Promise<FormState> {
  const captcha = await verifyRecaptcha(fd.get("recaptchaToken"), "admin_login");
  if (captcha) return { message: captcha };
  if (!adminPasswordConfigured()) return { message: "Admin sign-in is not set up. Set ADMIN_EMAILS and ADMIN_PASSWORD." };

  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const now = Date.now();
  const rec = fails.get(email);
  if (rec && now - rec.since < WINDOW_MS && rec.n >= MAX_FAILS) return { message: "Too many tries. Wait 15 minutes and try again." };

  if (!checkAdminCredentials(email, password)) {
    const fresh = rec && now - rec.since < WINDOW_MS ? rec : { n: 0, since: now };
    fails.set(email, { n: fresh.n + 1, since: fresh.since });
    await new Promise((r) => setTimeout(r, 600));
    return { message: "Email or password is not correct." };
  }
  fails.delete(email);
  await createAdminSession(email);
  redirect("/admin");
}

export async function adminLogoutAction() {
  await destroyAdminSession();
  redirect("/admin/login");
}
