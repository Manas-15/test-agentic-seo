// Tests stopping agent jobs: queued, running (between steps), and an AI call in progress. Run: npm run test:stop
import http from "node:http";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";

process.env.PGLITE_DIR = "memory://";
process.env.GSC_API_BASE = "http://localhost:4568";

async function main() {
  const { getDb, schema } = await import("../src/db");
  const { encryptSecrets } = await import("../src/lib/crypto");
  const { defaultSiteConfig } = await import("../src/lib/site-config");
  const { enqueue, claimNext, runJob, stopJob } = await import("../src/lib/jobs/queue");
  const { createLlm } = await import("../src/lib/llm");
  const { JobStoppedError } = await import("../src/lib/jobs/stop");

  // Fake Google (slow Search Console answers) and a fake OpenAI-compatible API that streams slowly.
  const server = http.createServer((req, res) => {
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

  const db = await getDb();
  const [user] = await db.insert(schema.users).values({ email: `stop-${Date.now()}@agenticseo.test`, passwordHash: "x" }).returning();
  const config = defaultSiteConfig();
  config.gsc.property = "sc-domain:acme.test";
  const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const sa = JSON.stringify({ client_email: "bot@acme.test", private_key: privateKey.export({ type: "pkcs8", format: "pem" }), token_uri: "http://localhost:4568/token" });
  const [site] = await db
    .insert(schema.sites)
    .values({ ownerId: user.id, name: "Acme", siteUrl: "https://acme.test", cmsType: "manual", config, secrets: encryptSecrets({ gscServiceAccountJson: sa }) })
    .returning();
  const [ticket] = await db.insert(schema.tickets).values({ siteId: site.id, number: 1, type: "new_content", source: "manual", status: "writing", title: "T", keyword: "t" }).returning();

  // ---- 1. A queued job never starts ----
  const queuedId = await enqueue(db, site.id, "audit");
  assert.equal(await stopJob(db, queuedId), true);
  const [q] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, queuedId));
  assert.equal(q.status, "cancelled");
  assert.ok(q.finishedAt);
  assert.equal(await claimNext(db), null, "a stopped job is not claimed");
  assert.equal(await stopJob(db, queuedId), false, "stopping twice does nothing");

  // ---- 2. A running job stops at its next step and puts the ticket back ----
  const runId = await enqueue(db, site.id, "gsc_daily", { ticketId: ticket.id });
  const job = (await claimNext(db))!;
  assert.equal(job.id, runId);
  const started = Date.now();
  const running = runJob(db, job);
  await new Promise((r) => setTimeout(r, 300));
  await stopJob(db, runId);
  const [mid] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, runId));
  assert.equal(mid.status, "cancelled", "status changes at once");
  await running;
  const [after] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, runId));
  assert.equal(after.status, "cancelled");
  assert.equal(after.error, "Stopped by user");
  assert.match(after.log, /Stopped by user/);
  assert.ok(after.finishedAt);
  assert.ok(Date.now() - started < 6000, "stopped after the current step, not after the whole job");
  const gscRows = await db.select().from(schema.gscDaily).where(eq(schema.gscDaily.siteId, site.id));
  assert.equal(gscRows.length, 0, "the second step (page rows) never ran");
  const [t] = await db.select().from(schema.tickets).where(eq(schema.tickets.id, ticket.id));
  assert.equal(t.status, "todo", "ticket goes back to To do");
  const [s] = await db.select().from(schema.sites).where(eq(schema.sites.id, site.id));
  assert.equal(s.lastGscDailyAt, null);

  // ---- 3. An AI call in progress is cut off ----
  const llmConfig = defaultSiteConfig();
  llmConfig.llm.provider = "openai_compatible";
  llmConfig.llm.baseUrl = "http://localhost:4568/v1";
  llmConfig.llm.model = "fake";
  const ac = new AbortController();
  const llm = createLlm(llmConfig, { llmApiKey: "k" }, undefined, undefined, ac.signal);
  const t0 = Date.now();
  setTimeout(() => ac.abort(), 500);
  await assert.rejects(llm.text({ system: "s", prompt: "p" }), (e) => e instanceof JobStoppedError);
  assert.ok(Date.now() - t0 < 2000, "the stream stops at once, not after 10 seconds");
  await assert.rejects(llm.text({ system: "s", prompt: "p" }), (e) => e instanceof JobStoppedError, "no new AI call after a stop");

  server.close();
  console.log("STOP PASS: queued job never starts, running job stops at its next step, ticket back to To do, AI stream cut off");
  process.exit(0);
}

main().catch((e) => {
  console.error("STOP FAIL:", e);
  process.exit(1);
});
