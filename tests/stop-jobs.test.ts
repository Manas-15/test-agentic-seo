import http from "node:http";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";

// Stopping agent jobs: queued, running (between steps), and an AI call in progress.
process.env.PGLITE_DIR = "memory://";
process.env.GSC_API_BASE = "http://localhost:4568";

describe("stopping jobs", () => {
  let server: http.Server;
  let db: any, schema: any, site: any, ticket: any;
  let m: Record<string, any> = {};

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        if (req.url === "/token") return res.end(JSON.stringify({ access_token: "tok", expires_in: 3600 }));
        if (req.url?.includes("searchAnalytics")) {
          setTimeout(() => res.end(JSON.stringify({ rows: [] })), 3000);
          return;
        }
        if (req.url === "/v1/chat/completions") {
          res.setHeader("content-type", "text/event-stream");
          let n = 0;
          const t = setInterval(() => {
            if (res.destroyed || n++ > 50) {
              clearInterval(t);
              return res.end("data: [DONE]\n\n");
            }
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: "word " } }] })}\n\n`);
          }, 200);
          req.on("close", () => clearInterval(t));
          return;
        }
        res.statusCode = 404;
        res.end("{}");
      });
    });
    await new Promise<void>((r) => server.listen(4568, r));

    const dbMod = await import("@/db");
    db = await dbMod.getDb();
    schema = dbMod.schema;
    m.encryptSecrets = (await import("@/lib/crypto")).encryptSecrets;
    m.defaultSiteConfig = (await import("@/lib/site-config")).defaultSiteConfig;
    Object.assign(m, await import("@/lib/jobs/queue"));
    m.createLlm = (await import("@/lib/llm")).createLlm;
    m.JobStoppedError = (await import("@/lib/jobs/stop")).JobStoppedError;

    const [user] = await db.insert(schema.users).values({ email: `stop-${Date.now()}@agenticseo.test`, passwordHash: "x" }).returning();
    const config = m.defaultSiteConfig();
    config.gsc.property = "sc-domain:acme.test";
    const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    const sa = JSON.stringify({ client_email: "bot@acme.test", private_key: privateKey.export({ type: "pkcs8", format: "pem" }), token_uri: "http://localhost:4568/token" });
    [site] = await db
      .insert(schema.sites)
      .values({ ownerId: user.id, name: "Acme", siteUrl: "https://acme.test", cmsType: "manual", config, secrets: m.encryptSecrets({ gscServiceAccountJson: sa }) })
      .returning();
    [ticket] = await db.insert(schema.tickets).values({ siteId: site.id, number: 1, type: "new_content", source: "manual", status: "writing", title: "T", keyword: "t" }).returning();
  });

  afterAll(() => {
    server.close();
  });

  it("a queued job is cancelled, is never claimed, and stopping it twice does nothing", async () => {
    const queuedId = await m.enqueue(db, site.id, "audit");
    expect(await m.stopJob(db, queuedId)).toBe(true);
    const [q] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, queuedId));
    expect(q.status).toBe("cancelled");
    expect(q.finishedAt).toBeTruthy();
    expect(await m.claimNext(db)).toBeNull();
    expect(await m.stopJob(db, queuedId)).toBe(false);
  });

  it("a running job stops after its current step, and the ticket goes back to To do", async () => {
    const runId = await m.enqueue(db, site.id, "gsc_daily", { ticketId: ticket.id });
    const job = (await m.claimNext(db))!;
    expect(job.id).toBe(runId);
    const started = Date.now();
    const running = m.runJob(db, job);
    await new Promise((r) => setTimeout(r, 300));
    await m.stopJob(db, runId);
    const [mid] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, runId));
    expect(mid.status).toBe("cancelled");
    await running;
    const [after] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, runId));
    expect(after.status).toBe("cancelled");
    expect(after.error).toBe("Stopped by user");
    expect(after.log).toMatch(/Stopped by user/);
    expect(after.finishedAt).toBeTruthy();
    expect(Date.now() - started).toBeLessThan(6000);
    const gscRows = await db.select().from(schema.gscDaily).where(eq(schema.gscDaily.siteId, site.id));
    expect(gscRows).toHaveLength(0);
    const [t] = await db.select().from(schema.tickets).where(eq(schema.tickets.id, ticket.id));
    expect(t.status).toBe("todo");
    const [s] = await db.select().from(schema.sites).where(eq(schema.sites.id, site.id));
    expect(s.lastGscDailyAt).toBeNull();
  });

  it("cuts off an AI call in progress within 2 seconds, and makes no new AI call after a stop", async () => {
    const llmConfig = m.defaultSiteConfig();
    llmConfig.llm.provider = "openai_compatible";
    llmConfig.llm.baseUrl = "http://localhost:4568/v1";
    llmConfig.llm.model = "fake";
    const ac = new AbortController();
    const llm = m.createLlm(llmConfig, { llmApiKey: "k" }, undefined, undefined, ac.signal);
    const t0 = Date.now();
    setTimeout(() => ac.abort(), 500);
    await expect(llm.text({ system: "s", prompt: "p" })).rejects.toBeInstanceOf(m.JobStoppedError);
    expect(Date.now() - t0).toBeLessThan(2000);
    await expect(llm.text({ system: "s", prompt: "p" })).rejects.toBeInstanceOf(m.JobStoppedError);
  });
});
