"use server";

import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { inspectSite, type PromptVisibility, type VisibilitySignals } from "@/lib/ai-visibility-check";
import { cleanEmail, emailProblem, firstNameProblem, hostOf } from "@/lib/lead-check";
import { checkPromptVisibility } from "@/lib/prompt-visibility";
import { AI_VISIBILITY_DAILY_LIMIT, AI_VISIBILITY_UNLIMITED, recordUse, usesRemaining, visitorHash, visitorKey } from "@/lib/tool-usage";

/** True when this visitor has already given their name and email for this domain. Repeat checks of it skip the popup. */
async function domainUnlocked(domain: string, visitor: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db
    .select({ id: schema.visibilityReportLeads.id })
    .from(schema.visibilityReportLeads)
    .where(and(eq(schema.visibilityReportLeads.domain, domain), eq(schema.visibilityReportLeads.visitorHash, visitor)))
    .limit(1);
  return Boolean(row);
}

/** Asked before the form submits: does this visitor need to give a name and email for this site first? */
export async function needsLeadAction(site: string): Promise<boolean> {
  const host = hostOf(site);
  if (!host) return false;
  return !(await domainUnlocked(host, await visitorHash()));
}

// Public, free checker. Reads the public home page, robots.txt and llms.txt of the address given. Saves no site data.
// Each visitor gets a daily number of checks; only a check that works counts. Before a check runs, the visitor gives a
// first name and a real email address; each unlocked check is saved as a lead for the Reports page in the admin app.
export type VisibilityState = { error?: string; result?: VisibilitySignals; remaining?: number } | null;

export async function checkVisibilityAction(_: VisibilityState, fd: FormData): Promise<VisibilityState> {
  const key = await visitorKey("ai-visibility");
  const left = AI_VISIBILITY_UNLIMITED ? Number.POSITIVE_INFINITY : await usesRemaining(key, AI_VISIBILITY_DAILY_LIMIT);
  if (left <= 0) {
    return { error: `You have used all ${AI_VISIBILITY_DAILY_LIMIT} free checks for today. Try again tomorrow, or join the waitlist for the full report.`, remaining: 0 };
  }

  const site = String(fd.get("site") ?? "");
  const host = hostOf(site);
  if (!host) return { error: "Enter a domain or website URL.", remaining: left };
  const visitor = await visitorHash();
  // The first check of a domain needs a first name and a real email. Repeat checks of that domain for this visitor do not.
  const unlocked = await domainUnlocked(host, visitor);
  const firstName = String(fd.get("firstName") ?? "").trim();
  const email = cleanEmail(String(fd.get("email") ?? ""));
  if (!unlocked) {
    const problem = firstNameProblem(firstName) ?? emailProblem(email);
    if (problem) return { error: problem, remaining: left };
  }

  const r = await inspectSite(site);
  if (!r.ok) return { error: r.error, remaining: left };

  // The AI prompt test asks paid AI questions, so it runs only after the site check has worked and counted.
  const promptVisibility = await checkPromptVisibility(r.signals).catch(
    (): PromptVisibility => ({ status: "skipped", reason: "The AI prompt test could not run. Try again later." }),
  );

  if (!unlocked) {
    const db = await getDb();
    await db.insert(schema.visibilityReportLeads).values({ firstName, email, origin: r.signals.origin, domain: host, visitorHash: visitor });
  }
  await recordUse(key);
  return { result: { ...r.signals, promptVisibility }, remaining: left - 1 };
}
