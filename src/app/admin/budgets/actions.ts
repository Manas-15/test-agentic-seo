"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import type { FormState } from "@/app/actions";

const MAX_USD = 1000;

/** Sets the weekly and monthly AI caps of one site. Admins only: the site's owner cannot change them. */
export async function setSiteBudgetAction(siteId: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const monthly = Math.round(Number(fd.get("monthly")) * 100) / 100;
  const weekly = Math.round(Number(fd.get("weekly")) * 100) / 100;
  if (!(monthly > 0 && monthly <= MAX_USD) || !(weekly > 0 && weekly <= MAX_USD)) {
    return { message: `Enter amounts above 0 and up to $${MAX_USD}.` };
  }
  if (weekly > monthly) return { message: "The weekly cap cannot be more than the monthly cap." };
  const db = await getDb();
  await db.update(schema.sites).set({ aiMonthlyBudgetUsd: monthly, aiWeeklyBudgetUsd: weekly }).where(eq(schema.sites.id, siteId));
  revalidatePath("/admin/budgets");
  return { ok: true, message: `Saved: $${weekly} a week, $${monthly} a month.` };
}
