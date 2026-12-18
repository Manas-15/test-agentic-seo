"use server";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { acceptInvite } from "@/lib/members";

/** Joins the site when the signed-in person has the invited email. Otherwise sends them back to the invite page or to log in. */
export async function acceptInviteAction(token: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/invite/${token}`)}`);
  const siteId = await acceptInvite(token, user.id, user.email);
  if (!siteId) redirect(`/invite/${token}`);
  redirect(`/sites/${siteId}`);
}
