// Tests the Anthropic batch path with a fake Message Batches API (fetch stub). Run: npm run test:batch
import assert from "node:assert/strict";
import { z } from "zod";
import { createLlm, type BatchState, type BatchStore, type LlmUsage } from "../src/lib/llm";
import { defaultSiteConfig } from "../src/lib/site-config";

const batchId = "msgbatch_test_1";
const calls: string[] = [];
let lastKey = "";
const realFetch = globalThis.fetch;

globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
  const u = String(url);
  if (!u.startsWith("https://api.anthropic.com/v1/messages/batches")) return realFetch(url, init);
  const method = init?.method ?? "GET";
  calls.push(`${method} ${u.replace("https://api.anthropic.com", "")}`);
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  const batch = (status: string) => ({
    id: batchId,
    type: "message_batch",
    processing_status: status,
    request_counts: { processing: 0, succeeded: 0, errored: 0, canceled: 0, expired: 0 },
    ended_at: status === "ended" ? "2026-10-25T01:00:00Z" : null,
    created_at: "2026-10-25T00:00:00Z",
    expires_at: "2026-10-26T00:00:00Z",
    cancel_initiated_at: null,
    results_url: status === "ended" ? `https://api.anthropic.com/v1/messages/batches/${batchId}/results` : null,
  });
  if (method === "POST") {
    const body = String(init?.body ?? "");
    assert.match(body, /cache_control/, "the batch request carries the prompt cache marker");
    lastKey = (JSON.parse(body) as { requests: { custom_id: string }[] }).requests[0].custom_id;
    return json(batch("in_progress"));
  }
  if (u.endsWith("/results")) {
    const line = {
      custom_id: lastKey,
      result: {
        type: "succeeded",
        message: {
          id: "msg_1",
          type: "message",
          role: "assistant",
          model: "claude-opus-5-5",
          content: [{ type: "text", text: '{"answer": "ok"}' }],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 80, cache_creation_input_tokens: 0 },
        },
      },
    };
    return new Response(JSON.stringify(line) + "\n", { status: 200, headers: { "content-type": "application/x-jsonl" } });
  }
  // The first poll already reports the batch as ended, so the test does not wait between polls.
  return json(batch("ended"));
}) as typeof fetch;

const config = defaultSiteConfig();
config.llm = { provider: "anthropic", model: "claude-opus-5-5", baseUrl: "", taskModels: {} };
const secrets = { llmApiKey: "sk-ant-test-not-real" };
const schema = z.object({ answer: z.string() });
const req = { system: "You test the batch path.", prompt: "Answer ok as JSON.", stablePrefix: "Business brief", maxTokens: 1000, effort: "low" as const };

async function main() {
  const usage: LlmUsage[] = [];
  const memory = new Map<string, BatchState>();
  const store: BatchStore = {
    get: async (k) => memory.get(k) ?? null,
    set: async (k, s) => void memory.set(k, s),
  };

  // 1. A new batch: submit, wait, read the answer, record usage, save progress.
  const out = await createLlm(config, secrets, "research", (u) => usage.push(u)).batchJson("research", req, schema, store);
  assert.deepEqual(out, { answer: "ok" });
  // The SDK also looks the batch up before it reads the results, so the GET count can be 2.
  assert.equal(calls[0], "POST /v1/messages/batches");
  assert.ok(calls.includes(`GET /v1/messages/batches/${batchId}`));
  assert.equal(calls.at(-1), `GET /v1/messages/batches/${batchId}/results`);
  assert.equal(usage.length, 1);
  assert.equal(usage[0].cacheReadTokens, 80);
  assert.equal(memory.get("research")?.batchId, batchId);

  // 2. A rerun with the saved answer makes no API call and records no new usage.
  calls.length = 0;
  const again = await createLlm(config, secrets, "research", (u) => usage.push(u)).batchJson("research", req, schema, store);
  assert.deepEqual(again, { answer: "ok" });
  assert.equal(calls.length, 0, "saved answer is reused");
  assert.equal(usage.length, 1);

  // 3. A stopped run that left a batch id resumes the same batch: no second submit.
  memory.set("audit", { batchId });
  lastKey = "audit"; // the batch was submitted for "audit" before the stop
  calls.length = 0;
  const resumed = await createLlm(config, secrets, "research", (u) => usage.push(u)).batchJson("audit", req, schema, store);
  assert.deepEqual(resumed, { answer: "ok" });
  assert.ok(!calls.some((c) => c.startsWith("POST")), "no second submit for the same key");
  assert.equal(memory.get("audit")?.text, '{"answer": "ok"}');

  // 4. Other providers do not use the batch API: they answer through the normal call path, with no calls to Anthropic.
  calls.length = 0;
  const openai = { ...config, llm: { ...config.llm, provider: "openai" as const, model: "gpt-test" } };
  const fake = createLlm(openai, { llmApiKey: "sk-test" }, "research", () => {});
  const realFetch2 = globalThis.fetch;
  // Chat Completions streams server-sent events.
  const sse =
    [{ choices: [{ delta: { content: '{"answer": "ok"}' } }] }, { choices: [], usage: { prompt_tokens: 1, completion_tokens: 1 } }]
      .map((c) => `data: ${JSON.stringify(c)}\n\n`)
      .join("") + "data: [DONE]\n\n";
  globalThis.fetch = (async () => new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } })) as typeof fetch;
  const viaOpenAi = await fake.batchJson("research", req, schema, store);
  globalThis.fetch = realFetch2;
  assert.deepEqual(viaOpenAi, { answer: "ok" });
  assert.equal(calls.length, 0);

  console.log("BATCH PASS: submit, wait, usage, saved answer reused, resume without a second submit, other providers unchanged");
  process.exit(0);
}

main().catch((e) => {
  console.error("BATCH FAIL:", e);
  process.exit(1);
});
