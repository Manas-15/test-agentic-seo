import { googleCredential } from "@/lib/integrations/google-credential";
import "server-only";
import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import { adminEmailList } from "@/lib/admin-emails";
import { monthlyAiSpendUsd, weeklyAiSpendUsd } from "@/lib/ai-prices";
import { emailConfigured, sendMail, type MailMessage } from "@/lib/email";
import { brandedEmail } from "@/lib/branded-email";
import { absoluteUrl } from "@/lib/lifecycle/config";
import { decryptSecrets } from "@/lib/crypto";
import { loadPlatformAi } from "@/lib/platform-ai";
import { withDefaults } from "@/lib/site-config";
import { notificationPrefs, type NotificationKind } from "@/lib/notification-kinds";
import { JOB_LABEL } from "@/lib/job-labels";

// Alerts for the admins and for site owners. Raising one saves it on the Alerts page.
// Emails are sent as one digest every 30 minutes (sendAlertDigests), never one per problem.
// The same problem uses the same key: while its alert is open it is updated, not repeated.

export type AlertInput = {
  key: string;
  kind: string;
  severity: "critical" | "warning";
  title: string;
  detail?: string;
  siteId?: string | null;
};

type Alert = typeof schema.adminAlerts.$inferSelect;

/** Which owner notification a site alert belongs to. Platform-wide alerts (AI key, worker, test) only go to admins. */
const KIND_TO_NOTIFICATION: Record<string, NotificationKind> = {
  "job-failed": "jobFailed",
  "ai-billing": "aiErrors",
  "ai-key": "aiErrors",
  "ai-rate": "aiErrors",
  "site-needs-human": "needsHuman",
  "budget-80": "budget",
  "budget-used": "budget",
  "site-indexing": "indexing",
  "site-gsc": "searchConsole",
};

const bySeverity = (a: Alert, b: Alert) => (a.severity === b.severity ? 0 : a.severity === "critical" ? -1 : 1);

type DigestSite = { id: string; name: string; siteUrl: string };

/** The summary email for one recipient, in the shared AgenticSEO template (logo, label, footer). */
function alertDigestMessage(opts: { to: string; subject: string; alerts: Alert[]; sites: Map<string, DigestSite & { ownerEmail: string; ownerNotifications: unknown }>; isAdmin: boolean }): MailMessage {
  const { to, subject, alerts, sites, isAdmin } = opts;
  const count = alerts.length;
  const alertsUrl = absoluteUrl("/admin/alerts");
  const settingsUrl = absoluteUrl("/account/notifications");
  const intro = isAdmin
    ? `${count === 1 ? "One problem needs" : `${count} problems need`} action. Each one is listed below with the site it belongs to.`
    : `${count === 1 ? "One problem needs" : `${count} problems need`} your attention on ${count === 1 ? "your site" : "your sites"}. Each one is listed below.`;

  // One paragraph per alert: "[warning] title", then the site, then the detail.
  const paragraphs = alerts.map((a) => {
    const site = a.siteId ? sites.get(a.siteId) : undefined;
    const siteName = a.siteId ? (site?.name ?? "Deleted site") : null;
    return [`[${a.severity}] ${a.title}`, ...(siteName ? [`Site: ${siteName}`] : []), ...(a.detail ? [a.detail] : [])].join("\n");
  });

  return brandedEmail({
    to,
    subject,
    heading: `${count} open alert${count === 1 ? "" : "s"}`,
    paragraphs: [intro, ...paragraphs],
    ...(isAdmin
      ? { button: { label: "Open the Alerts page", href: alertsUrl }, footer: ["Dismiss the alerts you have dealt with on the Alerts page."] }
      : { footerLinks: [{ label: "Change which emails you get:", href: settingsUrl }] }),
  });
}

/**
 * Sends one summary email to each person who should hear about the open alerts: every admin gets all of them,
 * and each site owner gets the alerts for their sites that they switched on in Settings > Notifications.
 * Then every new alert is marked as sent, so the next summary has only what is new.
 */
export async function sendAlertDigests(db: Db) {
  if (!emailConfigured()) return;
  const pending = await db
    .select()
    .from(schema.adminAlerts)
    .where(isNull(schema.adminAlerts.emailedAt))
    .orderBy(desc(schema.adminAlerts.createdAt))
    .limit(500);
  if (!pending.length) return;

  const open = pending.filter((a) => !a.resolvedAt);
  const siteIds = [...new Set(open.map((a) => a.siteId).filter((x): x is string => Boolean(x)))];
  const siteRows = siteIds.length
    ? await db
        .select({
          id: schema.sites.id,
          name: schema.sites.name,
          siteUrl: schema.sites.siteUrl,
          ownerEmail: schema.users.email,
          ownerNotifications: schema.users.notifications,
        })
        .from(schema.sites)
        .innerJoin(schema.users, eq(schema.users.id, schema.sites.ownerId))
        .where(inArray(schema.sites.id, siteIds))
    : [];
  const bySite = new Map(siteRows.map((s) => [s.id, s]));

  // Recipient address -> the alerts for that person (an admin who also owns a site gets each alert once).
  const perRecipient = new Map<string, Map<string, Alert>>();
  const add = (to: string, a: Alert) => {
    const key = to.toLowerCase();
    const list = perRecipient.get(key) ?? new Map<string, Alert>();
    list.set(a.id, a);
    perRecipient.set(key, list);
  };
  const admins = new Set(adminEmailList());
  for (const admin of admins) for (const a of open) add(admin, a);
  for (const a of open) {
    const site = a.siteId ? bySite.get(a.siteId) : undefined;
    const pref = KIND_TO_NOTIFICATION[a.kind];
    if (!site || !pref || !notificationPrefs(site.ownerNotifications)[pref]) continue;
    add(site.ownerEmail, a);
  }

  await Promise.allSettled(
    [...perRecipient].map(([to, list]) => {
      const alerts = [...list.values()].sort(bySeverity);
      const isAdmin = admins.has(to);
      const critical = alerts.filter((a) => a.severity === "critical").length;
      const subject = `AgenticSEO: ${alerts.length} open alert${alerts.length === 1 ? "" : "s"}${critical ? `, ${critical} critical` : ""}`;
      const msg = alertDigestMessage({ to, subject, alerts, sites: bySite, isAdmin });
      return sendMail(msg).catch((err) => console.error("[alerts] could not send the summary to", to, err));
    }),
  );

  // Every alert in this batch is now sent, whether or not it was still open, so none is repeated.
  await db
    .update(schema.adminAlerts)
    .set({ emailedAt: new Date() })
    .where(inArray(schema.adminAlerts.id, pending.map((a) => a.id)));
}

/** Raises an alert. An open alert with the same key is refreshed; otherwise a new one is saved for the next summary email. */
export async function raiseAlert(db: Db, a: AlertInput) {
  const [open] = await db
    .select({ id: schema.adminAlerts.id })
    .from(schema.adminAlerts)
    .where(and(eq(schema.adminAlerts.key, a.key), isNull(schema.adminAlerts.resolvedAt)))
    .limit(1);
  if (open) {
    await db.update(schema.adminAlerts).set({ lastSeenAt: new Date(), detail: a.detail ?? "" }).where(eq(schema.adminAlerts.id, open.id));
    return;
  }
  await db.insert(schema.adminAlerts).values({
    key: a.key,
    kind: a.kind,
    severity: a.severity,
    siteId: a.siteId ?? null,
    title: a.title,
    detail: a.detail ?? "",
  });
}

/** Clears an open alert once its problem is gone. */
export async function resolveAlert(db: Db, key: string) {
  await db
    .update(schema.adminAlerts)
    .set({ resolvedAt: new Date() })
    .where(and(eq(schema.adminAlerts.key, key), isNull(schema.adminAlerts.resolvedAt)));
}

/** Raises or clears one alert, depending on whether its problem is present. */
async function setAlert(db: Db, on: boolean, a: AlertInput) {
  if (on) await raiseAlert(db, a);
  else await resolveAlert(db, a.key);
}

/** Recognises AI provider errors that need an admin: out of credits, a rejected key, or rate limits. Null for anything else. */
export function classifyAiError(message: string): { kind: string; severity: "critical" | "warning"; title: string } | null {
  if (/credits|quota|billing|insufficient_quota|payment required/i.test(message)) {
    return { kind: "ai-billing", severity: "critical", title: "The AI provider account is out of credits or quota" };
  }
  if (/invalid[_ ]api[_ ]key|incorrect api key|unauthori[sz]ed|api key not valid|invalid x-api-key|permission denied|\b40[13]\b/i.test(message)) {
    return { kind: "ai-key", severity: "critical", title: "The AI provider rejected the API key" };
  }
  if (/rate limit|too many requests|\b429\b/i.test(message)) {
    return { kind: "ai-rate", severity: "warning", title: "The AI provider is rate limiting requests" };
  }
  return null;
}

/** A background job failed. AI problems and budget stops get their own alerts; anything else is a job failure. */
export async function raiseJobFailure(db: Db, job: { siteId: string; type: string }, message: string) {
  // A budget stop already raised a budget alert.
  if (message.includes("AI budget")) return;
  const [site] = await db.select({ name: schema.sites.name }).from(schema.sites).where(eq(schema.sites.id, job.siteId)).limit(1);
  const siteName = site?.name ?? "A site";
  const label = JOB_LABEL[job.type as keyof typeof JOB_LABEL] ?? job.type;
  const ai = classifyAiError(message);
  if (ai) {
    await raiseAlert(db, { key: ai.kind, kind: ai.kind, severity: ai.severity, title: ai.title, detail: `${siteName}: ${label} failed. ${message}`, siteId: job.siteId });
    return;
  }
  await raiseAlert(db, {
    key: `job:${job.siteId}:${job.type}`,
    kind: "job-failed",
    severity: "warning",
    title: `${siteName}: ${label} failed`,
    detail: message,
    siteId: job.siteId,
  });
}

/** A job of this type finished for this site: its failure alert is no longer current. */
export async function resolveJobFailure(db: Db, job: { siteId: string; type: string }) {
  await resolveAlert(db, `job:${job.siteId}:${job.type}`);
}

/**
 * AI budget alerts for one site, for the weekly and monthly caps: a warning at 80% of a cap,
 * and a critical alert once a cap is used up. Each week or month raises each alert once.
 */
export async function checkBudgetAlerts(db: Db, site: { id: string; name: string; aiMonthlyBudgetUsd: number; aiWeeklyBudgetUsd: number }, now = new Date()) {
  const [week, month] = await Promise.all([weeklyAiSpendUsd(db, site.id, now), monthlyAiSpendUsd(db, site.id, now)]);
  const periods = [
    { period: `week-${Math.floor(now.getTime() / (7 * 24 * 3600_000))}`, label: "weekly", spent: week, cap: site.aiWeeklyBudgetUsd },
    { period: `month-${now.toISOString().slice(0, 7)}`, label: "monthly", spent: month, cap: site.aiMonthlyBudgetUsd },
  ];
  for (const p of periods) {
    const money = `$${p.spent.toFixed(2)} of $${p.cap.toFixed(2)}`;
    if (p.spent >= p.cap) {
      await raiseAlert(db, {
        key: `budget-used:${site.id}:${p.period}`,
        kind: "budget-used",
        severity: "critical",
        title: `${site.name}: the ${p.label} AI budget is used up`,
        detail: `Spent ${money}. Jobs keep running: credits are the limit. This is a cost warning only.`,
        siteId: site.id,
      });
    } else if (p.spent >= 0.8 * p.cap) {
      await raiseAlert(db, {
        key: `budget-80:${site.id}:${p.period}`,
        kind: "budget-80",
        severity: "warning",
        title: `${site.name}: ${Math.round((p.spent / p.cap) * 100)}% of the ${p.label} AI budget is used`,
        detail: `Spent ${money}. Jobs keep running: credits are the limit. This is a cost warning only.`,
        siteId: site.id,
      });
    }
  }
}

/**
 * Health checks for the platform and every site: platform AI key, sites with work stuck for a person,
 * a missing Search Console key, and AI budgets.
 * Runs every 15 minutes from the scheduler.
 */
export async function runHealthChecks(db: Db, now = new Date()) {
  const ai = await loadPlatformAi(db);
  await setAlert(db, !ai?.keys.llmApiKey, {
    key: "platform-ai",
    kind: "ai-missing",
    severity: "critical",
    title: "The platform AI key is not set",
    detail: "No site can run AI jobs until an admin adds the key in AI settings.",
  });

  const sites = await db
    .select({
      id: schema.sites.id,
      name: schema.sites.name,
      config: schema.sites.config,
      secrets: schema.sites.secrets,
      cmsType: schema.sites.cmsType,
      aiMonthlyBudgetUsd: schema.sites.aiMonthlyBudgetUsd,
      aiWeeklyBudgetUsd: schema.sites.aiWeeklyBudgetUsd,
    })
    .from(schema.sites);

  for (const s of sites) {
    const cfg = withDefaults(s.config);
    const secrets = decryptSecrets(s.secrets);
    const [nh] = await db
      .select({ n: count() })
      .from(schema.tickets)
      .where(and(eq(schema.tickets.siteId, s.id), eq(schema.tickets.status, "needs_human")));
    const needsHuman = Number(nh?.n ?? 0);
    await setAlert(db, needsHuman > 0, {
      key: `needs-human:${s.id}`,
      kind: "site-needs-human",
      severity: "warning",
      title: `${s.name}: ${needsHuman} ticket${needsHuman === 1 ? "" : "s"} need a human`,
      detail: "The writer could not finish them after its retries. Open them on the ticket board and read the QA notes.",
      siteId: s.id,
    });

    const [ind] = await db
      .select({ n: count() })
      .from(schema.indexingChecks)
      .where(and(eq(schema.indexingChecks.siteId, s.id), eq(schema.indexingChecks.category, "technical"), isNull(schema.indexingChecks.handedOffAt)));
    const technical = Number(ind?.n ?? 0);
    await setAlert(db, technical > 0, {
      key: `indexing-technical:${s.id}`,
      kind: "site-indexing",
      severity: "warning",
      title: `${s.name}: ${technical} page${technical === 1 ? "" : "s"} with technical indexing problems`,
      detail: "Google cannot index these pages because of a technical problem. Send them to developers from the Indexing page.",
      siteId: s.id,
    });



    await setAlert(db, Boolean(cfg.gsc.property && !googleCredential(secrets)), {
      key: `gsc-key:${s.id}`,
      kind: "site-gsc",
      severity: "warning",
      title: `${s.name}: Search Console is set up, but its key is missing`,
      detail: "Upload the service account key in Settings > Search Console.",
      siteId: s.id,
    });

    await checkBudgetAlerts(db, s, now);
  }
}

/** Saves a test alert, so the admins can check that the email arrives. */
export async function raiseTestAlert(db: Db) {
  await raiseAlert(db, {
    key: `test:${Date.now()}`,
    kind: "test",
    severity: "warning",
    title: "Test alert: email delivery works",
    detail: "This alert was sent from the Alerts page. Dismiss it when you have seen the email.",
  });
}
