"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { NOTIFICATION_KINDS, type NotificationKind } from "@/lib/notification-kinds";
import type { FormState } from "@/app/actions";

/** Saves which emails this account gets about all of its sites. A kind whose box is not ticked is off. */
export async function saveAccountNotificationsAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const db = await getDb();
  const prefs = Object.fromEntries(NOTIFICATION_KINDS.map((k) => [k.id, fd.get(k.id) === "on"])) as Record<NotificationKind, boolean>;
  await db.update(schema.users).set({ notifications: prefs }).where(eq(schema.users.id, user.id));
  revalidatePath("/account/notifications");
  revalidatePath("/sites", "layout");
  return { ok: true, message: "Saved." };
}
