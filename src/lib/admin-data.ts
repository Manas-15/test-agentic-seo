import "server-only";
import { and, asc, count, desc, eq, gte, ilike, inArray, max, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { Db } from "@/db";
import { schema } from "@/db";
import type { WaitlistStatus } from "@/db/schema";
import { aiCostUsd, chatgptSearchCostUsd } from "@/lib/ai-prices";
import { withDefaults } from "@/lib/site-config";

// Platform-wide numbers for the admin panel. Read-only.

const u = schema.usageEvents;

/** First day of the current month (UTC). Usage is counted from here. */
export function monthStart(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}


const num = (col: AnyPgColumn) => sql<number>`coalesce(sum(${col}), 0)`.mapWith(Number);

/** AI usage since a date, grouped by one column and by model (cost needs the model's price). */
async function aiGroups(db: Db, since: Date, by: AnyPgColumn, where?: SQL) {
  const rows = await db
    .select({
      key: by,
      model: u.model,
      calls: count(),
      input: num(u.inputTokens),
      output: num(u.outputTokens),
      cacheRead: num(u.cacheReadTokens),
      cacheWrite: num(u.cacheWriteTokens),
    })
    .from(u)
    .where(and(eq(u.kind, "ai"), gte(u.createdAt, since), where))
    .groupBy(by, u.model);
  const map = new Map<string, { calls: number; cost: number; input: number; output: number }>();
  for (const r of rows) {
    const key = String(r.key ?? "");
    const cur = map.get(key) ?? { calls: 0, cost: 0, input: 0, output: 0 };
    cur.calls += Number(r.calls);
    cur.input += r.input;
    cur.output += r.output;
    cur.cost += aiCostUsd(r.model, { inputTokens: r.input, outputTokens: r.output, cacheReadTokens: r.cacheRead, cacheWriteTokens: r.cacheWrite });
    map.set(key, cur);
  }
  return map;
}

export async function adminOverview(db: Db) {
  const since = monthStart();
  const [users] = await db.select({ n: count() }).from(schema.users);
  const [sites] = await db.select({ n: count() }).from(schema.sites);
  const byModel = await aiGroups(db, since, u.model);
  let spend = 0;
  let calls = 0;
  for (const g of byModel.values()) {
    spend += g.cost;
    calls += g.calls;
  }
  spend += await chatgptSearchCostUsd(db, since);

  const week = new Date(Date.now() - 7 * 86400_000);
  const scalar = async (q: Promise<{ n: number | string }[]>) => Number((await q)[0]?.n ?? 0);
  const [plans, newUsers, disabled, openTickets, waiting, openAlerts, articles, failedJobs, runningJobs, recentUsers] = await Promise.all([
    db.select({ plan: schema.users.plan, n: count() }).from(schema.users).groupBy(schema.users.plan),
    scalar(db.select({ n: count() }).from(schema.users).where(gte(schema.users.createdAt, week))),
    scalar(db.select({ n: count() }).from(schema.users).where(eq(schema.users.disabled, true))),
    scalar(db.select({ n: count() }).from(schema.supportTickets).where(sql`${schema.supportTickets.status} <> 'closed'`)),
    scalar(db.select({ n: count() }).from(schema.waitlistEntries).where(eq(schema.waitlistEntries.status, "waiting"))),
    scalar(db.select({ n: count() }).from(schema.adminAlerts).where(sql`${schema.adminAlerts.resolvedAt} is null`)),
    scalar(db.select({ n: count() }).from(schema.articles)),
    scalar(db.select({ n: count() }).from(schema.jobs).where(and(eq(schema.jobs.status, "failed"), gte(schema.jobs.createdAt, week)))),
    scalar(db.select({ n: count() }).from(schema.jobs).where(sql`${schema.jobs.status} in ('queued', 'running')`)),
    db
      .select({ id: schema.users.id, email: schema.users.email, plan: schema.users.plan, createdAt: schema.users.createdAt })
      .from(schema.users)
      .orderBy(desc(schema.users.createdAt))
      .limit(5),
  ]);
  const planCounts: Record<string, number> = {};
  for (const r of plans) planCounts[r.plan] = Number(r.n);
  return {
    users: Number(users?.n ?? 0),
    sites: Number(sites?.n ?? 0),
    spend,
    calls,
    since,
    planCounts,
    newUsers,
    disabled,
    openTickets,
    waiting,
    openAlerts,
    articles,
    failedJobs,
    runningJobs,
    recentUsers,
  };
}

export const USERS_PAGE_SIZE = 25;

const USER_COLUMNS = {
  id: schema.users.id,
  email: schema.users.email,
  name: schema.users.name,
  createdAt: schema.users.createdAt,
  disabled: schema.users.disabled,
  plan: schema.users.plan,
  credits: schema.users.credits,
  creditsExpireAt: schema.users.creditsExpireAt,
  subscriptionStatus: schema.users.subscriptionStatus,
  signupMethod: schema.users.signupMethod,
  signupDevice: schema.users.signupDevice,
  signupBrowser: schema.users.signupBrowser,
  signupOs: schema.users.signupOs,
  signupCountry: schema.users.signupCountry,
  signupRegion: schema.users.signupRegion,
  signupCity: schema.users.signupCity,
  siteLimitOverride: schema.users.siteLimitOverride,
  webSearchOverride: schema.users.webSearchOverride,
};

/** Adds site count, last login and credits used this month to each account. Stats are limited to the given ids. */
async function withUserStats<T extends { id: string }>(db: Db, users: T[]) {
  if (users.length === 0) return [];
  const ids = users.map((x) => x.id);
  const siteCounts = await db.select({ ownerId: schema.sites.ownerId, n: count() }).from(schema.sites).where(inArray(schema.sites.ownerId, ids)).groupBy(schema.sites.ownerId);
  const lastLogin = await db
    .select({ userId: schema.sessions.userId, at: max(schema.sessions.createdAt) })
    .from(schema.sessions)
    .where(inArray(schema.sessions.userId, ids))
    .groupBy(schema.sessions.userId);
  // Credits each account used this month (spends minus refunds).
  const used = await db
    .select({ userId: schema.creditTransactions.userId, spent: sql<number>`coalesce(sum(-${schema.creditTransactions.delta}), 0)`.mapWith(Number) })
    .from(schema.creditTransactions)
    .where(and(sql`${schema.creditTransactions.kind} in ('spend', 'refund')`, gte(schema.creditTransactions.createdAt, monthStart()), inArray(schema.creditTransactions.userId, ids)))
    .groupBy(schema.creditTransactions.userId);
  const sitesBy = new Map(siteCounts.map((r) => [r.ownerId, Number(r.n)]));
  const loginBy = new Map(lastLogin.map((r) => [r.userId, r.at]));
  const usedBy = new Map(used.map((r) => [r.userId, r.spent]));
  return users.map((x) => ({ ...x, sites: sitesBy.get(x.id) ?? 0, lastLogin: loginBy.get(x.id) ?? null, creditsUsedThisMonth: usedBy.get(x.id) ?? 0 }));
}

/** Every account, newest first. */
export async function adminUsers(db: Db) {
  const users = await db.select(USER_COLUMNS).from(schema.users).orderBy(desc(schema.users.createdAt));
  return withUserStats(db, users);
}

/** One page of accounts, newest first, optionally only those whose email contains `q` (case ignored). */
export type UserSort = { by: "created" | "account"; dir: "asc" | "desc" };

export async function adminUsersPage(db: Db, { q, page, pageSize = USERS_PAGE_SIZE, sort = { by: "created", dir: "desc" } }: { q: string; page: number; pageSize?: number; sort?: UserSort }) {
  const term = q.trim();
  // Escape LIKE wildcards so a search for "a_b" matches that text, not any character in place of "_".
  const where = term ? ilike(schema.users.email, `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`) : undefined;
  const [{ total }] = await db.select({ total: count() }).from(schema.users).where(where);
  const totalCount = Number(total);
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pageCount);
  const dir = sort.dir === "asc" ? asc : desc;
  const order = sort.by === "account" ? dir(schema.users.email) : dir(schema.users.createdAt);
  const users = await db
    .select(USER_COLUMNS)
    .from(schema.users)
    .where(where)
    .orderBy(order)
    .limit(pageSize)
    .offset((current - 1) * pageSize);
  return { rows: await withUserStats(db, users), total: totalCount, page: current, pageCount };
}

export const SITES_PAGE_SIZE = 25;

export type SiteRow = Awaited<ReturnType<typeof adminSites>>[number];
export type SiteSort = { by: "created" | "site" | "owner" | "pages" | "score" | "calls" | "spend" | "research"; dir: "asc" | "desc" };

function siteSortValue(s: SiteRow, by: SiteSort["by"]): string | number | null {
  switch (by) {
    case "created":
      return new Date(s.createdAt).getTime();
    case "site":
      return s.name.toLowerCase();
    case "owner":
      return s.ownerEmail.toLowerCase();
    case "pages":
      return s.pages;
    case "score":
      return s.avgScore;
    case "calls":
      return s.aiCalls;
    case "spend":
      return s.aiSpend;
    case "research":
      return s.lastResearchAt ? new Date(s.lastResearchAt).getTime() : null;
  }
}

/** One page of sites, filtered by site name, URL or owner email, sorted as asked. Empty values always sort last. */
export async function adminSitesPage(db: Db, { q, page, pageSize = SITES_PAGE_SIZE, sort = { by: "created", dir: "desc" } }: { q: string; page: number; pageSize?: number; sort?: SiteSort }) {
  const term = q.trim().toLowerCase();
  const all = await adminSites(db);
  const matches = term ? all.filter((s) => s.name.toLowerCase().includes(term) || s.siteUrl.toLowerCase().includes(term) || s.ownerEmail.toLowerCase().includes(term)) : all;
  const sorted = [...matches].sort((a, b) => {
    const x = siteSortValue(a, sort.by);
    const y = siteSortValue(b, sort.by);
    if (x === y) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    const c = typeof x === "string" && typeof y === "string" ? x.localeCompare(y) : Number(x) - Number(y);
    return sort.dir === "asc" ? c : -c;
  });
  const total = sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pageCount);
  return { rows: sorted.slice((current - 1) * pageSize, current * pageSize), total, page: current, pageCount };
}

export const WAITLIST_PAGE_SIZE = 25;
export type WaitlistSort = { by: "joined" | "person" | "status"; dir: "asc" | "desc" };

/** One page of the waitlist, optionally filtered by status, searched by email, name or note, and sorted. */
export async function adminWaitlistPage(db: Db, { q, status, page, pageSize = WAITLIST_PAGE_SIZE, sort = { by: "joined", dir: "desc" } }: { q: string; status: WaitlistStatus | null; page: number; pageSize?: number; sort?: WaitlistSort }) {
  const term = q.trim();
  const w = schema.waitlistEntries;
  const conditions: SQL[] = [];
  if (status) conditions.push(eq(w.status, status));
  if (term) {
    const pattern = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conditions.push(or(ilike(w.email, pattern), ilike(w.name, pattern), ilike(w.note, pattern))!);
  }
  const where = conditions.length ? and(...conditions) : undefined;
  const [{ total }] = await db.select({ total: count() }).from(w).where(where);
  const totalCount = Number(total);
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pageCount);
  const dir = sort.dir === "asc" ? asc : desc;
  const order = sort.by === "person" ? dir(w.email) : sort.by === "status" ? dir(w.status) : dir(w.createdAt);
  const rows = await db.select().from(w).where(where).orderBy(order).limit(pageSize).offset((current - 1) * pageSize);
  return { rows, total: totalCount, page: current, pageCount };
}

export async function adminSites(db: Db) {
  const since = monthStart();
  const sites = await db
    .select({
      id: schema.sites.id,
      name: schema.sites.name,
      siteUrl: schema.sites.siteUrl,
      cmsType: schema.sites.cmsType,
      createdAt: schema.sites.createdAt,
      lastResearchAt: schema.sites.lastResearchAt,
      config: schema.sites.config,
      ownerEmail: schema.users.email,
      ownerPlan: schema.users.plan,
      ownerCredits: schema.users.credits,
      ownerCreditsExpireAt: schema.users.creditsExpireAt,
    })
    .from(schema.sites)
    .innerJoin(schema.users, eq(schema.users.id, schema.sites.ownerId))
    .orderBy(desc(schema.sites.createdAt));
  const spend = await aiGroups(db, since, u.siteId);
  // Credits each site used this month (spends minus refunds), from the credit ledger.
  const creditsUsed = await db
    .select({ siteId: schema.creditTransactions.siteId, spent: sql<number>`coalesce(sum(-${schema.creditTransactions.delta}), 0)`.mapWith(Number) })
    .from(schema.creditTransactions)
    .where(and(sql`${schema.creditTransactions.kind} in ('spend', 'refund')`, sql`${schema.creditTransactions.siteId} is not null`, gte(schema.creditTransactions.createdAt, since)))
    .groupBy(schema.creditTransactions.siteId);
  const usedBySite = new Map(creditsUsed.map((r) => [r.siteId, r.spent]));
  // Site details from the page inventory: how many pages, how many audited, the average on-page score, articles reviewed by the AI.
  const pageStats = await db
    .select({
      siteId: schema.pages.siteId,
      pages: count(),
      audited: sql<number>`count(${schema.pages.seoScore})`.mapWith(Number),
      avgScore: sql<number | null>`avg(${schema.pages.seoScore})`.mapWith((v) => (v == null ? null : Math.round(Number(v)))),
      reviewed: sql<number>`count(${schema.pages.contentScore})`.mapWith(Number),
      lastAuditAt: max(schema.pages.auditedAt),
    })
    .from(schema.pages)
    .groupBy(schema.pages.siteId);
  const stats = new Map(pageStats.map((r) => [r.siteId, r]));
  return sites.map(({ config, ...s }) => {
    const st = stats.get(s.id);
    return {
      ...s,
      platform: withDefaults(config).platform,
      creditsUsedThisMonth: usedBySite.get(s.id) ?? 0,
      pages: Number(st?.pages ?? 0),
      audited: st?.audited ?? 0,
      avgScore: st?.avgScore ?? null,
      reviewed: st?.reviewed ?? 0,
      lastAuditAt: st?.lastAuditAt ?? null,
      aiSpend: spend.get(s.id)?.cost ?? 0,
      aiCalls: spend.get(s.id)?.calls ?? 0,
    };
  });
}

export async function adminUsage(db: Db) {
  const since = monthStart();
  const byModel = await aiGroups(db, since, u.model);
  const byTask = await aiGroups(db, since, u.task);
  const external = await db
    .select({ kind: u.kind, units: num(u.units) })
    .from(u)
    .where(and(sql`${u.kind} <> 'ai'`, gte(u.createdAt, since)))
    .groupBy(u.kind);
  return {
    since,
    byModel: [...byModel.entries()].map(([model, g]) => ({ model: model || "(none)", ...g })).sort((a, b) => b.cost - a.cost),
    byTask: [...byTask.entries()].map(([task, g]) => ({ task: task || "(none)", ...g })).sort((a, b) => b.cost - a.cost),
    external: external.map((r) => ({ kind: r.kind, units: Number(r.units) })).sort((a, b) => b.units - a.units),
  };
}

/** One account's AI usage (all time and this month), by job, model and site, plus its credit history. */
export async function adminUserDetail(db: Db, userId: string) {
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!user) return null;
  const since = monthStart();
  const mnum = (col: AnyPgColumn) => sql<number>`coalesce(sum(${col}) filter (where ${u.createdAt} >= ${since.toISOString()}::timestamptz), 0)`.mapWith(Number);
  const rows = await db
    .select({
      siteId: u.siteId,
      siteName: schema.sites.name,
      task: u.task,
      kind: u.kind,
      model: u.model,
      mCalls: sql<number>`count(*) filter (where ${u.createdAt} >= ${since.toISOString()}::timestamptz)`.mapWith(Number),
      mInput: mnum(u.inputTokens),
      mOutput: mnum(u.outputTokens),
      mCacheRead: mnum(u.cacheReadTokens),
      mCacheWrite: mnum(u.cacheWriteTokens),
      calls: count(),
      units: num(u.units),
      input: num(u.inputTokens),
      output: num(u.outputTokens),
      cacheRead: num(u.cacheReadTokens),
      cacheWrite: num(u.cacheWriteTokens),
    })
    .from(u)
    .innerJoin(schema.sites, eq(schema.sites.id, u.siteId))
    .where(eq(schema.sites.ownerId, userId))
    .groupBy(u.siteId, schema.sites.name, u.task, u.kind, u.model);
  type G = { calls: number; cost: number; input: number; output: number };
  const blank = (): G => ({ calls: 0, cost: 0, input: 0, output: 0 });
  const total = blank();
  const monthTotal = blank();
  const byTask = new Map<string, G>();
  const byModel = new Map<string, G>();
  const bySite = new Map<string, G & { name: string }>();
  const external = new Map<string, number>();
  const add = (g: G, r: (typeof rows)[number], cost: number) => {
    g.calls += Number(r.calls);
    g.input += r.input;
    g.output += r.output;
    g.cost += cost;
  };
  for (const r of rows) {
    if (r.kind !== "ai") {
      external.set(r.kind, (external.get(r.kind) ?? 0) + r.units);
      continue;
    }
    const cost = aiCostUsd(r.model, { inputTokens: r.input, outputTokens: r.output, cacheReadTokens: r.cacheRead, cacheWriteTokens: r.cacheWrite });
    add(total, r, cost);
    monthTotal.calls += r.mCalls;
    monthTotal.input += r.mInput;
    monthTotal.output += r.mOutput;
    monthTotal.cost += aiCostUsd(r.model, { inputTokens: r.mInput, outputTokens: r.mOutput, cacheReadTokens: r.mCacheRead, cacheWriteTokens: r.mCacheWrite });
    add(byTask.get(r.task) ?? byTask.set(r.task, blank()).get(r.task)!, r, cost);
    add(byModel.get(r.model) ?? byModel.set(r.model, blank()).get(r.model)!, r, cost);
    add(bySite.get(r.siteId) ?? bySite.set(r.siteId, { ...blank(), name: r.siteName }).get(r.siteId)!, r, cost);
  }
  const credits = await db
    .select()
    .from(schema.creditTransactions)
    .where(eq(schema.creditTransactions.userId, userId))
    .orderBy(desc(schema.creditTransactions.createdAt))
    .limit(30);
  const byCost = <T extends G>(m: Map<string, T>) => [...m.entries()].map(([key, g]) => ({ key: key || "(none)", ...g })).sort((a, b) => b.cost - a.cost);
  return {
    user,
    total,
    monthTotal,
    byTask: byTask.size ? byCost(byTask) : [],
    byModel: byCost(byModel),
    bySite: byCost(bySite),
    external: [...external.entries()].map(([kind, units]) => ({ kind, units })).sort((a, b) => b.units - a.units),
    credits,
  };
}
