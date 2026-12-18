// Site members on an in-memory database: invite, link token, accept by the invited email only, single use, expiry, access.
import { webcrypto } from "node:crypto";
import { eq } from "drizzle-orm";

process.env.PGLITE_DIR = "memory://";
process.env.APP_SECRET = "test-secret-for-members";
process.env.APP_URL = "http://localhost:3000";
if (!(globalThis as { crypto?: unknown }).crypto) (globalThis as { crypto?: unknown }).crypto = webcrypto;

async function load() {
  const { getDb, schema } = await import("@/db");
  const members = await import("@/lib/members");
  return { db: await getDb(), schema, ...members };
}

const tokenFrom = (link: string) => new URL(link).pathname.split("/").pop() ?? "";

describe("site members", () => {
  let m: Awaited<ReturnType<typeof load>>;
  let ownerId: string;
  let memberId: string;
  let siteId: string;

  beforeAll(async () => {
    m = await load();
    const [owner] = await m.db.insert(m.schema.users).values({ email: "owner@example.com", name: "Owner", passwordHash: "" }).returning({ id: m.schema.users.id });
    ownerId = owner.id;
    const [member] = await m.db.insert(m.schema.users).values({ email: "pm@example.com", name: "PM", passwordHash: "" }).returning({ id: m.schema.users.id });
    memberId = member.id;
    const [site] = await m.db
      .insert(m.schema.sites)
      .values({ ownerId, name: "Acme", siteUrl: "https://acme.example", config: {} as never })
      .returning({ id: m.schema.sites.id });
    siteId = site.id;
  });

  it("is not visible to the invited person until they accept", async () => {
    expect(await m.roleOnSite(siteId, memberId, ownerId)).toBeNull();
  });

  it("creates an invite with a link, and the invited email can then create an account", async () => {
    const { link } = await m.createInvite({ siteId, email: "pm@example.com", role: "member", invitedById: ownerId });
    expect(link).toMatch(/\/invite\/[A-Za-z0-9_-]+$/);
    expect(await m.hasPendingInvite("pm@example.com")).toBe(true);
    const invite = await m.inviteByToken(tokenFrom(link));
    expect(invite).toMatchObject({ siteId, email: "pm@example.com", role: "member", siteName: "Acme" });
  });

  it("does not accept the invite for a different email", async () => {
    const { link } = await m.createInvite({ siteId, email: "pm@example.com", role: "member", invitedById: ownerId });
    expect(await m.acceptInvite(tokenFrom(link), memberId, "someone-else@example.com")).toBeNull();
  });

  it("accepts for the invited email, once, and then the member can open the site", async () => {
    const { link } = await m.createInvite({ siteId, email: "pm@example.com", role: "admin", invitedById: ownerId });
    const token = tokenFrom(link);
    expect(await m.acceptInvite(token, memberId, "pm@example.com")).toBe(siteId);
    expect(await m.acceptInvite(token, memberId, "pm@example.com")).toBeNull();
    expect(await m.roleOnSite(siteId, memberId, ownerId)).toBe("admin");
    expect(await m.hasPendingInvite("pm@example.com")).toBe(false);

    const visible = await m.db.select({ id: m.schema.sites.id }).from(m.schema.sites).where(m.siteAccess(memberId));
    expect(visible.map((r) => r.id)).toContain(siteId);
  });

  it("gives no access to sites the person was not invited to", async () => {
    const rows = await m.db.select({ id: m.schema.sites.id }).from(m.schema.sites).where(m.siteAccess("someone-else"));
    expect(rows).toHaveLength(0);
  });

  it("stops an invite link once it has expired", async () => {
    const { link } = await m.createInvite({ siteId, email: "late@example.com", role: "member", invitedById: ownerId });
    await m.db
      .update(m.schema.siteMembers)
      .set({ inviteExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(m.schema.siteMembers.email, "late@example.com"));
    expect(await m.inviteByToken(tokenFrom(link))).toBeNull();
    expect(await m.hasPendingInvite("late@example.com")).toBe(false);
  });

  it("a new invite replaces the old link", async () => {
    const first = await m.createInvite({ siteId, email: "again@example.com", role: "member", invitedById: ownerId });
    const second = await m.createInvite({ siteId, email: "again@example.com", role: "member", invitedById: ownerId });
    expect(await m.inviteByToken(tokenFrom(first.link))).toBeNull();
    expect(await m.inviteByToken(tokenFrom(second.link))).not.toBeNull();
  });
});
