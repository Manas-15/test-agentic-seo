import "server-only";
import { desc, eq, inArray, sql, count } from "drizzle-orm";
import type { Db } from "@/db";
import { schema } from "@/db";

// Numbers for the admin page. Same rules as the onboarding stats: "opened" and "clicked" count sends with at least one hit.

export type DigestTotals = {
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
  /** Accounts that got at least one digest. */
  accounts: number;
};

export type RecentDigest = {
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

export async function digestStats(db: Db) {
  const result = await db.execute<Record<string, unknown>>(sql`
    SELECT
      COUNT(*) FILTER (WHERE s.status = 'sent')::int AS sent,
      COUNT(*) FILTER (WHERE s.status IN ('pending', 'sending'))::int AS pending,
      COUNT(*) FILTER (WHERE s.status = 'failed')::int AS failed,
      COUNT(*) FILTER (WHERE s.status IN ('skipped', 'suppressed'))::int AS held,
      COUNT(*) FILTER (WHERE s.status = 'sent' AND o.n > 0)::int AS opened,
      COUNT(*) FILTER (WHERE s.status = 'sent' AND c.n > 0)::int AS clicked,
      COALESCE(SUM(o.n) FILTER (WHERE s.status = 'sent'), 0)::int AS opens,
      COALESCE(SUM(c.n) FILTER (WHERE s.status = 'sent'), 0)::int AS clicks,
      COUNT(DISTINCT s.user_id) FILTER (WHERE s.status = 'sent')::int AS accounts
    FROM email_sends s
    LEFT JOIN (SELECT send_id, COUNT(*) AS n FROM email_events WHERE type = 'open' GROUP BY send_id) o ON o.send_id = s.id
    LEFT JOIN (SELECT send_id, COUNT(*) AS n FROM email_events WHERE type = 'click' GROUP BY send_id) c ON c.send_id = s.id
    WHERE s.kind = 'digest'`);
  const rows = (Array.isArray(result) ? result : (result as unknown as { rows: Record<string, unknown>[] }).rows) as Record<string, unknown>[];
  const r = rows[0] ?? {};
  const sent = toNum(r.sent);
  const totals: DigestTotals = {
    sent,
    pending: toNum(r.pending),
    failed: toNum(r.failed),
    held: toNum(r.held),
    opens: toNum(r.opens),
    opened: toNum(r.opened),
    openRate: rate(toNum(r.opened), sent),
    clicks: toNum(r.clicks),
    clicked: toNum(r.clicked),
    clickRate: rate(toNum(r.clicked), sent),
    accounts: toNum(r.accounts),
  };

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
    .where(eq(schema.emailSends.kind, "digest"))
    .orderBy(desc(schema.emailSends.dueAt))
    .limit(50);

  const ids = recentRows.map((x) => x.id);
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

  const recent: RecentDigest[] = recentRows.map((x) => ({
    ...x,
    opens: hitMap.get(x.id)?.opens ?? 0,
    clicks: hitMap.get(x.id)?.clicks ?? 0,
  }));
  return { totals, recent };
}
