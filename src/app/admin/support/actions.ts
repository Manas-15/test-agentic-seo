"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { emailConfigured, sendMail } from "@/lib/email";
import { brandedEmail } from "@/lib/branded-email";
import { SUPPORT_STATUSES } from "@/db/schema";

export type ReplyState = { ok?: boolean; message?: string } | null;

/** Saves a staff reply on a ticket and emails it to the customer when email is set up. Admins only. */
export async function replySupportAction(ticketId: string, _: ReplyState, fd: FormData): Promise<ReplyState> {
  await requireAdmin();
  const body = String(fd.get("body") ?? "").trim();
  if (body.length < 2) return { message: "Write a reply first." };
  if (body.length > 5000) return { message: "Keep the reply under 5,000 characters." };

  const db = await getDb();
  const [ticket] = await db.select().from(schema.supportTickets).where(eq(schema.supportTickets.id, ticketId)).limit(1);
  if (!ticket) return { message: "Ticket not found." };

  await db.insert(schema.supportMessages).values({ ticketId, author: "staff", body });
  await db.update(schema.supportTickets).set({ status: "pending", updatedAt: new Date() }).where(eq(schema.supportTickets.id, ticketId));
  revalidatePath(`/admin/support/${ticketId}`);
  revalidatePath("/admin/support");

  if (!emailConfigured()) return { ok: true, message: "Reply saved. Email is not set up, so the customer was not emailed." };
  try {
    await sendMail(
      brandedEmail({
        to: ticket.email,
        subject: `Re: ${ticket.subject} (${ticket.ref})`,
        heading: "A reply from AgenticSEO support",
        paragraphs: body.split(/\n{2,}/).filter(Boolean),
        footer: [`Reference ${ticket.ref}. Reply to this email to continue the conversation.`],
      }),
    );
    return { ok: true, message: "Reply sent by email." };
  } catch (e) {
    console.error("[support] reply email failed", e);
    return { ok: true, message: "Reply saved, but the email could not be sent. Check the email provider settings." };
  }
}

/** Opens, pends or closes a ticket. Admins only. */
export async function setSupportStatusAction(ticketId: string, status: string) {
  await requireAdmin();
  const parsed = z.enum(SUPPORT_STATUSES).safeParse(status);
  if (!parsed.success) return;
  const db = await getDb();
  await db.update(schema.supportTickets).set({ status: parsed.data, updatedAt: new Date() }).where(eq(schema.supportTickets.id, ticketId));
  revalidatePath(`/admin/support/${ticketId}`);
  revalidatePath("/admin/support");
}
