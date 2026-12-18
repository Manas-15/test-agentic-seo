"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { emailConfigured, sendMail } from "@/lib/email";
import { brandedEmail } from "@/lib/branded-email";
import { issueInvite } from "@/lib/waitlist";
import type { WaitlistStatus } from "@/db/schema";

// Approve or reject waitlist entries one at a time. Approving emails the person a link to create their account.

export async function setWaitlistStatusAction(entryId: string, status: WaitlistStatus) {
  await requireAdmin();
  if (status === "invited") {
    const invite = await issueInvite(entryId);
    if (invite) {
      if (emailConfigured()) {
        try {
          await sendMail(
            brandedEmail({
              to: invite.email,
              subject: "Your AgenticSEO spot is ready",
              heading: "Your spot is ready",
              paragraphs: [
                `Hi${invite.name ? ` ${invite.name}` : ""},`,
                "You are approved for AgenticSEO. Use the button below to create your account. Then enter the six-digit code we email to this address.",
                "The link works until you create your account.",
              ],
              button: { label: "Create your account", href: invite.link },
            }),
          );
        } catch (e) {
          console.error("[waitlist] could not send the invite email", e);
        }
      } else if (process.env.NODE_ENV !== "production") {
        // No email provider in development: print the link so it can be opened by hand.
        console.log(`[waitlist] invite for ${invite.email}: ${invite.link}`);
      }
    }
  } else {
    const db = await getDb();
    // Leaving "invited" also kills the invite link.
    await db
      .update(schema.waitlistEntries)
      .set({ status, inviteTokenHash: null })
      .where(eq(schema.waitlistEntries.id, entryId));
  }
  revalidatePath("/admin/waitlist");
}
