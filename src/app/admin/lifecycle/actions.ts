"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { enrollExistingFreeUsers } from "@/lib/lifecycle/enroll";

/** Starts the tips sequence for existing free accounts that have none. Admins only. */
export async function enrollExistingFreeUsersAction() {
  await requireAdmin();
  const db = await getDb();
  await enrollExistingFreeUsers(db);
  revalidatePath("/admin/lifecycle");
}
