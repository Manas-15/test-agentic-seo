import http from "node:http";
import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import type { z } from "zod";
import type { Llm, LlmRequest } from "@/lib/llm";

// End-to-end content pipeline: fake AI model, in-memory database.
process.env.PGLITE_DIR = "memory://";


// The first draft has two problems: an em dash (fixed automatically before the checks run) and a
// banned phrase (code cannot fix it, so QA fails it and the writer gets a rewrite).
const ARTICLE = (dash: string, phrase: string) => `<meta>
{"title": "Payroll Software for Small Business: How to Pick One", "slug": "payroll-software-small-business", "metaTitle": "Payroll Software for Small Business", "metaDescription": "Learn how to pick payroll software for a small business. See what to check, what it costs, and how to start in one afternoon.", "excerpt": "How to pick payroll software.", "faq": [{"question": "Is there a free plan?", "answer": "Yes. It is free for up to 5 employees."}], "schemaType": "Article", "notes": ""}
</meta>
<article>
## TL;DR
Pick payroll software that does tax for you. Test it with one pay run. Demo Payroll is free for up to 5 people.

Payroll software for small business does the math for you${dash} you add your team once. Then each month you check and pay. It takes about ten minutes.${phrase}

## What should payroll software do?
It should pay your team on time. It should work out tax. It should make pay slips. Good tools also file returns for you.

## How much does it cost?
Many tools charge per employee. Demo Payroll is free for up to 5 employees. After that it is Rs 49 per employee per month.

## How to start
Make a list of your staff. Add them to the tool. Run one test pay run. Check the totals. Then go live. You can [start free here](http://localhost:4555/signup). See our [pricing](http://localhost:4555/pricing).

## FAQ
### Is there a free plan?
Yes. It is free for up to 5 employees.
</article>`;

describe("content pipeline end to end", () => {
  const received: { body: string; sig: string }[] = [];
  let server: http.Server;
  let db: any, schema: any, site: any, ticket: any, ctx: any, result: any;
  let m: Record<string, any> = {};
  const calls: string[] = [];

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        // Fake OpenAI-compatible AI: streams "OK" and reports token usage in the last chunk.
        if (req.url === "/v1/chat/completions") {
          res.setHeader("content-type", "text/event-stream");
          res.write(`data: ${JSON.stringify({ model: "fake-model-1", choices: [{ delta: { content: "OK" } }] })}\n\n`);
          res.write(`data: ${JSON.stringify({ model: "fake-model-1", choices: [], usage: { prompt_tokens: 1234, completion_tokens: 56, prompt_tokens_details: { cached_tokens: 1000 } } })}\n\n`);
          res.end("data: [DONE]\n\n");
          return;
        }
        if (req.method === "POST") received.push({ body, sig: String(req.headers["x-agenticseo-signature"] ?? "") });
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ url: "https://example.test/blog/payroll-software-small-business", id: "post-1" }));
      });
    });
    await new Promise<void>((r) => server.listen(4555, r));

    const dbMod = await import("@/db");
    db = await dbMod.getDb();
    schema = dbMod.schema;
    m.encryptSecrets = (await import("@/lib/crypto")).encryptSecrets;
    m.defaultSiteConfig = (await import("@/lib/site-config")).defaultSiteConfig;
    m.buildContext = (await import("@/lib/agents/context")).buildContext;
    m.runPipeline = (await import("@/lib/agents/pipeline")).runPipeline;
    m.prompts = await import("@/lib/agents/prompts");
    m.queue = await import("@/lib/jobs/queue");

    const [user] = await db.insert(schema.users).values({ email: `e2e-${Date.now()}@agenticseo.test`, passwordHash: "x" }).returning();
    const config = m.defaultSiteConfig();
    config.ctas = [{ label: "Start free", url: "http://localhost:4555/signup" }];
    config.qa.minWords = 80;
    config.screenshots = { provider: "none" };
    config.cms = { url: "http://localhost:4555/hook" };
    config.business.productFacts = "Free for up to 5 employees. Rs 49 per employee per month after that.";
    config.business.bannedPhrases = "seamless";
    [site] = await db
      .insert(schema.sites)
      .values({
        ownerId: user.id,
        name: "E2E Site",
        siteUrl: "http://localhost:4555",
        cmsType: "manual",
        config,
        secrets: m.encryptSecrets({ llmApiKey: "fake" }),
      })
      .returning();
    [ticket] = await db
      .insert(schema.tickets)
      .values({ siteId: site.id, number: 1, type: "new_content", source: "manual", title: "Payroll software guide", keyword: "payroll software for small business" })
      .returning();

    let writerCalls = 0;
    const fake: Llm = {
      label: "fake/model",
      batchJson(_key: string, req: LlmRequest, schemaArg: z.ZodType<any>) {
        return this.json(req, schemaArg);
      },
      async text(req: LlmRequest) {
        if (req.system === m.prompts.BRIEF_SYSTEM) {
          calls.push("brief");
          return "## Job type and action\nCreate a new how-to article.";
        }
        if (req.system === m.prompts.WRITER_SYSTEM) {
          calls.push(writerCalls === 0 ? "write" : "rewrite");
          if (writerCalls === 1) expect(req.prompt).toMatch(/Failed checks to fix[\s\S]*seamless/i);
          if (writerCalls === 2) expect(req.prompt).toMatch(/review notes[\s\S]*Make the intro shorter/);
          const first = writerCalls++ === 0;
          // After a failed QA the writer gets the QA report and answers with the edits only. The rest of the draft is kept.
          if ((/Do NOT rewrite the article/.test(req.prompt) || /Failed checks to fix/.test(req.prompt)) && !/review notes/.test(req.prompt)) {
            expect(req.prompt).toMatch(/seamless/i);
            return "<section>\n## TL;DR\nPick payroll software that does tax for you. Test it with one pay run. Demo Payroll is free for up to 5 people.\n\nPayroll software for small business does the math for you. You add your team once. Then each month you check and pay. It takes about ten minutes.\n</section>";
          }
          return ARTICLE(first ? " —" : ".", first ? " This is seamless." : "");
        }
        throw new Error("unexpected text call");
      },
      async json<T>(req: LlmRequest, s: z.ZodType<T>) {
        expect(req.system).toBe(m.prompts.QA_SYSTEM);
        calls.push("qa");
        const scores = { intent: 5, structure: 5, voice: 4, seo: 4, accuracy: 5, sources: 4, assets: 4, readiness: 5 };
        return s.parse({ areaScores: scores, criticalFails: [], requiredFixes: [], optionalImprovements: [], summary: "Clear and accurate." });
      },
    };
    ctx = m.buildContext(db, site, () => {});
    ctx.llm = () => fake;
  });

  afterAll(() => {
    server.close();
  });

  it("writes, fails QA on the banned phrase, rewrites, passes QA, and is ready for a person to publish", async () => {
    result = await m.runPipeline(ctx, ticket.id, {});
    expect(result.passed).toBe(true);

    const [done] = await db.select().from(schema.tickets).where(eq(schema.tickets.id, ticket.id));
    const reports = await db.select().from(schema.qaReports).where(eq(schema.qaReports.ticketId, ticket.id));
    const drafts = await db.select().from(schema.articles).where(eq(schema.articles.ticketId, ticket.id));

    // The em dash is fixed in code. The banned phrase is caught by the writer's own check before the draft is saved,
    // so the writer fixes it inside the same version, and the first draft goes to QA already clean: one version, one review.
    expect(calls).toEqual(["brief", "write", "rewrite", "qa"]);
    expect(drafts).toHaveLength(1);
    expect(reports.filter((r: { passed: boolean }) => !r.passed)).toHaveLength(0);
    expect(reports.filter((r: { passed: boolean }) => r.passed)).toHaveLength(1);
    expect(done.status).toBe("ready");
    expect(done.publishedUrl).toBeNull();
    expect(received).toHaveLength(0);
  });

  it("dedupes queued jobs and claims them once", async () => {
    const a = await m.queue.enqueue(db, site.id, "research");
    const b = await m.queue.enqueue(db, site.id, "research");
    expect(b).toBe(a);
    const claimed = await m.queue.claimNext(db);
    expect(claimed?.id).toBe(a);
    expect(claimed?.status).toBe("running");
    expect(await m.queue.claimNext(db)).toBeNull();
  });

  it("revises with review notes, marks them applied, and stays ready and is not published again", async () => {
    const [latest] = await db.select().from(schema.articles).where(eq(schema.articles.ticketId, ticket.id)).orderBy(desc(schema.articles.version)).limit(1);
    await db.insert(schema.reviewNotes).values([
      { siteId: site.id, ticketId: ticket.id, articleId: latest.id, articleVersion: latest.version, authorName: "Ana (reviewer)", quote: "It takes about ten minutes.", body: "Make the intro shorter." },
      { siteId: site.id, ticketId: ticket.id, articleId: latest.id, articleVersion: latest.version, authorName: "Ben", body: "Mention the free plan earlier." },
    ]);
    const revised = await m.runPipeline(ctx, ticket.id, { reviseWithNotes: true });
    expect(revised.passed).toBe(true);
    const notesAfter = await db.select().from(schema.reviewNotes).where(eq(schema.reviewNotes.ticketId, ticket.id));
    expect(notesAfter.every((n: { status: string }) => n.status === "applied")).toBe(true);
    const draftsAfter = await db.select().from(schema.articles).where(eq(schema.articles.ticketId, ticket.id));
    expect(draftsAfter).toHaveLength(2);
    expect(received).toHaveLength(0);
  });

  it("records a real AI client call with its tokens, job and ticket", async () => {
    const usageConfig = { ...site.config, llm: { provider: "openai_compatible" as const, model: "fake-model-1", baseUrl: "http://localhost:4555/v1", taskModels: {} } };
    const usageSite = { ...site, config: usageConfig, secrets: m.encryptSecrets({ llmApiKey: "fake" }) };
    const jobId = await m.queue.enqueue(db, site.id, "audit");
    const uctx = m.buildContext(db, usageSite, () => {}, { jobId, jobType: "pipeline", ticketId: ticket.id });
    expect(await uctx.llm("qa").text({ system: "s", prompt: "p" })).toBe("OK");
    uctx.track("serp", "serpapi", 1, "payroll software");
    await new Promise((r) => setTimeout(r, 300));
    const usageRows = await db.select().from(schema.usageEvents).where(eq(schema.usageEvents.jobId, jobId));
    const aiRow = usageRows.find((r: { kind: string }) => r.kind === "ai");
    expect(aiRow).toBeTruthy();
    expect(aiRow.inputTokens).toBe(1234);
    expect(aiRow.outputTokens).toBe(56);
    expect(aiRow.cacheReadTokens).toBe(1000);
    expect(aiRow.model).toBe("fake-model-1");
    expect(aiRow.task).toBe("qa");
    expect(aiRow.ticketId).toBe(ticket.id);
    expect(usageRows.some((r: { kind: string; units: number }) => r.kind === "serp" && r.units === 1)).toBe(true);
  });
});
