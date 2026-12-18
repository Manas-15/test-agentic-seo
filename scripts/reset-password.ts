// Sets a new password for an account and signs out its sessions.
// Usage: npm run user:reset-password -- <email> <new-password>
// With the embedded database (no DATABASE_URL), stop `npm run dev` first: only one process may open it.
import { eq } from "drizzle-orm";
import { getDb, schema } from "../src/db";
import bcrypt from "bcryptjs";

async function main() {
  const [email, password] = process.argv.slice(2);
  if (!email || !password) throw new Error("Usage: npm run user:reset-password -- <email> <new-password>");
  if (password.length < 8) throw new Error("Use 8 or more characters.");
  const db = await getDb();
  const [user] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email.toLowerCase()));
  if (!user) throw new Error(`No account with email ${email}.`);
  await db.update(schema.users).set({ passwordHash: await bcrypt.hash(password, 11) }).where(eq(schema.users.id, user.id));
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
  console.log(`Password changed for ${email}. Log in again.`);
  process.exit(0);
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
