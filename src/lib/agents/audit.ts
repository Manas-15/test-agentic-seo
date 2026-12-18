import { isBlogTicket } from "@/lib/blog-scope";
import { googleCredential } from "@/lib/integrations/google-credential";
import "server-only";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { schema } from "@/db";
import type { TicketType } from "@/db/schema";
import { gscQuery, isoDate, type GscRow } from "@/lib/integrations/gsc";
import { urlPath } from "@/lib/integrations/sitemap";
import { AUDIT_SYSTEM } from "./prompts";
import { businessBrief, nextTicketNumber, type AgentContext } from "./context";
import { hasGsc, syncConversions, syncInventory } from "./inventory";
import { existingWork, normalizeKeyword } from "./research";
import { writeBrief } from "./brief";
import { batchStore } from "./batch";
import { noNewSearchData } from "./skip";

const FindingSchema = z.object({
  url: z.string(),
  keyword: z.string(),
  secondaryKeywords: z.array(z.string()).default([]),
  kind: z.string(),
  metrics: z.string().default(""),
  cause: z.string().default(""),
  action: z.enum(["refresh", "snippet", "internal_links", "technical", "watch"]),
  title: z.string(),
  priority: z.number().int().min(1).max(3).default(2),
  confidence: z.string().default("medium"),
  reason: z.string().default(""),
  alreadyTracked: z.boolean().default(false),
});
const AuditSchema = z.object({
  summary: z.array(z.string()).default([]),
  findings: z.array(FindingSchema),
  dataGaps: z.array(z.string()).default([]),
});

type Agg = { clicks: number; impressions: number; posWeighted: number };

function aggregate(rows: GscRow[]) {
  const pages = new Map<string, Agg>();
  const queries = new Map<string, Map<string, GscRow>>();
  for (const r of rows) {
    const [query, page] = r.keys;
    const a = pages.get(page) ?? { clicks: 0, impressions: 0, posWeighted: 0 };
    a.clicks += r.clicks;
    a.impressions += r.impressions;
    a.posWeighted += r.position * r.impressions;
    pages.set(page, a);
    const q = queries.get(page) ?? new Map();
    q.set(query, r);
    queries.set(page, q);
  }
  return { pages, queries };
}

const pos = (a?: Agg) => (a && a.impressions ? a.posWeighted / a.impressions : null);
const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : null);

/** Step 6: weekly performance audit. Output is tickets that improve existing content. */
export async function runAudit(ctx: AgentContext) {
  const { db, site, config } = ctx;
  if (await noNewSearchData(ctx, site.lastAuditAt)) {
    ctx.log("No new Search Console data since the last audit. Skipped to save AI usage.");
    return { created: [] as number[], findings: 0, skipped: true };
  }
  await syncInventory(ctx).catch((e) => ctx.log(`Inventory sync failed: ${(e as Error).message}`));
  await syncConversions(ctx).catch((e) => ctx.log(`Conversion sync failed: ${(e as Error).message}`));

  if (!hasGsc(ctx)) throw new Error("The audit needs Search Console. Connect it in Settings > Search Console.");

  ctx.log("Reading Search Console: last 28 days and the 28 days before");
  const opts = { dimensions: ["query", "page"] as ("query" | "page")[], rowLimit: 10000 };
  ctx.track("search_console", "google", 2, "current and previous 28 days");
  const [cur, prev] = await Promise.all([
    gscQuery(googleCredential(ctx.secrets)!, config.gsc.property, { ...opts, startDate: isoDate(30), endDate: isoDate(3) }),
    gscQuery(googleCredential(ctx.secrets)!, config.gsc.property, { ...opts, startDate: isoDate(58), endDate: isoDate(31) }),
  ]);
  const c = aggregate(cur);
  const p = aggregate(prev);

  const inventory = await db.select().from(schema.pages).where(eq(schema.pages.siteId, site.id));
  const conv = new Map(inventory.map((i) => [i.path, i]));

  // Deterministic movement detection (defaults from the audit skill).
  const lines: string[] = [];
  for (const [page, a] of c.pages) {
    const b = p.pages.get(page);
    const posNow = pos(a);
    const posPrev = pos(b);
    const ctr = a.impressions ? a.clicks / a.impressions : 0;
    const flags: string[] = [];
    if (posNow && posNow >= 11 && posNow <= 30 && a.impressions >= 100) flags.push("page-2");
    if (a.impressions > 200 && ctr < 0.01) flags.push(a.impressions > 1000 ? "severe-low-ctr" : "low-ctr");
    if (b && b.clicks >= 10 && a.clicks < b.clicks * 0.75) flags.push("clicks-drop");
    if (posNow && posPrev && posNow - posPrev >= 5 && a.impressions >= 50) flags.push("position-drop");
    if (posNow && posPrev && posPrev - posNow >= 5 && a.impressions >= 50) flags.push("rising");
    if (ctr > 0.03 && a.impressions < 400) flags.push("scaling");
    const prevQueries = p.queries.get(page);
    const newQ = [...(c.queries.get(page)?.values() ?? [])].filter((r) => !prevQueries?.has(r.keys[0]) && r.impressions >= 30);
    if (newQ.length) flags.push("new-queries");
    const inv = conv.get(urlPath(page));
    if (inv && inv.conversions > 0) flags.push("converts");
    if (!flags.length || (flags.length === 1 && flags[0] === "converts")) continue;

    const topQ = [...(c.queries.get(page)?.values() ?? [])]
      .sort((x, y) => y.impressions - x.impressions)
      .slice(0, 6)
      .map((r) => `"${r.keys[0]}" ${r.impressions}imp pos ${r.position.toFixed(1)}`)
      .join("; ");
    lines.push(
      `${page} | ${flags.join(",")} | clicks ${a.clicks} (prev ${b?.clicks ?? 0}, ${pct(a.clicks, b?.clicks ?? 0) ?? "n/a"}%) | impr ${a.impressions} (prev ${b?.impressions ?? 0}) | ctr ${(ctr * 100).toFixed(1)}% | pos ${posNow?.toFixed(1)} (prev ${posPrev?.toFixed(1) ?? "-"}) | conversions ${inv?.conversions ?? 0} | top queries: ${topQ}${newQ.length ? ` | new: ${newQ.slice(0, 4).map((r) => r.keys[0]).join("; ")}` : ""}`,
    );
  }
  lines.sort((x, y) => Number(y.includes("converts")) - Number(x.includes("converts")));
  ctx.log(`${lines.length} pages show meaningful movement`);

  const work = await existingWork(ctx);
  const prompt = [
    await businessBrief(ctx, ["business", "research"]),
    `# Pages with movement (current 28 days vs previous 28 days)\npage | flags | metrics\n${lines.slice(0, 120).join("\n") || "(no meaningful movement)"}`,
    `# Open and recent tickets (do not duplicate)\n${work.map((w) => `#${w.number} [${w.status}] ${w.type}: "${w.keyword}" ${w.targetUrl ?? ""}`).join("\n") || "(none)"}`,
    `Return JSON: {"summary": [3-6 bullets that matter], "findings": [{"url" (full URL), "keyword" (main query cluster), "secondaryKeywords", "kind" (drop|page-2|low-ctr|rising|new-queries|cannibalization|scaling), "metrics", "cause", "action" (refresh|snippet|internal_links|technical|watch), "title" (short ticket title), "priority" (1-3, conversion pages first), "confidence", "reason", "alreadyTracked"}], "dataGaps": []}. Max ${config.schedule.auditTicketsMax * 2} findings.`,
  ].join("\n\n");

  ctx.log(`Diagnosing with ${ctx.llm("research").label}`);
  const result = await ctx.llm("research").batchJson("audit", { system: AUDIT_SYSTEM, prompt, maxTokens: 48000, effort: "medium" }, AuditSchema, batchStore(ctx));

  const takenUrls = new Set(work.filter((w) => w.targetUrl).map((w) => w.targetUrl!.replace(/\/+$/, "")));
  const takenKw = new Set(work.map((w) => normalizeKeyword(w.keyword)));
  const actionable = result.findings
    .filter((f) => f.action !== "watch" && !f.alreadyTracked)
    .filter((f) => !takenUrls.has(f.url.replace(/\/+$/, "")) && !takenKw.has(normalizeKeyword(f.keyword)))
    .sort((a, b) => a.priority - b.priority)
    .slice(0, config.schedule.auditTicketsMax);

  const created: number[] = [];
  for (const f of actionable) {
    // Phase 1: audit tickets only for blog articles.
    if (!isBlogTicket(f.action, f.url)) continue;
    const type: TicketType = f.action === "refresh" ? "refresh" : f.action === "technical" ? "technical" : (f.action as TicketType);
    let brief = `## Technical issue\n${f.cause}\n\n## Evidence\n${f.metrics}\n\n## Why it matters\n${f.reason}`;
    if (type !== "technical") {
      ctx.log(`Writing improvement brief for ${f.url}`);
      brief = (
        await writeBrief(ctx, {
          type,
          title: f.title,
          keyword: f.keyword,
          secondaryKeywords: f.secondaryKeywords,
          intent: "",
          targetUrl: f.url,
          proposedSlug: null,
          evidence: `${f.kind}: ${f.metrics}. Likely cause: ${f.cause}`,
          reason: f.reason,
        })
      ).brief;
    }
    const number = await nextTicketNumber(db, site.id);
    await db.insert(schema.tickets).values({
      siteId: site.id,
      number,
      type,
      source: "audit",
      // Technical work needs a human; content work goes to the writer.
      status: type === "technical" ? "needs_human" : "todo",
      priority: f.priority,
      title: f.title,
      keyword: f.keyword,
      secondaryKeywords: f.secondaryKeywords,
      intent: f.kind,
      targetUrl: f.url,
      evidence: { kind: f.kind, metrics: f.metrics, cause: f.cause, reason: f.reason, confidence: f.confidence },
      brief,
    });
    takenUrls.add(f.url.replace(/\/+$/, ""));
    created.push(number);
  }

  const summary = [...result.summary, `Created tickets: ${created.map((n) => `#${n}`).join(", ") || "none"}`].join("\n");
  await db.insert(schema.reports).values({ siteId: site.id, kind: "audit", summary, data: { findings: result.findings, dataGaps: result.dataGaps, created } });
  await db.update(schema.sites).set({ lastAuditAt: new Date() }).where(eq(schema.sites.id, site.id));
  ctx.log(summary);
  return { created, findings: result.findings.length };
}

export async function latestReports(ctxDb: AgentContext["db"], siteId: string) {
  return ctxDb.select().from(schema.reports).where(eq(schema.reports.siteId, siteId)).orderBy(desc(schema.reports.createdAt)).limit(20);
}
