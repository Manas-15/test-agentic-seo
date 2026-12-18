import "server-only";
import { notifyAdmins } from "@/lib/admin-notice";

/** Emails every admin (ADMIN_EMAILS) when someone creates an account. Never throws. */
export async function notifyAdminsOfSignup(email: string, name: string) {
  await notifyAdmins({
    subject: "New AgenticSEO sign-up",
    heading: "New sign-up",
    paragraphs: [`${name} <${email}> just created an AgenticSEO account, at ${new Date().toISOString()}.`, "See the accounts list in the admin panel."],
  });
}
