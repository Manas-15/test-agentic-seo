"use server";

import { randomBytes } from "node:crypto";
import { getDb, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { emailConfigured, sendMail } from "@/lib/email";
import { brandedEmail } from "@/lib/branded-email";
import { notifyAdmins } from "@/lib/admin-notice";
import { absoluteUrl } from "@/lib/lifecycle/config";
import { verifyRecaptcha } from "@/lib/recaptcha";
import { SUPPORT_KINDS, type SupportKind } from "@/db/schema";
import { z } from "zod";

export type SupportState = { ok?: boolean; message?: string } | null;

const REF_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/** A short reference the customer can quote, for example S7KQ2M. */
function newRef() {
  return "S" + Array.from(randomBytes(6), (b) => REF_CHARS[b % REF_CHARS.length]).join("");
}

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function submitSupportAction(_: SupportState, fd: FormData): Promise<SupportState> {
  const parsed = z
    .object({
      name: z.string().min(1, "Enter your name").max(80),
      email: z.email("Enter a valid email"),
      subject: z.string().min(3, "Add a short subject").max(160),
      message: z.string().min(10, "Describe the problem in a few sentences").max(5000, "Keep the message under 5,000 characters"),
    })
    .safeParse({ name: text(fd, "name"), email: text(fd, "email").toLowerCase(), subject: text(fd, "subject"), message: text(fd, "message") });
  if (!parsed.success) return { message: parsed.error.issues[0].message };

  const captcha = await verifyRecaptcha(fd.get("recaptchaToken"), "support");
  if (captcha) return { message: captcha };

  const kindInput = text(fd, "kind");
  const kind: SupportKind = (SUPPORT_KINDS as readonly string[]).includes(kindInput) ? (kindInput as SupportKind) : "support";
  const user = await getCurrentUser();
  const db = await getDb();
  const ref = newRef();
  const [ticket] = await db
    .insert(schema.supportTickets)
    .values({ ref, ...parsed.data, kind, userId: user?.id ?? null })
    .returning({ id: schema.supportTickets.id });
  await db.insert(schema.supportMessages).values({ ticketId: ticket.id, author: "customer", body: parsed.data.message });
  await notifyAdmins({
    subject: `New support ticket ${ref}: ${parsed.data.subject}`,
    heading: "New support ticket",
    paragraphs: [`${parsed.data.name} <${parsed.data.email}> wrote in (${kind}), reference ${ref}.`, `Subject: ${parsed.data.subject}`, parsed.data.message],
    button: { label: "Open support", href: absoluteUrl("/admin/support") },
  });

  if (emailConfigured()) {
    try {
      await sendMail(
        brandedEmail({
          to: parsed.data.email,
          subject: `We received your message (${ref})`,
          heading: "We received your message",
          paragraphs: [`Thanks for writing to AgenticSEO support. Your reference is ${ref}.`, "We reply to this email address."],
          footer: [`Reference ${ref}.`],
        }),
      );
    } catch (e) {
      console.error("[support] confirmation email failed", e);
    }
  }
  return { ok: true, message: `Thanks. Your reference is ${ref}. We reply by email, usually within two working days.` };
}
