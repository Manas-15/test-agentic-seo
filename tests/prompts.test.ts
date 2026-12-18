import { eq } from "drizzle-orm";
import type { z } from "zod";
import type { AiPromptCheck } from "@/db/schema";
import type { Llm, LlmRequest } from "@/lib/llm";

// AI assistant prompts: in-memory database, fake AI model, no keys.
process.env.PGLITE_DIR = "memory://";

async function loadMods() {
  const { getDb, schema } = await import("@/db");
  return {
    db: await getDb(),
    schema,
    encryptSecrets: (await import("@/lib/crypto")).encryptSecrets,
    defaultSiteConfig: (await import("@/lib/site-config")).defaultSiteConfig,
    buildContext: (await import("@/lib/agents/context")).buildContext,
    runPromptInsights: (await import("@/lib/agents/ai-prompts")).runPromptInsights,
    runsPerPrompt: (await import("@/lib/agents/ai-prompts")).runsPerPrompt,
    latestRounds: (await import("@/lib/prompt-rounds")).latestRounds,
    summarizeRound: (await import("@/lib/prompt-rounds")).summarizeRound,
    parseCompetitors: (await import("@/lib/integrations/ai-assistants")).parseCompetitors,
    analyzeAnswer: (await import("@/lib/integrations/ai-assistants")).analyzeAnswer,
  };
}

describe("competitor parsing and answer analysis", () => {
  let m: Awaited<ReturnType<typeof loadMods>>;
  beforeAll(async () => {
    m = await loadMods();
  });

  it("parses competitor lines in four formats", () => {
    const comps = m.parseCompetitors("Julius AI - https://julius.ai\nThoughtSpot (https://www.thoughtspot.com)\n- Power BI Copilot - microsoft.com\nTableau");
    expect(comps.map((c) => [c.name, c.domain])).toEqual([
      ["Julius AI", "julius.ai"],
      ["ThoughtSpot", "thoughtspot.com"],
      ["Power BI Copilot", "microsoft.com"],
      ["Tableau", ""],
    ]);
  });

  it("counts an answer that names the brand and cites it as mentioned and cited", () => {
    const comps = m.parseCompetitors("Julius AI - https://julius.ai\nThoughtSpot (https://www.thoughtspot.com)\n- Power BI Copilot - microsoft.com\nTableau");
    const site = { name: "DashboardGPT", domain: "dashboardgpt.org" };
    const a1 = m.analyzeAnswer(
      { engine: "chatgpt", model: "m", text: "Good options: Julius AI and DashboardGPT. ThoughtSpot is for big teams.", citations: [{ url: "https://dashboardgpt.org/pricing", title: "Pricing", domain: "dashboardgpt.org" }], usage: { inputTokens: 1, outputTokens: 1 }, searches: 1 },
      site,
      comps,
    );
    expect(a1.mentioned).toBe(true);
    expect(a1.cited).toBe(true);
    expect([...a1.competitors].sort()).toEqual(["Julius AI", "ThoughtSpot"]);
  });

  it("does not count 'dashboard GPT' in plain words as the brand", () => {
    const comps = m.parseCompetitors("Tableau");
    const a2 = m.analyzeAnswer(
      { engine: "gemini", model: "m", text: "Try Tableau or Power BI Copilot. A dashboard GPT tool can help.", citations: [{ url: "x", title: "tableau.com", domain: "tableau.com" }], usage: { inputTokens: 0, outputTokens: 0 }, searches: 1 },
      { name: "DashboardGPT", domain: "dashboardgpt.org" },
      comps,
    );
    expect(a2.mentioned).toBe(false);
    expect([...a2.competitors].sort()).toEqual(["Power BI Copilot", "Tableau"].filter((c) => c === "Tableau"));
  });
});

describe("prompt run pipeline", () => {
  let m: Awaited<ReturnType<typeof loadMods>>;
  let siteId: string, siteName: string;
  let userId: string;
  let fake: Llm;

  beforeAll(async () => {
    m = await loadMods();
    const [user] = await m.db.insert(m.schema.users).values({ email: `p-${Date.now()}@agenticseo.test`, passwordHash: "x" }).returning();
    userId = user.id;
    siteName = "DashboardGPT";
    fake = {
      label: "fake/model",
      batchJson(_key: string, req: LlmRequest, schemaArg: z.ZodType<any>) {
        return this.json(req, schemaArg);
      },
      async text() {
        throw new Error("not used");
      },
      async json<T>(req: LlmRequest, schemaArg: z.ZodType<T>) {
        if (req.prompt.includes("Return exactly 5 prompts")) {
          return schemaArg.parse({
            prompts: [
              { existingId: null, prompt: "How can I chat with a CSV file using AI?", topic: "Chat with CSV", keyword: "chat with csv", stage: "how-to" },
              { existingId: null, prompt: "What is the best AI tool to analyze sales data without SQL?", topic: "AI data analysis", keyword: "ai data analysis tool", stage: "solution" },
              { existingId: null, prompt: "Julius AI alternatives for small teams?", topic: "Julius alternatives", keyword: "julius ai alternatives", stage: "comparison" },
              { existingId: null, prompt: "How much does an AI BI tool cost per user?", topic: "AI BI pricing", keyword: "ai bi tool pricing", stage: "purchase" },
              { existingId: null, prompt: "Can ChatGPT make charts from my Excel file?", topic: "Charts from Excel", keyword: "chatgpt excel charts", stage: "how-to" },
            ],
          });
        }
        const ids = [...req.prompt.matchAll(/^([0-9a-f-]{36}) \| (.*)$/gm)].map((mm) => ({ id: mm[1], prompt: mm[2] }));
        return schemaArg.parse({
          mappings: ids.map((p) =>
            p.prompt.includes("CSV")
              ? { id: p.id, url: "https://dashboardgpt.org/learn/chat-with-csv", ticketNumber: null, score: 88, action: "covered", reason: "The CSV guide answers it." }
              : p.prompt.includes("Excel")
                ? { id: p.id, url: "https://dashboardgpt.org/learn/chat-with-csv", ticketNumber: null, score: 55, action: "update", reason: "Covers CSV, not Excel charts." }
                : { id: p.id, url: null, ticketNumber: null, score: 10, action: "new", reason: "No page for this." },
          ),
        });
      },
    };
  });

  it("creates 5 prompts, maps them, and creates at most 2 gap tickets", async () => {
    const config = m.defaultSiteConfig();
    config.aiVisibility.promptCount = 5;
    config.aiVisibility.maxTicketsPerRun = 2;
    const [s] = await m.db
      .insert(m.schema.sites)
      .values({ ownerId: userId, name: siteName, siteUrl: "https://dashboardgpt.org", cmsType: "manual", config, secrets: m.encryptSecrets({ llmApiKey: "fake" }) })
      .returning();
    siteId = s.id;
    await m.db.insert(m.schema.pages).values({ siteId, url: "https://dashboardgpt.org/learn/chat-with-csv", path: "/learn/chat-with-csv", title: "Chat with a CSV", pageType: "blog" });

    const ctx = m.buildContext(m.db, s, () => {}, { jobType: "prompts" });
    ctx.llm = () => fake;
    const result = await m.runPromptInsights(ctx);
    expect(result.prompts).toBe(5);
    expect(result.created).toHaveLength(2);

    const prompts = await m.db.select().from(m.schema.aiPrompts).where(eq(m.schema.aiPrompts.siteId, siteId));
    expect(prompts.filter((p) => p.action === "covered")).toHaveLength(1);
    expect(prompts.filter((p) => p.gapTicketId)).toHaveLength(2);
    const tickets = await m.db.select().from(m.schema.tickets).where(eq(m.schema.tickets.siteId, siteId));
    expect(tickets.every((t) => t.source === "prompts" && t.status === "todo")).toBe(true);
    expect(tickets.every((t) => typeof t.evidence.aiPrompt === "string")).toBe(true);
    const [report] = await m.db.select().from(m.schema.reports).where(eq(m.schema.reports.siteId, siteId));
    expect(report.kind).toBe("prompts");
  });

  it("keeps the same prompts on a second run (no duplicates)", async () => {
    const [s] = await m.db.select().from(m.schema.sites).where(eq(m.schema.sites.id, siteId));
    const prompts = await m.db.select().from(m.schema.aiPrompts).where(eq(m.schema.aiPrompts.siteId, siteId));
    const keep = prompts.slice(0, 5).map((p) => ({ existingId: p.id, prompt: p.prompt, topic: p.topic, keyword: p.keyword, stage: p.stage }));
    const fake2: Llm = { ...fake, json: async <T,>(req: LlmRequest, sch: z.ZodType<T>) => (req.prompt.includes("Return exactly") ? sch.parse({ prompts: keep }) : fake.json(req, sch)) };
    const ctx = m.buildContext(m.db, s, () => {}, { jobType: "prompts" });
    ctx.llm = () => fake2;
    await m.runPromptInsights(ctx);
    const after = await m.db.select().from(m.schema.aiPrompts).where(eq(m.schema.aiPrompts.siteId, siteId));
    expect(after).toHaveLength(5);
    expect(after.filter((p) => p.active)).toHaveLength(5);
  });
});

describe("round math", () => {
  let m: Awaited<ReturnType<typeof loadMods>>;
  beforeAll(async () => {
    m = await loadMods();
  });
  const t0 = Date.now();
  const row = (o: Partial<AiPromptCheck>): AiPromptCheck => ({
    id: crypto.randomUUID(),
    siteId: "s",
    promptId: "p1",
    engine: "chatgpt",
    model: "m",
    mentioned: false,
    cited: false,
    citedUrls: [],
    citedDomains: [],
    competitors: [],
    answerExcerpt: "",
    error: null,
    jobId: null,
    round: null,
    createdAt: new Date(t0),
    ...o,
  });

  it("computes the rate over answered runs, leaving errors out", () => {
    const r1 = m.summarizeRound([
      row({ round: "a", mentioned: true, competitors: ["Tableau"], citedDomains: ["g2.com"] }),
      row({ round: "a", mentioned: true, cited: true, competitors: ["Tableau", "Tableau"] }),
      row({ round: "a", competitors: ["Julius AI"], citedDomains: ["g2.com"] }),
      row({ round: "a", error: "timeout" }),
    ]);
    expect(r1.runs).toBe(3);
    expect(r1.errors).toBe(1);
    expect(r1.visible).toBe(2);
    expect(r1.cited).toBe(1);
    expect(Math.abs(r1.rate - 2 / 3)).toBeLessThan(1e-9);
    expect(r1.competitors).toEqual({ Tableau: 2, "Julius AI": 1 });
    expect(r1.citedDomains).toEqual({ "g2.com": 2 });
  });

  it("reports a round where every run failed as zero runs with the error", () => {
    const failed = m.summarizeRound([row({ round: "b", error: "401" })]);
    expect(failed.runs).toBe(0);
    expect(failed.rate).toBe(0);
    expect(failed.error).toBe("401");
  });

  it("keeps the newest round, and treats a legacy row as a round of one", () => {
    const rounds = m.latestRounds([
      row({ mentioned: true, createdAt: new Date(t0 - 3000) }),
      row({ round: "old", mentioned: true, createdAt: new Date(t0 - 2000) }),
      row({ round: "new", createdAt: new Date(t0 - 1000) }),
      row({ round: "new", mentioned: true, createdAt: new Date(t0 - 900) }),
      row({ engine: "gemini", mentioned: true, createdAt: new Date(t0 - 5000) }),
    ]);
    expect(rounds.size).toBe(2);
    expect(rounds.get("p1:chatgpt")!.runs).toBe(2);
    expect(rounds.get("p1:chatgpt")!.rate).toBe(0.5);
    expect(rounds.get("p1:gemini")!.rate).toBe(1);
  });
});

describe("repeated runs against a fake OpenAI API", () => {
  let m: Awaited<ReturnType<typeof loadMods>>;
  let siteId: string;
  let p2: AiPromptCheck[] extends never ? never : Awaited<ReturnType<typeof getPrompts>>;
  let checks2: AiPromptCheck[];
  let report2Summary: string;
  const realFetch = globalThis.fetch;

  async function getPrompts() {
    return m.db.select().from(m.schema.aiPrompts).where(eq(m.schema.aiPrompts.siteId, siteId));
  }

  beforeAll(async () => {
    m = await loadMods();
    // This test uses a pro account so it has credits for all 5 prompt checks.
    const [user] = await m.db.insert(m.schema.users).values({ email: `p2-${Date.now()}@agenticseo.test`, passwordHash: "x", plan: "pro" }).returning();
    const config2 = m.defaultSiteConfig();
    config2.aiVisibility.promptCount = 5;
    config2.aiVisibility.maxTicketsPerRun = 5;
    config2.aiVisibility.runsPerPrompt = 4;
    config2.aiVisibility.engines = { chatgpt: true, gemini: false };
    config2.business.competitors = "Julius AI - https://julius.ai\nTableau";
    const [s2] = await m.db
      .insert(m.schema.sites)
      .values({ ownerId: user.id, name: "DashboardGPT", siteUrl: "https://dashboardgpt.org", cmsType: "manual", config: config2, secrets: m.encryptSecrets({ llmApiKey: "fake", openaiKey: "sk-test" }) })
      .returning();
    siteId = s2.id;

    // ChatGPT gets 1 run per prompt (CHATGPT_MAX_RUNS). CSV is named and cited. Every other prompt is not named.
    const calls = new Map<string, number>();
    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      if (!String(url).startsWith("https://api.openai.com/")) return realFetch(url, init);
      const { input } = JSON.parse(String(init?.body)) as { input: string };
      const n = (calls.get(input) ?? 0) + 1;
      calls.set(input, n);
            const named = input.includes("CSV");
      const text = named ? "Try DashboardGPT or Julius AI." : "Try Tableau or Julius AI.";
      const annotations = named ? [{ type: "url_citation", url: "https://dashboardgpt.org/learn/chat-with-csv", title: "CSV" }] : [];
      return new Response(
        JSON.stringify({ model: "gpt-test", output: [{ type: "web_search_call" }, { type: "message", content: [{ type: "output_text", text, annotations }] }], usage: { input_tokens: 10, output_tokens: 20 } }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as typeof fetch;

    await m.db.insert(m.schema.pages).values({ siteId, url: "https://dashboardgpt.org/learn/chat-with-csv", path: "/learn/chat-with-csv", title: "Chat with a CSV", pageType: "blog" });
    const ctx2 = m.buildContext(m.db, s2, () => {}, { jobType: "prompts" });
    ctx2.llm = () => ({
      label: "fake/model",
      batchJson(_key: string, req: LlmRequest, sch: z.ZodType<any>) {
        return this.json(req, sch);
      },
      async text() {
        throw new Error("not used");
      },
      async json<T>(req: LlmRequest, sch: z.ZodType<T>) {
        if (req.prompt.includes("Return exactly 5 prompts")) {
          return sch.parse({
            prompts: [
              { existingId: null, prompt: "How can I chat with a CSV file using AI?", topic: "Chat with CSV", keyword: "chat with csv", stage: "how-to" },
              { existingId: null, prompt: "What is the best AI tool to analyze sales data without SQL?", topic: "AI data analysis", keyword: "ai data analysis tool", stage: "solution" },
              { existingId: null, prompt: "Julius AI alternatives for small teams?", topic: "Julius alternatives", keyword: "julius ai alternatives", stage: "comparison" },
              { existingId: null, prompt: "How much does an AI BI tool cost per user?", topic: "AI BI pricing", keyword: "ai bi tool pricing", stage: "purchase" },
              { existingId: null, prompt: "Can ChatGPT make charts from my Excel file?", topic: "Charts from Excel", keyword: "chatgpt excel charts", stage: "how-to" },
            ],
          });
        }
        const ids = [...req.prompt.matchAll(/^([0-9a-f-]{36}) \| (.*)$/gm)].map((mm) => ({ id: mm[1], prompt: mm[2] }));
        return sch.parse({
          mappings: ids.map((p) => ({ id: p.id, url: p.prompt.includes("CSV") ? "https://dashboardgpt.org/learn/chat-with-csv" : null, ticketNumber: null, score: 50, action: p.prompt.includes("CSV") ? "covered" : "new", reason: "x" })),
        });
      },
    });
    expect(m.runsPerPrompt(ctx2)).toBe(4);
    await m.runPromptInsights(ctx2);
    globalThis.fetch = realFetch;
    p2 = await getPrompts();
    checks2 = await m.db.select().from(m.schema.aiPromptChecks).where(eq(m.schema.aiPromptChecks.siteId, siteId));
    const [report2] = await m.db.select().from(m.schema.reports).where(eq(m.schema.reports.siteId, siteId));
    report2Summary = report2.summary;
  });

  afterAll(() => {
    globalThis.fetch = realFetch;
  });

  it("stores 5 prompts x 1 ChatGPT run (capped from 4), one round per prompt", () => {
    expect(checks2).toHaveLength(5);
    expect(checks2.every((c) => c.round)).toBe(true);
    expect(new Set(checks2.map((c) => c.round)).size).toBe(5);
  });

  it("gives the right rate, citations, errors and competitor counts per prompt", () => {
    const latest2 = m.latestRounds(checks2);
    const byText = (t: string) => latest2.get(`${p2.find((p) => p.prompt.includes(t))!.id}:chatgpt`)!;
    expect(byText("CSV").rate).toBe(1);
    expect(byText("CSV").cited).toBe(1);
    expect(byText("Excel").runs).toBe(1);
    expect(byText("Excel").errors).toBe(0);
    expect(byText("Excel").rate).toBe(0);
    expect(byText("sales data").rate).toBe(0);
    expect(byText("sales data").competitors["Julius AI"]).toBe(1);
  });

  it("creates 4 gap tickets for prompts below the visible rate or marked update or new", () => {
    expect(p2.filter((p) => p.gapTicketId)).toHaveLength(4);
  });

  it("states the counts in the report summary", () => {
    expect(report2Summary).toMatch(/for 1 of 5 prompts/);
    expect(report2Summary).toMatch(/chatgpt 20% of 5 runs/);
  });

  it("clamps the runs-per-prompt setting", async () => {
    const [s] = await m.db.select().from(m.schema.sites).where(eq(m.schema.sites.id, siteId));
    const ctx = m.buildContext(m.db, s, () => {}, { jobType: "prompts" });
    for (const [v, want] of [[0, 1], [3, 3], [25, 10], [Number.NaN, 1]] as const) {
      ctx.config.aiVisibility.runsPerPrompt = v;
      expect(m.runsPerPrompt(ctx)).toBe(want);
    }
  });
});
