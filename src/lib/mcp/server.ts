import { isBlogTicket, PHASE_1_MESSAGE } from "@/lib/blog-scope";
import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { and, desc, eq, gte, lte, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { TICKET_STATUSES, TICKET_TYPES } from "@/db/schema";
import { nextTicketNumber } from "@/lib/agents/context";
import { enqueue } from "@/lib/jobs/queue";

/** The signed-in user the MCP request acts for. Every tool only sees that user's sites. */
export type McpUser = { id: string; email: string; name: string; scope: "read" | "write" };

export const MCP_SERVER_INFO = { name: "agenticseo", version: "1.0.0" };

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

const ok = (data: unknown): ToolResult => ({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }] });
const fail = (message: string): ToolResult => ({ content: [{ type: "text", text: message }], isError: true });

const DAY = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addDays = (day: string, n: number) => isoDay(Date.parse(`${day}T00:00:00Z`) + n * DAY);

/** Loads a site only when the user owns it. Other people's sites look the same as missing ones. */
async function ownedSite(user: McpUser, siteId: string) {
  const db = await getDb();
  const [site] = await db
    .select({ id: schema.sites.id, name: schema.sites.name, siteUrl: schema.sites.siteUrl })
    .from(schema.sites)
    .where(and(eq(schema.sites.id, siteId), eq(schema.sites.ownerId, user.id)))
    .limit(1);
  return site ?? null;
}

const SITE_ID = z.string().min(1).describe("Site id, from list_sites.");

/** Builds an MCP server for one request. Stateless: nothing is kept between calls. */
export function createMcpServer(user: McpUser): McpServer {
  const server = new McpServer(MCP_SERVER_INFO);
  const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;

  server.registerTool(
    "list_sites",
    {
      description: "List the sites you can access, with their ids. Call this first to find the siteId the other tools need.",
      annotations: { title: "List sites", ...readOnly },
    },
    async () => {
      const db = await getDb();
      const rows = await db
        .select({ id: schema.sites.id, name: schema.sites.name, siteUrl: schema.sites.siteUrl, cmsType: schema.sites.cmsType })
        .from(schema.sites)
        .where(eq(schema.sites.ownerId, user.id))
        .orderBy(schema.sites.name);
      return ok({ sites: rows });
    },
  );

  server.registerTool(
    "list_tickets",
    {
      description: "List content tickets for a site (the work queue: new articles, refreshes, landing pages). Newest activity first.",
      inputSchema: {
        siteId: SITE_ID,
        status: z.enum(TICKET_STATUSES).optional().describe("Only tickets with this status, for example 'todo' or 'published'."),
        limit: z.number().int().min(1).max(100).optional().describe("How many to return. Default 25."),
      },
      annotations: { title: "List tickets", ...readOnly },
    },
    async ({ siteId, status, limit }) => {
      if (!(await ownedSite(user, siteId))) return fail("Site not found.");
      const db = await getDb();
      const where = and(eq(schema.tickets.siteId, siteId), status ? eq(schema.tickets.status, status) : ne(schema.tickets.status, "cancelled"));
      const rows = await db
        .select({
          number: schema.tickets.number,
          title: schema.tickets.title,
          keyword: schema.tickets.keyword,
          type: schema.tickets.type,
          status: schema.tickets.status,
          priority: schema.tickets.priority,
          scheduledFor: schema.tickets.scheduledFor,
          targetUrl: schema.tickets.targetUrl,
          publishedUrl: schema.tickets.publishedUrl,
          updatedAt: schema.tickets.updatedAt,
        })
        .from(schema.tickets)
        .where(where)
        .orderBy(desc(schema.tickets.updatedAt))
        .limit(limit ?? 25);
      return ok({ tickets: rows });
    },
  );

  server.registerTool(
    "list_articles",
    {
      description: "List the latest article drafts for a site, newest first. Use get_article for the full text.",
      inputSchema: {
        siteId: SITE_ID,
        limit: z.number().int().min(1).max(100).optional().describe("How many to return. Default 25."),
      },
      annotations: { title: "List articles", ...readOnly },
    },
    async ({ siteId, limit }) => {
      if (!(await ownedSite(user, siteId))) return fail("Site not found.");
      const db = await getDb();
      const rows = await db
        .select({
          id: schema.articles.id,
          ticketNumber: schema.tickets.number,
          version: schema.articles.version,
          title: schema.articles.title,
          slug: schema.articles.slug,
          metaDescription: schema.articles.metaDescription,
          createdAt: schema.articles.createdAt,
        })
        .from(schema.articles)
        .innerJoin(schema.tickets, eq(schema.tickets.id, schema.articles.ticketId))
        .where(eq(schema.articles.siteId, siteId))
        .orderBy(desc(schema.articles.createdAt))
        .limit(limit ?? 25);
      return ok({ articles: rows });
    },
  );

  server.registerTool(
    "get_article",
    {
      description: "Get one article in full: the markdown body, meta title and description, FAQ and images.",
      inputSchema: { siteId: SITE_ID, articleId: z.string().min(1).describe("Article id, from list_articles.") },
      annotations: { title: "Get article", ...readOnly },
    },
    async ({ siteId, articleId }) => {
      if (!(await ownedSite(user, siteId))) return fail("Site not found.");
      const db = await getDb();
      const [row] = await db
        .select({
          id: schema.articles.id,
          version: schema.articles.version,
          title: schema.articles.title,
          slug: schema.articles.slug,
          metaTitle: schema.articles.metaTitle,
          metaDescription: schema.articles.metaDescription,
          excerpt: schema.articles.excerpt,
          bodyMarkdown: schema.articles.bodyMarkdown,
          faq: schema.articles.faq,
          images: schema.articles.images,
          createdAt: schema.articles.createdAt,
        })
        .from(schema.articles)
        .where(and(eq(schema.articles.id, articleId), eq(schema.articles.siteId, siteId)))
        .limit(1);
      if (!row) return fail("Article not found.");
      return ok({ article: row });
    },
  );

  server.registerTool(
    "get_search_performance",
    {
      description:
        "Google Search Console clicks and impressions for a site: totals for the last N days against the N days before, plus the top pages by clicks. Search Console data lags a few days, so the window ends on the latest day available.",
      inputSchema: {
        siteId: SITE_ID,
        days: z.number().int().min(1).max(90).optional().describe("Window length in days. Default 28."),
      },
      annotations: { title: "Search performance", ...readOnly },
    },
    async ({ siteId, days }) => {
      if (!(await ownedSite(user, siteId))) return fail("Site not found.");
      const n = days ?? 28;
      const db = await getDb();

      const [latest] = await db
        .select({ d: sql<string | null>`max(${schema.gscDaily.date})` })
        .from(schema.gscDaily)
        .where(and(eq(schema.gscDaily.siteId, siteId), eq(schema.gscDaily.page, "")));
      if (!latest?.d) return ok({ message: "No Search Console data yet. Connect Search Console in the site's settings.", window: null });

      const end = latest.d;
      const start = addDays(end, -(n - 1));
      const prevEnd = addDays(start, -1);
      const prevStart = addDays(prevEnd, -(n - 1));

      const totalsFor = async (from: string, to: string) => {
        const [row] = await db
          .select({
            clicks: sql<number>`coalesce(sum(${schema.gscDaily.clicks}), 0)::int`,
            impressions: sql<number>`coalesce(sum(${schema.gscDaily.impressions}), 0)::int`,
          })
          .from(schema.gscDaily)
          .where(
            and(
              eq(schema.gscDaily.siteId, siteId),
              eq(schema.gscDaily.page, ""),
              gte(schema.gscDaily.date, from),
              lte(schema.gscDaily.date, to),
            ),
          );
        const clicks = Number(row?.clicks ?? 0);
        const impressions = Number(row?.impressions ?? 0);
        return { clicks, impressions, ctr: impressions ? Number((clicks / impressions).toFixed(4)) : 0 };
      };

      const [current, previous] = await Promise.all([totalsFor(start, end), totalsFor(prevStart, prevEnd)]);

      const topPages = await db
        .select({
          page: schema.gscDaily.page,
          clicks: sql<number>`sum(${schema.gscDaily.clicks})::int`,
          impressions: sql<number>`sum(${schema.gscDaily.impressions})::int`,
        })
        .from(schema.gscDaily)
        .where(
          and(
            eq(schema.gscDaily.siteId, siteId),
            ne(schema.gscDaily.page, ""),
            gte(schema.gscDaily.date, start),
            lte(schema.gscDaily.date, end),
          ),
        )
        .groupBy(schema.gscDaily.page)
        .orderBy(sql`sum(${schema.gscDaily.clicks}) desc`)
        .limit(10);

      return ok({
        window: { days: n, from: start, to: end, previousFrom: prevStart, previousTo: prevEnd },
        current,
        previous,
        topPages: topPages.map((p) => ({ page: p.page, clicks: Number(p.clicks), impressions: Number(p.impressions) })),
      });
    },
  );

  if (user.scope === "write") registerWriteTools(server, user);

  return server;
}

/** Tools that change data. Only registered for read-write tokens. Publishing, cancelling and deleting are not offered. */
function registerWriteTools(server: McpServer, user: McpUser) {
  const write = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;
  const TICKET_NUMBER = z.number().int().min(1).describe("Ticket number, from list_tickets.");

  server.registerTool(
    "create_ticket",
    {
      description:
        "Add a content ticket to a site's queue. Without a brief, the brief agent writes one (it may take a few minutes). Articles are not published by this tool.",
      inputSchema: {
        siteId: SITE_ID,
        keyword: z.string().trim().min(1).max(200).describe("The target keyword."),
        title: z.string().trim().max(200).optional(),
        type: z.enum(TICKET_TYPES).optional().describe("Default new_content."),
        priority: z.number().int().min(1).max(3).optional().describe("1 high, 2 medium, 3 low. Default 2."),
        targetUrl: z.string().trim().max(2000).optional().describe("Existing page to update, if any."),
        brief: z.string().max(20000).optional().describe("Your own brief. Leave out to have one written."),
      },
      annotations: { title: "Create ticket", ...write },
    },
    async ({ siteId, keyword, title, type, priority, targetUrl, brief }) => {
      if (!(await ownedSite(user, siteId))) return fail("Site not found.");
      if (!isBlogTicket(type ?? "new_content", targetUrl)) return fail(PHASE_1_MESSAGE);
      const db = await getDb();
      const number = await nextTicketNumber(db, siteId);
      const [t] = await db
        .insert(schema.tickets)
        .values({
          siteId,
          number,
          type: type ?? "new_content",
          source: "manual",
          status: "todo",
          priority: priority ?? 2,
          title: title || keyword,
          keyword,
          targetUrl: targetUrl || null,
          brief: brief ?? "",
        })
        .returning({ number: schema.tickets.number, id: schema.tickets.id });
      if (!brief) await enqueue(db, siteId, "pipeline", { ticketId: t.id, briefOnly: true }, "manual");
      return ok({ ticketNumber: t.number, status: "todo", briefQueued: !brief });
    },
  );

  server.registerTool(
    "update_ticket",
    {
      description: "Change a ticket's title, keyword, priority, target URL or brief. Only the fields you pass are changed.",
      inputSchema: {
        siteId: SITE_ID,
        ticketNumber: TICKET_NUMBER,
        title: z.string().trim().min(1).max(200).optional(),
        keyword: z.string().trim().min(1).max(200).optional(),
        priority: z.number().int().min(1).max(3).optional(),
        targetUrl: z.string().trim().max(2000).optional(),
        brief: z.string().max(20000).optional(),
      },
      annotations: { title: "Update ticket", ...write },
    },
    async ({ siteId, ticketNumber, ...fields }) => {
      if (!(await ownedSite(user, siteId))) return fail("Site not found.");
      const db = await getDb();
      const [ticket] = await db
        .select({ id: schema.tickets.id })
        .from(schema.tickets)
        .where(and(eq(schema.tickets.siteId, siteId), eq(schema.tickets.number, ticketNumber)))
        .limit(1);
      if (!ticket) return fail("Ticket not found.");
      const patch: Partial<typeof schema.tickets.$inferInsert> = { updatedAt: new Date() };
      if (fields.title !== undefined) patch.title = fields.title;
      if (fields.keyword !== undefined) patch.keyword = fields.keyword;
      if (fields.priority !== undefined) patch.priority = fields.priority;
      if (fields.targetUrl !== undefined) patch.targetUrl = fields.targetUrl || null;
      if (fields.brief !== undefined) patch.brief = fields.brief;
      await db.update(schema.tickets).set(patch).where(eq(schema.tickets.id, ticket.id));
      return ok({ ticketNumber, updated: Object.keys(fields).filter((k) => (fields as Record<string, unknown>)[k] !== undefined) });
    },
  );

  server.registerTool(
    "set_ticket_status",
    {
      description:
        "Move a ticket to backlog (parked) or todo (queued for the writer). Or mark a ticket that is 'ready' as 'published'. This only sets the status: it does not send the article to the site's CMS and records no live URL.",
      inputSchema: {
        siteId: SITE_ID,
        ticketNumber: TICKET_NUMBER,
        status: z.enum(["backlog", "todo", "published"]),
      },
      annotations: { title: "Set ticket status", ...write },
    },
    async ({ siteId, ticketNumber, status }) => {
      if (!(await ownedSite(user, siteId))) return fail("Site not found.");
      const db = await getDb();
      const now = new Date();
      const rows =
        status === "published"
          ? await db
              .update(schema.tickets)
              .set({ status, completedAt: now, updatedAt: now })
              .where(
                and(
                  eq(schema.tickets.siteId, siteId),
                  eq(schema.tickets.number, ticketNumber),
                  eq(schema.tickets.status, "ready"),
                ),
              )
              .returning({ number: schema.tickets.number })
          : await db
              .update(schema.tickets)
              .set({ status, updatedAt: now, ...(status === "todo" ? { lastError: null } : {}) })
              .where(and(eq(schema.tickets.siteId, siteId), eq(schema.tickets.number, ticketNumber)))
              .returning({ number: schema.tickets.number });
      if (rows.length === 0) {
        return fail(
          status === "published"
            ? `Ticket ${ticketNumber} is not ready. Only a ready ticket can be marked published.`
            : "Ticket not found.",
        );
      }
      return ok({ ticketNumber, status });
    },
  );

  server.registerTool(
    "write_article",
    {
      description:
        "Queue a ticket for the writer: the writer drafts the article from the ticket's brief (the brief is written first if missing), then QA checks it. Takes minutes. The draft is not published.",
      inputSchema: { siteId: SITE_ID, ticketNumber: TICKET_NUMBER },
      annotations: { title: "Write article", ...write },
    },
    async ({ siteId, ticketNumber }) => {
      if (!(await ownedSite(user, siteId))) return fail("Site not found.");
      const db = await getDb();
      const [ticket] = await db
        .select({ id: schema.tickets.id, status: schema.tickets.status })
        .from(schema.tickets)
        .where(and(eq(schema.tickets.siteId, siteId), eq(schema.tickets.number, ticketNumber)))
        .limit(1);
      if (!ticket) return fail("Ticket not found.");
      if (ticket.status === "writing" || ticket.status === "qa" || ticket.status === "publishing") {
        return fail(`Ticket ${ticketNumber} is already ${ticket.status}. Wait for it to finish.`);
      }
      if (ticket.status !== "todo") {
        await db.update(schema.tickets).set({ status: "todo", lastError: null, updatedAt: new Date() }).where(eq(schema.tickets.id, ticket.id));
      }
      await enqueue(db, siteId, "pipeline", { ticketId: ticket.id });
      return ok({ ticketNumber, status: "todo", queued: true });
    },
  );

  server.registerTool(
    "rewrite_article",
    {
      description:
        "Rewrite a ticket's current draft with its open review notes, then QA checks it again. The ticket must already have a draft (use write_article first). The rewritten draft is not published.",
      inputSchema: { siteId: SITE_ID, ticketNumber: TICKET_NUMBER },
      annotations: { title: "Rewrite article", ...write },
    },
    async ({ siteId, ticketNumber }) => {
      if (!(await ownedSite(user, siteId))) return fail("Site not found.");
      const db = await getDb();
      const [ticket] = await db
        .select({ id: schema.tickets.id, status: schema.tickets.status, currentArticleId: schema.tickets.currentArticleId })
        .from(schema.tickets)
        .where(and(eq(schema.tickets.siteId, siteId), eq(schema.tickets.number, ticketNumber)))
        .limit(1);
      if (!ticket) return fail("Ticket not found.");
      if (!ticket.currentArticleId) return fail(`Ticket ${ticketNumber} has no draft yet. Run write_article first.`);
      if (ticket.status === "writing" || ticket.status === "qa" || ticket.status === "publishing") {
        return fail(`Ticket ${ticketNumber} is already ${ticket.status}. Wait for it to finish.`);
      }
      await db.update(schema.tickets).set({ status: "todo", lastError: null, updatedAt: new Date() }).where(eq(schema.tickets.id, ticket.id));
      await enqueue(db, siteId, "pipeline", { ticketId: ticket.id, reviseWithNotes: true });
      return ok({ ticketNumber, status: "todo", queued: true });
    },
  );
}
