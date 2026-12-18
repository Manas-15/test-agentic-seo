"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { requireSite } from "@/lib/auth";
import { enqueue } from "@/lib/jobs/queue";

/** Queues the on-page audit of the next batch of pages. It runs in the background and costs no credits. */
export async function runSiteAuditAction(siteId: string) {
  const { site } = await requireSite(siteId);
  await enqueue(await getDb(), site.id, "site_audit", {}, "manual");
  revalidatePath(`/sites/${siteId}/audit`);
}
