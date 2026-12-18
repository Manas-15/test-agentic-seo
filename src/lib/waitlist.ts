import "server-only";
import { and, count, eq, lt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { WaitlistStatus } from "@/db/schema";
import { randomToken, sha256 } from "@/lib/crypto";
import { appUrl } from "@/lib/publishers/render";

// The waitlist gate. Only an approved ("invited") email may create an account. An admin approves one person at a time;
// the approval email carries a link to /waitlist?invite=<token>. The link only pre-fills the email: the account is still
// created after the person proves they own the inbox with the emailed six-digit code.

export type WaitlistPlace = { status: WaitlistStatus; position: number | null };

/** Place in line for a waiting entry (1 = next). Approved, rejected and joined entries have no place. */
async function placeOf(entry: { id: string; status: WaitlistStatus; createdAt: Date }): Promise<WaitlistPlace> {
  if (entry.status !== "waiting") return { status: entry.status, position: null };
  const db = await getDb();
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.waitlistEntries)
    .where(and(eq(schema.waitlistEntries.status, "waiting"), lt(schema.waitlistEntries.createdAt, entry.createdAt)));
  return { status: entry.status, position: Number(n) + 1 };
}

/** Puts an email on the waitlist. Joining twice is fine: the existing entry is kept. Returns its status and place. */
export async function joinWaitlist(email: string, name = "", company = ""): Promise<WaitlistPlace> {
  const db = await getDb();
  await db.insert(schema.waitlistEntries).values({ email, name, company }).onConflictDoNothing({ target: schema.waitlistEntries.email });
  const [entry] = await db.select().from(schema.waitlistEntries).where(eq(schema.waitlistEntries.email, email)).limit(1);
  return placeOf(entry);
}

/** True when this email is already on the waitlist, whatever its status. */
export async function onWaitlist(email: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db.select({ id: schema.waitlistEntries.id }).from(schema.waitlistEntries).where(eq(schema.waitlistEntries.email, email)).limit(1);
  return Boolean(row);
}

/** True when an admin has approved this email and the account is not created yet. */
export async function isApproved(email: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db
    .select({ id: schema.waitlistEntries.id })
    .from(schema.waitlistEntries)
    .where(and(eq(schema.waitlistEntries.email, email), eq(schema.waitlistEntries.status, "invited")))
    .limit(1);
  return Boolean(row);
}

/** Approves a waitlist entry (or re-sends the invite) and returns the link for the approval email. */
export async function issueInvite(entryId: string): Promise<{ email: string; name: string; link: string } | null> {
  const db = await getDb();
  const token = randomToken();
  const [row] = await db
    .update(schema.waitlistEntries)
    .set({ status: "invited", invitedAt: new Date(), inviteTokenHash: sha256(token) })
    .where(eq(schema.waitlistEntries.id, entryId))
    .returning({ email: schema.waitlistEntries.email, name: schema.waitlistEntries.name });
  if (!row) return null;
  return { ...row, link: `${appUrl()}/waitlist?invite=${token}` };
}

/** The email an invite link was issued for, or null when the link is unknown or was already used. */
export async function inviteEmail(token: string): Promise<string | null> {
  if (!token) return null;
  const db = await getDb();
  const [row] = await db
    .select({ email: schema.waitlistEntries.email })
    .from(schema.waitlistEntries)
    .where(and(eq(schema.waitlistEntries.inviteTokenHash, sha256(token)), eq(schema.waitlistEntries.status, "invited")))
    .limit(1);
  return row?.email ?? null;
}

/** Called once the account exists: the approval is used up, so the invite link stops working. */
export async function markJoined(email: string): Promise<void> {
  const db = await getDb();
  await db
    .update(schema.waitlistEntries)
    .set({ status: "joined", inviteTokenHash: null })
    .where(and(eq(schema.waitlistEntries.email, email), eq(schema.waitlistEntries.status, "invited")));
}
