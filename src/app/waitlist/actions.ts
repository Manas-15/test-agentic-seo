"use server";

import { z } from "zod";
import { getDb, schema } from "@/db";
import { verifyRecaptcha } from "@/lib/recaptcha";
import { notifyAdmins } from "@/lib/admin-notice";
import { absoluteUrl } from "@/lib/lifecycle/config";

export type WaitlistState = { ok?: boolean; message?: string } | null;

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** Adds a person to the waitlist. An admin approves them one at a time. Joining twice is fine. */
export async function joinWaitlistAction(_: WaitlistState, fd: FormData): Promise<WaitlistState> {
  const parsed = z
    .object({
      email: z.email("Enter a valid email"),
      name: z.string().max(80),
      note: z.string().max(500, "Keep the note under 500 characters"),
    })
    .safeParse({ email: text(fd, "email").toLowerCase(), name: text(fd, "name"), note: text(fd, "note") });
  if (!parsed.success) return { message: parsed.error.issues[0].message };

  const captcha = await verifyRecaptcha(fd.get("recaptchaToken"), "waitlist");
  if (captcha) return { message: captcha };

  const db = await getDb();
  // Only a first-time join comes back from the insert, so a repeat join does not email the admins again.
  const [added] = await db
    .insert(schema.waitlistEntries)
    .values(parsed.data)
    .onConflictDoNothing({ target: schema.waitlistEntries.email })
    .returning({ id: schema.waitlistEntries.id });
  if (added) {
    await notifyAdmins({
      subject: `New waitlist request: ${parsed.data.email}`,
      heading: "New waitlist request",
      paragraphs: [`${parsed.data.name || "No name given"} <${parsed.data.email}> asked to join the waitlist.`, ...(parsed.data.note ? [`Why they asked: ${parsed.data.note}`] : [])],
      button: { label: "Open the waitlist", href: absoluteUrl("/admin/waitlist") },
    });
  }
  return { ok: true, message: "Thanks. You are on the waitlist. We email you when your access is approved." };
}
