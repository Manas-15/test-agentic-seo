import "server-only";
import { adminEmailList } from "@/lib/admin-emails";
import { emailConfigured, sendMail } from "@/lib/email";
import { brandedEmail } from "@/lib/branded-email";

/**
 * Emails every admin (each address in ADMIN_EMAILS) the same notice.
 * Never throws: a failed notice must not stop the request that caused it.
 */
export async function notifyAdmins(opts: { subject: string; heading: string; paragraphs: string[]; button?: { label: string; href: string } }) {
  if (!emailConfigured()) return;
  const admins = adminEmailList();
  if (admins.length === 0) return;
  const results = await Promise.allSettled(admins.map((to) => sendMail(brandedEmail({ to, ...opts }))));
  for (const r of results) if (r.status === "rejected") console.error("[admin-notice] could not notify an admin", r.reason);
}
