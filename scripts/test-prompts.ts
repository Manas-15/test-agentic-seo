// Tests for AI assistant prompts. Run: npm run test:prompts  (in-memory database, fake AI model, no keys)
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import type { z } from "zod";
import { getDb, schema } from "../src/db";
import { encryptSecrets } from "../src/lib/crypto";
import { defaultSiteConfig } from "../src/lib/site-config";
import { buildContext } from "../src/lib/agents/context";
import { runPromptInsights, runsPerPrompt } from "../src/lib/agents/ai-prompts";
import { latestRounds, summarizeRound } from "../src/lib/prompt-rounds";
import type { AiPromptCheck } from "../src/db/schema";
import { analyzeAnswer, parseCompetitors } from "../src/lib/integrations/ai-assistants";
import type { Llm, LlmRequest } from "../src/lib/llm";

async function main() {
  process.env.PGLITE_DIR = "memory://";

  // 1. Competitor field parsing.
  const comps = parseCompetitors("Julius AI - https://julius.ai\nThoughtSpot (https://www.thoughtspot.com)\n- Power BI Copilot - microsoft.com\nTableau");
  assert.deepEqual(
    comps.map((c) => [c.name, c.domain]),
    [
      ["Julius AI", "julius.ai"],
      ["ThoughtSpot", "thoughtspot.com"],
      ["Power BI Copilot", "microsoft.com"],
      ["Tableau", ""],
    ],
  );

  // 2. Answer analysis: named, cited, competitors, and no false match inside other words.
  const site = { name: "DashboardGPT", domain: "dashboardgpt.org" };
  const a1 = analyzeAnswer(
    {
      engine: "chatgpt",
      model: "m",
      text: "Good options: Julius AI and DashboardGPT. ThoughtSpot is for big teams.",
      citations: [{ url: "https://dashboardgpt.org/pricing", title: "Pricing", domain: "dashboardgpt.org" }],
      usage: { inputTokens: 1, outputTokens: 1 },
      searches: 1,
    },
    site,
    comps,
  );
  assert.equal(a1.mentioned, true);
  assert.equal(a1.cited, true);
  assert.deepEqual(a1.competitors.sort(), ["Julius AI", "ThoughtSpot"]);
  const a2 = analyzeAnswer(
    { engine: "gemini", model: "m", text: "Try Tableau or Power BI Copilot. A dashboard GPT tool can help.", citations: [{ url: "x", title: "tableau.com", domain: "tableau.com" }], usage: { inputTokens: 0, outputTokens: 0 }, searches: 1 },
    site,
    comps,
  );
  assert.equal(a2.mentioned, false, "'dashboard GPT' is not the brand");
  assert.deepEqual(a2.competitors.sort(), ["Power BI Copilot", "Tableau"]);

  // 3. A full run with a fake AI model and no ChatGPT/Gemini keys: list, map, gap tickets.
  const db = await getDb();
  const [user] = await db.insert(schema.users).values({ email: `p-${Date.now()}@agenticseo.test`, passwordHash: "x" }).returning();
  const config = defaultSiteConfig();
  config.aiVisibility.promptCount = 5;
  config.aiVisibility.maxTicketsPerRun = 2;
  const [s] = await db
    .insert(schema.sites)
    .values({ ownerId: user.id, name: "DashboardGPT", siteUrl: "https://dashboardgpt.org", cmsType: "manual", config, secrets: encryptSecrets({ llmApiKey: "fake" }) })
    .returning();
  await db.insert(schema.pages).values({ siteId: s.id, url: "https://dashboardgpt.org/learn/chat-with-csv", path: "/learn/chat-with-csv", title: "Chat with a CSV", pageType: "blog" });

  const fake: Llm = {
    label: "fake/model",
    batchJson(_key: string, req: LlmRequest, schemaArg: z.ZodType<any>) { return this.json(req, schemaArg); },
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
      // Mapping: the first prompt is covered by the CSV page; the others are gaps.
      const ids = [...req.prompt.matchAll(/^([0-9a-f-]{36}) \| (.*)$/gm)].map((m) => ({ id: m[1], prompt: m[2] }));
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
  const ctx = buildContext(db, s, () => {}, { jobType: "prompts" });
  ctx.llm = () => fake;
  const result = await runPromptInsights(ctx);
  assert.equal(result.prompts, 5);
  assert.equal(result.created.length, 2, "max 2 tickets per run");

  const prompts = await db.select().from(schema.aiPrompts).where(eq(schema.aiPrompts.siteId, s.id));
  assert.equal(prompts.filter((p) => p.action === "covered").length, 1);
  assert.equal(prompts.filter((p) => p.gapTicketId).length, 2);
  const tickets = await db.select().from(schema.tickets).where(eq(schema.tickets.siteId, s.id));
  assert.ok(tickets.every((t) => t.source === "prompts" && t.status === "todo"));
  assert.ok(tickets.every((t) => typeof t.evidence.aiPrompt === "string"), "tickets carry the prompt for the brief");
  const [report] = await db.select().from(schema.reports).where(eq(schema.reports.siteId, s.id));
  assert.equal(report.kind, "prompts");

  // 4. A second run keeps prompts the model returns by id (history stays).
  const keep = prompts.slice(0, 5).map((p) => ({ existingId: p.id, prompt: p.prompt, topic: p.topic, keyword: p.keyword, stage: p.stage }));
  const fake2: Llm = { ...fake, json: async <T,>(req: LlmRequest, sch: z.ZodType<T>) => (req.prompt.includes("Return exactly") ? sch.parse({ prompts: keep }) : fake.json(req, sch)) };
  ctx.llm = () => fake2;
  await runPromptInsights(ctx);
  const after = await db.select().from(schema.aiPrompts).where(eq(schema.aiPrompts.siteId, s.id));
  assert.equal(after.length, 5, "no duplicates on a second run");
  assert.equal(after.filter((p) => p.active).length, 5);

  // 5. Round math: rate over answered runs, errors left out, legacy rows (no round) are a round of one, newest round wins.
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
  const r1 = summarizeRound([
    row({ round: "a", mentioned: true, competitors: ["Tableau"], citedDomains: ["g2.com"] }),
    row({ round: "a", mentioned: true, cited: true, competitors: ["Tableau", "Tableau"] }),
    row({ round: "a", competitors: ["Julius AI"], citedDomains: ["g2.com"] }),
    row({ round: "a", error: "timeout" }),
  ]);
  assert.equal(r1.runs, 3, "errors are not runs");
  assert.equal(r1.errors, 1);
  assert.equal(r1.visible, 2);
  assert.equal(r1.cited, 1);
  assert.ok(Math.abs(r1.rate - 2 / 3) < 1e-9);
  assert.deepEqual(r1.competitors, { Tableau: 2, "Julius AI": 1 }, "a competitor counts once per run");
  assert.deepEqual(r1.citedDomains, { "g2.com": 2 });
  const failed = summarizeRound([row({ round: "b", error: "401" })]);
  assert.equal(failed.runs, 0);
  assert.equal(failed.rate, 0);
  assert.equal(failed.error, "401");
  const rounds = latestRounds([
    row({ mentioned: true, createdAt: new Date(t0 - 3000) }), // legacy single run
    row({ round: "old", mentioned: true, createdAt: new Date(t0 - 2000) }),
    row({ round: "new", createdAt: new Date(t0 - 1000) }),
    row({ round: "new", mentioned: true, createdAt: new Date(t0 - 900) }),
    row({ engine: "gemini", mentioned: true, createdAt: new Date(t0 - 5000) }),
  ]);
  assert.equal(rounds.size, 2);
  assert.equal(rounds.get("p1:chatgpt")!.runs, 2, "newest round wins");
  assert.equal(rounds.get("p1:chatgpt")!.rate, 0.5);
  assert.equal(rounds.get("p1:gemini")!.rate, 1, "legacy row is a round of one");

  // 6. Full run with repeated runs against a fake OpenAI API (fetch stub).
  const config2 = defaultSiteConfig();
  config2.aiVisibility.promptCount = 5;
  config2.aiVisibility.maxTicketsPerRun = 5;
  config2.aiVisibility.runsPerPrompt = 4;
  config2.aiVisibility.engines = { chatgpt: true, gemini: false };
  config2.business.competitors = "Julius AI - https://julius.ai\nTableau";
  const [s2] = await db
    .insert(schema.sites)
    .values({ ownerId: user.id, name: "DashboardGPT", siteUrl: "https://dashboardgpt.org", cmsType: "manual", config: config2, secrets: encryptSecrets({ llmApiKey: "fake", openaiKey: "sk-test" }) })
    .returning();
  // ChatGPT gets 1 run per prompt (CHATGPT_MAX_RUNS). Answers per prompt: CSV named and cited; every other prompt not named.
  const calls = new Map<string, number>();
  const realFetch = globalThis.fetch;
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
  const ctx2 = buildContext(db, s2, () => {}, { jobType: "prompts" });
  ctx2.llm = () => fake;
  assert.equal(runsPerPrompt(ctx2), 4);
  await runPromptInsights(ctx2);
  globalThis.fetch = realFetch;

  const p2 = await db.select().from(schema.aiPrompts).where(eq(schema.aiPrompts.siteId, s2.id));
  const checks2 = await db.select().from(schema.aiPromptChecks).where(eq(schema.aiPromptChecks.siteId, s2.id));
  assert.equal(checks2.length, 5, "5 prompts x 1 ChatGPT run (capped from 4) x 1 engine");
  assert.ok(checks2.every((c) => c.round), "every run has a round");
  assert.equal(new Set(checks2.map((c) => c.round)).size, 5, "one round per prompt and engine");
  const latest2 = latestRounds(checks2);
  const byText = (t: string) => latest2.get(`${p2.find((p) => p.prompt.includes(t))!.id}:chatgpt`)!;
  assert.equal(byText("CSV").rate, 1);
  assert.equal(byText("CSV").cited, 1);
  assert.equal(byText("Excel").runs, 1);
  assert.equal(byText("Excel").errors, 0);
  assert.equal(byText("Excel").rate, 0);
  assert.equal(byText("sales data").rate, 0);
  assert.equal(byText("sales data").competitors["Julius AI"], 1);
  // Not named is below VISIBLE_RATE, so those prompts still get gap tickets; Excel (update) and the 3 "new" prompts = 4 tickets.
  assert.equal(p2.filter((p) => p.gapTicketId).length, 4);
  const [report2] = await db.select().from(schema.reports).where(eq(schema.reports.siteId, s2.id));
  assert.match(report2.summary, /for 1 of 5 prompts/);
  assert.match(report2.summary, /chatgpt 20% of 5 runs/, "1 named run / 5 answered runs");

  // Clamping of the setting.
  for (const [v, want] of [[0, 1], [3, 3], [25, 10], [Number.NaN, 1]] as const) {
    ctx2.config.aiVisibility.runsPerPrompt = v;
    assert.equal(runsPerPrompt(ctx2), want, `runsPerPrompt(${v})`);
  }

  console.log("PROMPTS PASS: competitor parsing, answer analysis, list + map + gap tickets, stable second run, round math, repeated runs");
  process.exit(0);
}

main().catch((e) => {
  console.error("PROMPTS FAIL:", e);
  process.exit(1);
});
