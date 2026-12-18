import "server-only";
import { desc, eq, inArray, sql, count } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";
import { SEQUENCE } from "./sequence";

// Numbers for the admin page. "Opened" and "clicked" count sends with at least one hit. The open rate also
// includes mail apps that load images by themselves, so read it as an upper bound.

export type StepStats = {
  key: string;
  day: number;
  subject: string;
  kind: string;
  sent: number;
  pending: number;
  failed: number;
  held: number;
  opens: number;
  opened: number;
  openRate: number | null;
  clicks: number;
  clicked: number;
  clickRate: number | null;
};

export type RecentSend = {
  id: string;
  email: string;
  step: string;
  status: string;
  transport: string | null;
  dueAt: Date;
  sentAt: Date | null;
  error: string | null;
  opens: number;
  clicks: number;
};

const toNum = (v: unknown) => Number(v ?? 0);
const rate = (part: number, whole: number) => (whole > 0 ? part / whole : null);

export async function lifecycleStats(db: Db) {
  const rows = await db.execute<Record<string, unknown>>(sql`
    SELECT s.step AS step,
      COUNT(*) FILTER (WHERE s.status = 'sent')::int AS sent,
      COUNT(*) FILTER (WHERE s.status IN ('pending', 'sending'))::int AS pending,
      COUNT(*) FILTER (WHERE s.status = 'failed')::int AS failed,
      COUNT(*) FILTER (WHERE s.status IN ('skipped', 'suppressed'))::int AS held,
      COUNT(*) FILTER (WHERE s.status = 'sent' AND o.n > 0)::int AS opened,
      COUNT(*) FILTER (WHERE s.status = 'sent' AND c.n > 0)::int AS clicked,
      COALESCE(SUM(o.n) FILTER (WHERE s.status = 'sent'), 0)::int AS opens,
      COALESCE(SUM(c.n) FILTER (WHERE s.status = 'sent'), 0)::int AS clicks
    FROM email_sends s
    LEFT JOIN (SELECT send_id, COUNT(*) AS n FROM email_events WHERE type = 'open' GROUP BY send_id) o ON o.send_id = s.id
    LEFT JOIN (SELECT send_id, COUNT(*) AS n FROM email_events WHERE type = 'click' GROUP BY send_id) c ON c.send_id = s.id
    GROUP BY s.step`);
  const list = (Array.isArray(rows) ? rows : (rows as unknown as { rows: Record<string, unknown>[] }).rows) as Record<string, unknown>[];
  const byStep = new Map(list.map((r) => [String(r.step), r]));

  const steps: StepStats[] = SEQUENCE.map((e) => {
    const r = byStep.get(e.key) ?? {};
    const sent = toNum(r.sent);
    const opened = toNum(r.opened);
    const clicked = toNum(r.clicked);
    return {
      key: e.key,
      day: e.day,
      subject: e.subject,
      kind: e.kind,
      sent,
      pending: toNum(r.pending),
      failed: toNum(r.failed),
      held: toNum(r.held),
      opens: toNum(r.opens),
      opened,
      openRate: rate(opened, sent),
      clicks: toNum(r.clicks),
      clicked,
      clickRate: rate(clicked, sent),
    };
  });

  const sum = (k: keyof StepStats) => steps.reduce((t, s) => t + (s[k] as number), 0);
  const totalSent = sum("sent");
  const totals = {
    enrolledAccounts: 0,
    sent: totalSent,
    pending: sum("pending"),
    failed: sum("failed"),
    held: sum("held"),
    opens: sum("opens"),
    opened: sum("opened"),
    openRate: rate(sum("opened"), totalSent),
    clicks: sum("clicks"),
    clicked: sum("clicked"),
    clickRate: rate(sum("clicked"), totalSent),
  };
  const [enrolled] = await db
    .select({ n: sql<number>`COUNT(DISTINCT ${schema.emailSends.userId})::int` })
    .from(schema.emailSends);
  totals.enrolledAccounts = toNum(enrolled?.n);

  const recentRows = await db
    .select({
      id: schema.emailSends.id,
      email: schema.users.email,
      step: schema.emailSends.step,
      status: schema.emailSends.status,
      transport: schema.emailSends.transport,
      dueAt: schema.emailSends.dueAt,
      sentAt: schema.emailSends.sentAt,
      error: schema.emailSends.error,
    })
    .from(schema.emailSends)
    .innerJoin(schema.users, eq(schema.users.id, schema.emailSends.userId))
    .orderBy(desc(sql`coalesce(${schema.emailSends.sentAt}, ${schema.emailSends.dueAt})`))
    .limit(100);

  const ids = recentRows.map((r) => r.id);
  const hits = ids.length
    ? await db
        .select({ sendId: schema.emailEvents.sendId, type: schema.emailEvents.type, n: count() })
        .from(schema.emailEvents)
        .where(inArray(schema.emailEvents.sendId, ids))
        .groupBy(schema.emailEvents.sendId, schema.emailEvents.type)
    : [];
  const hitMap = new Map<string, { opens: number; clicks: number }>();
  for (const h of hits) {
    const cur = hitMap.get(h.sendId) ?? { opens: 0, clicks: 0 };
    if (h.type === "open") cur.opens += toNum(h.n);
    else cur.clicks += toNum(h.n);
    hitMap.set(h.sendId, cur);
  }

  const recent: RecentSend[] = recentRows.map((r) => ({
    ...r,
    opens: hitMap.get(r.id)?.opens ?? 0,
    clicks: hitMap.get(r.id)?.clicks ?? 0,
  }));

  return { totals, steps, recent };
}
