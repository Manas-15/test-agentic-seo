// Sends ONE daily account digest to one account's email, through the live provider, to check that digest mail arrives.
// It does not write an email_sends row, so the scheduled digests are not affected, and it sends to no one else.
// Run: DATABASE_URL=... npx tsx --conditions=react-server scripts/send-test-digest.ts you@example.com
import { eq } from "drizzle-orm";

async function main() {
  const to = (process.argv[2] ?? "").trim().toLowerCase();
  if (!to.includes("@")) throw new Error("Usage: send-test-digest.ts <account email>");

  const { getDb, schema } = await import("../src/db");
  const { emailConfigured, emailProvider } = await import("../src/lib/email");
  const { providerTransport } = await import("../src/lib/lifecycle/transport");
  const { buildDigestData } = await import("../src/lib/digest/data");
  const { renderDigest } = await import("../src/lib/digest/render");
  const { randomToken } = await import("../src/lib/crypto");

  if (!emailConfigured()) {
    throw new Error(`Email is not configured: set EMAIL_PROVIDER (${emailProvider()}), its API key and EMAIL_FROM.`);
  }

  const db = await getDb();
  const [user] = await db
    .select({ id: schema.users.id, email: schema.users.email })
    .from(schema.users)
    .where(eq(schema.users.email, to))
    .limit(1);
  if (!user) throw new Error(`No account has the email ${to}`);

  const data = await buildDigestData(db, user.id, new Date());
  const mail = renderDigest(data, { to: user.email, token: randomToken(), frequency: "daily" });
  if (!mail) throw new Error("The digest renderer returned nothing to send");

  const { messageId } = await providerTransport.send(mail);
  console.log(`Sent test daily digest to ${user.email} via ${providerTransport.name}. Subject: "${mail.subject}". Message id: ${messageId ?? "none"}`);
  process.exit(0);
}

main().catch((err) => {
  console.error("Test digest failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
