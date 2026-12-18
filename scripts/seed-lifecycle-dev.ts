// Dev only: fills the local database with onboarding email test data for /admin/lifecycle, and prints a sign-in
// token for the first ADMIN_EMAILS address. Everything goes through the log transport: nothing is sent.
// Refuses to run in production or against a real Postgres (DATABASE_URL). Run: npm run dev:seed-lifecycle
// Use a separate PGLITE_DIR when another dev server is already using .data/pglite.
import { eq } from "drizzle-orm";

if (process.env.NODE_ENV === "production" || (process.env.DATABASE_URL ?? "").startsWith("postgres")) {
  console.error("Refusing to seed: this script is for the local development database only.");
  process.exit(1);
}
process.env.LIFECYCLE_EMAIL_MODE = "log";

const DAY = 86_400_000;

async function main() {
  const { getDb, schema } = await import("../src/db");
  const { enrollNewUser } = await import("../src/lib/lifecycle/enroll");
  const { sendDueLifecycleEmails } = await import("../src/lib/lifecycle/dispatch");
  const { randomToken, sha256 } = await import("../src/lib/crypto");

  const db = await getDb();
  const now = new Date();
  const admin = (process.env.ADMIN_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)[0];
  if (!admin) throw new Error("Set ADMIN_EMAILS so the seed can make a sign-in for an admin.");

  // Admin account and a session for it (the token is printed once, for local use).
  let [adminRow] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, admin)).limit(1);
  if (!adminRow) {
    [adminRow] = await db.insert(schema.users).values({ email: admin, name: "Admin", passwordHash: "" }).returning({ id: schema.users.id });
  }
  const token = randomToken();
  await db.insert(schema.sessions).values({ id: sha256(token), userId: adminRow.id, expiresAt: new Date(now.getTime() + 30 * DAY) });

  // Test accounts, signed up on different days. Some are late for the tips, one is on a paid plan, one has opted out.
  let seq = 0;
  const accounts: { days: number; plan: "free" | "pro"; tips?: boolean }[] = [
    { days: 0, plan: "free" },
    { days: 0, plan: "free" },
    { days: 1, plan: "free" },
    { days: 2, plan: "free" },
    { days: 2, plan: "free" },
    { days: 3, plan: "free" },
    { days: 4, plan: "free" },
    { days: 5, plan: "free" },
    { days: 6, plan: "free" },
    { days: 9, plan: "free" },
    { days: 3, plan: "pro" },
    { days: 2, plan: "free", tips: false },
  ];
  for (const a of accounts) {
    seq += 1;
    const email = `lifecycle-test-${seq}@example.com`;
    const signedUp = new Date(now.getTime() - a.days * DAY);
    const [u] = await db
      .insert(schema.users)
      .values({ email, name: `Test ${seq}`, passwordHash: "", plan: a.plan, notifications: a.tips === false ? { tips: false } : {}, createdAt: signedUp })
      .onConflictDoNothing()
      .returning({ id: schema.users.id });
    if (!u) continue;
    await enrollNewUser(db, u.id, signedUp);
  }

  // Send what is due (log transport), then add some opens and clicks so the numbers are not all zero.
  await sendDueLifecycleEmails(db, now);
  const sent = await db.select().from(schema.emailSends).where(eq(schema.emailSends.status, "sent"));
  for (const [i, row] of sent.entries()) {
    if (i % 3 !== 0) await db.insert(schema.emailEvents).values({ sendId: row.id, type: "open" });
    if (i % 4 === 0) await db.insert(schema.emailEvents).values({ sendId: row.id, type: "click", url: "https://localhost:3000/pricing" });
  }
  const failing = (await db.select().from(schema.emailSends).where(eq(schema.emailSends.status, "pending")))[0];
  if (failing) {
    await db.update(schema.emailSends).set({ status: "failed", attempts: 3, error: "Provider timed out (test data)" }).where(eq(schema.emailSends.id, failing.id));
  }

  console.log(`Seeded ${accounts.length} test accounts (${sent.length} sends). Admin: ${admin}`);
  console.log(`SESSION_TOKEN=${token}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
