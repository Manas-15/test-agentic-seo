import "server-only";
import { and, asc, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { SiteRole } from "@/db/schema";
import { randomToken, sha256 } from "@/lib/crypto";
import { emailConfigured, sendMail } from "@/lib/email";
import { brandedEmail } from "@/lib/branded-email";
import { appUrl } from "@/lib/publishers/render";

// Teammates on a site. The owner is sites.ownerId. Everyone else is a row in site_members: first an invite (the emailed
// link carries a token, only its hash is stored), then, once they accept while signed in with the invited email, a member.

export const INVITE_DAYS = 7;

export const ROLE_LABEL: Record<SiteRole, string> = { admin: "Admin", member: "Member" };

/** SQL condition: the site is owned by the user or the user has joined it. Use it wherever a list of sites is shown. */
export function siteAccess(userId: string) {
  return sql`(${schema.sites.ownerId} = ${userId} or ${schema.sites.id} in (select ${schema.siteMembers.siteId} from ${schema.siteMembers} where ${schema.siteMembers.userId} = ${userId} and ${schema.siteMembers.joinedAt} is not null))`;
}

/** The user's role on a site: owner, admin, member, or null when they have no access. */
export async function roleOnSite(siteId: string, userId: string, ownerId: string): Promise<"owner" | SiteRole | null> {
  if (ownerId === userId) return "owner";
  const db = await getDb();
  const [row] = await db
    .select({ role: schema.siteMembers.role })
    .from(schema.siteMembers)
    .where(and(eq(schema.siteMembers.siteId, siteId), eq(schema.siteMembers.userId, userId), isNotNull(schema.siteMembers.joinedAt)))
    .limit(1);
  return row?.role ?? null;
}

/** True when this email has a live (not yet accepted, not expired) invite to any site. Such an email may create an account. */
export async function hasPendingInvite(email: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db
    .select({ id: schema.siteMembers.id })
    .from(schema.siteMembers)
    .where(and(eq(schema.siteMembers.email, email), isNull(schema.siteMembers.joinedAt), gt(schema.siteMembers.inviteExpiresAt, new Date())))
    .limit(1);
  return Boolean(row);
}

/**
 * Creates or refreshes the invite for this email on this site, with a new link token. Returns the link for the email.
 * Re-inviting a pending person sends a fresh link and extends it. An accepted member is not changed here.
 */
export async function createInvite(opts: { siteId: string; email: string; role: SiteRole; invitedById: string }): Promise<{ link: string }> {
  const db = await getDb();
  const token = randomToken();
  await db
    .insert(schema.siteMembers)
    .values({
      siteId: opts.siteId,
      email: opts.email,
      role: opts.role,
      invitedById: opts.invitedById,
      inviteTokenHash: sha256(token),
      inviteExpiresAt: new Date(Date.now() + INVITE_DAYS * 86400_000),
    })
    .onConflictDoUpdate({
      target: [schema.siteMembers.siteId, schema.siteMembers.email],
      set: {
        role: opts.role,
        invitedById: opts.invitedById,
        inviteTokenHash: sha256(token),
        inviteExpiresAt: new Date(Date.now() + INVITE_DAYS * 86400_000),
      },
    });
  return { link: `${appUrl()}/invite/${token}` };
}

/** The invite behind a link token, with its site and inviter, or null when the link is unknown, used, or expired. */
export async function inviteByToken(token: string) {
  if (!token) return null;
  const db = await getDb();
  const [row] = await db
    .select({
      id: schema.siteMembers.id,
      siteId: schema.siteMembers.siteId,
      email: schema.siteMembers.email,
      role: schema.siteMembers.role,
      siteName: schema.sites.name,
      inviterName: schema.users.name,
      inviterEmail: schema.users.email,
    })
    .from(schema.siteMembers)
    .innerJoin(schema.sites, eq(schema.sites.id, schema.siteMembers.siteId))
    .leftJoin(schema.users, eq(schema.users.id, schema.siteMembers.invitedById))
    .where(
      and(
        eq(schema.siteMembers.inviteTokenHash, sha256(token)),
        isNull(schema.siteMembers.joinedAt),
        gt(schema.siteMembers.inviteExpiresAt, new Date()),
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * Accepts an invite. Only works for the invited email and a live token, and the token stops working at once.
 * Returns the site id, or null when the invite cannot be accepted.
 */
export async function acceptInvite(token: string, userId: string, email: string): Promise<string | null> {
  const invite = await inviteByToken(token);
  if (!invite || invite.email !== email) return null;
  const db = await getDb();
  const [joined] = await db
    .update(schema.siteMembers)
    .set({ userId, joinedAt: new Date(), inviteTokenHash: null, inviteExpiresAt: null })
    .where(and(eq(schema.siteMembers.id, invite.id), isNull(schema.siteMembers.joinedAt)))
    .returning({ siteId: schema.siteMembers.siteId });
  return joined?.siteId ?? null;
}

export type MemberRow = {
  id: string;
  email: string;
  role: SiteRole;
  name: string;
  joinedAt: Date | null;
  inviteExpiresAt: Date | null;
  createdAt: Date;
  userId: string | null;
};

/** Everyone invited to a site: joined members and pending invites, oldest first. The owner is not in this list. */
export async function listMembers(siteId: string): Promise<MemberRow[]> {
  const db = await getDb();
  return db
    .select({
      id: schema.siteMembers.id,
      email: schema.siteMembers.email,
      role: schema.siteMembers.role,
      name: sql<string>`coalesce(${schema.users.name}, '')`,
      joinedAt: schema.siteMembers.joinedAt,
      inviteExpiresAt: schema.siteMembers.inviteExpiresAt,
      createdAt: schema.siteMembers.createdAt,
      userId: schema.siteMembers.userId,
    })
    .from(schema.siteMembers)
    .leftJoin(schema.users, eq(schema.users.id, schema.siteMembers.userId))
    .where(eq(schema.siteMembers.siteId, siteId))
    .orderBy(asc(schema.siteMembers.createdAt));
}

/** Emails the invite link. In development without an email provider, the link is printed to the console instead. */
export async function sendInviteEmail(opts: { to: string; link: string; siteName: string; role: SiteRole; inviterName: string }): Promise<void> {
  if (!emailConfigured()) {
    if (process.env.NODE_ENV !== "production") console.log(`[members] invite for ${opts.to}: ${opts.link}`);
    return;
  }
  await sendMail(
    brandedEmail({
      to: opts.to,
      subject: `You are invited to ${opts.siteName} on AgenticSEO`,
      heading: `Join ${opts.siteName}`,
      paragraphs: [
        `${opts.inviterName || "A teammate"} invited you to ${opts.siteName} on AgenticSEO as ${ROLE_LABEL[opts.role].toLowerCase()}.`,
        "Use the button below to accept. Then log in with this email address and enter the six-digit code we send you.",
        `The link works for ${INVITE_DAYS} days.`,
      ],
      button: { label: "Accept invitation", href: opts.link },
      footer: ["If you did not expect this invitation, you can ignore this email."],
    }),
  );
}
