"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { SITE_ROLES, type SiteRole } from "@/db/schema";
import { requireSiteAdmin } from "@/lib/auth";
import { createInvite, sendInviteEmail } from "@/lib/members";
import type { FormState } from "@/app/actions";

// Teammates on a site. Only the owner and admins can invite, change roles, resend or remove.

const pagePath = (siteId: string) => `/sites/${siteId}/settings/members`;

/** Sends an invitation link to an email for this site. Inviting a pending person again sends a fresh link. */
export async function inviteMemberAction(siteId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { user, site, raw } = await requireSiteAdmin(siteId);
  const parsed = z
    .object({ email: z.email("Enter a valid email"), role: z.enum(SITE_ROLES) })
    .safeParse({ email: String(fd.get("email") ?? "").trim().toLowerCase(), role: fd.get("role") });
  if (!parsed.success) return { message: parsed.error.issues[0].message };
  const { email, role } = parsed.data;

  const db = await getDb();
  const [owner] = await db.select({ email: schema.users.email }).from(schema.users).where(eq(schema.users.id, raw.ownerId)).limit(1);
  if (owner?.email === email) return { message: "That is the site owner. The owner already has access." };
  const [joined] = await db
    .select({ id: schema.siteMembers.id })
    .from(schema.siteMembers)
    .where(and(eq(schema.siteMembers.siteId, siteId), eq(schema.siteMembers.email, email), isNotNull(schema.siteMembers.joinedAt)))
    .limit(1);
  if (joined) return { message: `${email} is already a member. Change their role in the list below.` };

  const { link } = await createInvite({ siteId, email, role, invitedById: user.id });
  try {
    await sendInviteEmail({ to: email, link, siteName: site.name, role, inviterName: user.name });
  } catch (e) {
    console.error("[members] could not send the invite email", e);
    return { message: "We could not send the invitation email. Try again in a moment." };
  }
  revalidatePath(pagePath(siteId));
  return { ok: true, message: `Invitation sent to ${email}.` };
}

/** Sends a pending invitation again with a new link. The old link stops working. */
export async function resendInviteAction(siteId: string, memberId: string): Promise<void> {
  const { user, site } = await requireSiteAdmin(siteId);
  const db = await getDb();
  const [row] = await db
    .select({ email: schema.siteMembers.email, role: schema.siteMembers.role })
    .from(schema.siteMembers)
    .where(and(eq(schema.siteMembers.id, memberId), eq(schema.siteMembers.siteId, siteId), isNull(schema.siteMembers.joinedAt)))
    .limit(1);
  if (!row) throw new Error("That invitation is no longer pending.");
  const { link } = await createInvite({ siteId, email: row.email, role: row.role, invitedById: user.id });
  await sendInviteEmail({ to: row.email, link, siteName: site.name, role: row.role, inviterName: user.name });
  revalidatePath(pagePath(siteId));
}

/** Changes a member's or a pending invite's role. */
export async function setMemberRoleAction(siteId: string, memberId: string, role: SiteRole): Promise<void> {
  await requireSiteAdmin(siteId);
  const parsed = z.enum(SITE_ROLES).safeParse(role);
  if (!parsed.success) throw new Error("Choose Admin or Member.");
  const db = await getDb();
  await db.update(schema.siteMembers).set({ role: parsed.data }).where(and(eq(schema.siteMembers.id, memberId), eq(schema.siteMembers.siteId, siteId)));
  revalidatePath(pagePath(siteId));
}

/** Removes a member, or cancels a pending invite. Their access ends at once. */
export async function removeMemberAction(siteId: string, memberId: string): Promise<void> {
  await requireSiteAdmin(siteId);
  const db = await getDb();
  await db.delete(schema.siteMembers).where(and(eq(schema.siteMembers.id, memberId), eq(schema.siteMembers.siteId, siteId)));
  revalidatePath(pagePath(siteId));
}
