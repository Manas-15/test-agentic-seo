"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { raiseTestAlert, sendAlertDigests } from "@/lib/alerts";

/** Marks an alert as dealt with. Admins only. */
export async function dismissAlertAction(alertId: string) {
  await requireAdmin();
  const db = await getDb();
  await db.update(schema.adminAlerts).set({ resolvedAt: new Date() }).where(eq(schema.adminAlerts.id, alertId));
  revalidatePath("/admin/alerts");
}

/** Raises a test alert, so the admins can check that the email arrives. */
export async function sendTestAlertAction() {
  await requireAdmin();
  const db = await getDb();
  await raiseTestAlert(db);
  // A test is sent straight away, so the admins see the email now instead of at the next summary.
  await sendAlertDigests(db);
  revalidatePath("/admin/alerts");
}
