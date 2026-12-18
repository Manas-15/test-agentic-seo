import "server-only";
import { adminEmailList } from "@/lib/admin-emails";
export { adminEmailList };
import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb, schema } from "@/db";
import { createHash, timingSafeEqual } from "node:crypto";
import { decrypt, encrypt, randomToken, sha256 } from "./crypto";
import { applyPlatformAi, loadPlatformAi } from "./platform-ai";
import { roleOnSite, siteAccess } from "./members";

export const SESSION_COOKIE = "aseo_session";
const SESSION_DAYS = 30;

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 11);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function createSession(userId: string) {
  const db = await getDb();
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.insert(schema.sessions).values({ id: sha256(token), userId, expiresAt });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(schema.sessions).where(eq(schema.sessions.id, sha256(token)));
  }
  jar.delete(SESSION_COOKIE);
}

export async function getCurrentUser() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const rows = await db
    .select({ id: schema.users.id, email: schema.users.email, name: schema.users.name })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, sha256(token)), gt(schema.sessions.expiresAt, new Date()), eq(schema.users.disabled, false)))
    .limit(1);
  return rows[0] ?? null;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}


/** Admins are listed by email in ADMIN_EMAILS (comma separated). Used to tell an admin's own user account apart. */
export function isAdminEmail(email: string) {
  return adminEmailList().includes(email.trim().toLowerCase());
}

// ---- Admin sign-in: email + one fixed password (ADMIN_PASSWORD), separate from the user session ----
export const ADMIN_COOKIE = "aseo_admin";
const ADMIN_HOURS = 12;

const digest = (v: string) => createHash("sha256").update(v).digest();

/** True when ADMIN_PASSWORD is set and the email is an admin. Constant-time password check. */
export function checkAdminCredentials(email: string, password: string) {
  const expected = process.env.ADMIN_PASSWORD ?? "";
  if (!expected) return false;
  const passwordOk = timingSafeEqual(digest(password), digest(expected));
  return isAdminEmail(email) && passwordOk;
}

export function adminPasswordConfigured() {
  return Boolean(process.env.ADMIN_PASSWORD) && adminEmailList().length > 0;
}

export async function createAdminSession(email: string) {
  const expires = Date.now() + ADMIN_HOURS * 3600_000;
  const jar = await cookies();
  jar.set(ADMIN_COOKIE, encrypt(JSON.stringify({ email: email.trim().toLowerCase(), exp: expires })), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/admin",
    expires: new Date(expires),
  });
}

export async function destroyAdminSession() {
  const jar = await cookies();
  jar.delete({ name: ADMIN_COOKIE, path: "/admin" });
}

/** The signed-in admin from the admin cookie, or null. The email must still be in ADMIN_EMAILS. */
export async function getCurrentAdmin() {
  const raw = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!raw) return null;
  try {
    const { email, exp } = JSON.parse(decrypt(raw)) as { email: string; exp: number };
    if (!email || exp < Date.now() || !isAdminEmail(email)) return null;
    // Use the matching user account's id when there is one, so "you" shows up in the accounts list.
    const db = await getDb();
    const [u] = await db.select({ id: schema.users.id, name: schema.users.name }).from(schema.users).where(eq(schema.users.email, email)).limit(1);
    return { id: u?.id ?? "admin", email, name: u?.name ?? "Admin" };
  } catch {
    return null;
  }
}

/** Admin pages and actions. Not signed in as admin goes to /admin/login. */
export async function requireAdmin() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

/** Loads a site the current user owns or has joined as a member, or 404s. Use in every page and action that takes a siteId. */
export async function requireSite(siteId: string) {
  const user = await requireUser();
  const db = await getDb();
  const [site] = await db
    .select()
    .from(schema.sites)
    .where(and(eq(schema.sites.id, siteId), siteAccess(user.id)))
    .limit(1);
  if (!site) notFound();
  const role = await roleOnSite(site.id, user.id, site.ownerId);
  // `site` has the platform's AI settings in place. `raw` is the stored site: use it for every save.
  return { user, role: role ?? "member", site: applyPlatformAi(site, await loadPlatformAi(db)), raw: site };
}

/** Like requireSite, for what only the owner and admins may do: manage members and delete the site. */
export async function requireSiteAdmin(siteId: string) {
  const loaded = await requireSite(siteId);
  if (loaded.role !== "owner" && loaded.role !== "admin") throw new Error("Only the site owner or an admin can do that.");
  return loaded;
}
