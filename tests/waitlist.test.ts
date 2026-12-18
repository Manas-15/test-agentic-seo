// The waitlist gate on an in-memory database: who gets a place, who is approved, and how an invite link is used up.
import { webcrypto } from "node:crypto";
import { eq } from "drizzle-orm";

process.env.PGLITE_DIR = "memory://";
process.env.APP_SECRET = "test-secret-for-waitlist";
process.env.APP_URL = "http://localhost:3000";
// The jest sandbox does not expose the global Web Crypto API that the schema's default IDs use.
if (!(globalThis as { crypto?: unknown }).crypto) (globalThis as { crypto?: unknown }).crypto = webcrypto;

async function load() {
  const { getDb, schema } = await import("@/db");
  const waitlist = await import("@/lib/waitlist");
  return { db: await getDb(), schema, ...waitlist };
}

const tokenFrom = (link: string) => new URL(link).searchParams.get("invite") ?? "";

describe("waitlist gate", () => {
  let m: Awaited<ReturnType<typeof load>>;
  const entryId = async (email: string) => {
    const [row] = await m.db.select().from(m.schema.waitlistEntries).where(eq(m.schema.waitlistEntries.email, email));
    return row.id;
  };

  beforeAll(async () => {
    m = await load();
  });

  it("gives each new email its place in line and keeps the place on a second join", async () => {
    expect(await m.joinWaitlist("first@example.com")).toEqual({ status: "waiting", position: 1 });
    expect(await m.joinWaitlist("second@example.com")).toEqual({ status: "waiting", position: 2 });
    expect(await m.joinWaitlist("second@example.com")).toEqual({ status: "waiting", position: 2 });
  });

  it("does not approve anyone who has only joined", async () => {
    expect(await m.isApproved("first@example.com")).toBe(false);
  });

  it("approves an entry, and only its link pre-fills the email", async () => {
    const invite = await m.issueInvite(await entryId("first@example.com"));
    expect(invite?.email).toBe("first@example.com");
    expect(invite?.link).toMatch(/^http:\/\/localhost:3000\/waitlist\?invite=[A-Za-z0-9_-]+$/);
    expect(await m.isApproved("first@example.com")).toBe(true);
    expect(await m.inviteEmail(tokenFrom(invite!.link))).toBe("first@example.com");
    expect(await m.inviteEmail("not-a-real-token")).toBeNull();
    expect(await m.inviteEmail("")).toBeNull();
  });

  it("uses up the invite once the account exists", async () => {
    const invite = await m.issueInvite(await entryId("first@example.com"));
    const token = tokenFrom(invite!.link);
    await m.markJoined("first@example.com");
    expect(await m.inviteEmail(token)).toBeNull();
    expect(await m.isApproved("first@example.com")).toBe(false);
    expect(await m.joinWaitlist("first@example.com")).toEqual({ status: "joined", position: null });
  });

  it("knows an email is already on the waitlist, whatever its status", async () => {
    expect(await m.onWaitlist("first@example.com")).toBe(true);
    expect(await m.onWaitlist("never-joined@example.com")).toBe(false);
  });

  it("keeps a rejected entry out of the approved set", async () => {
    await m.joinWaitlist("nope@example.com");
    await m.db.update(m.schema.waitlistEntries).set({ status: "rejected" }).where(eq(m.schema.waitlistEntries.email, "nope@example.com"));
    expect(await m.isApproved("nope@example.com")).toBe(false);
  });
});
