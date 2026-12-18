import { z } from "zod";
import { createLlm, type BatchState, type BatchStore, type LlmUsage } from "@/lib/llm";
import { defaultSiteConfig } from "@/lib/site-config";

// Tests the Anthropic batch path with a fake Message Batches API (fetch stub).
const batchId = "msgbatch_test_1";
const calls: string[] = [];
let lastKey = "";
const realFetch = globalThis.fetch;

const config = defaultSiteConfig();
config.llm = { provider: "anthropic", model: "claude-opus-5-5", baseUrl: "", taskModels: {} };
const secrets = { llmApiKey: "sk-ant-test-not-real" };
const schema = z.object({ answer: z.string() });
const req = { system: "You test the batch path.", prompt: "Answer ok as JSON.", stablePrefix: "Business brief", maxTokens: 1000, effort: "low" as const };

beforeAll(() => {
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
      expect(body).toMatch(/cache_control/);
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
    return json(batch("ended"));
  }) as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = realFetch;
});

describe("batchJson (Anthropic batch API)", () => {
  const usage: LlmUsage[] = [];
  const memory = new Map<string, BatchState>();
  const store: BatchStore = {
    get: async (k) => memory.get(k) ?? null,
    set: async (k, s) => void memory.set(k, s),
  };

  it("submits, waits, reads the answer and records usage", async () => {
    const out = await createLlm(config, secrets, "research", (u) => usage.push(u)).batchJson("research", req, schema, store);
    expect(out).toEqual({ answer: "ok" });
    expect(calls[0]).toBe("POST /v1/messages/batches");
    expect(calls).toContain(`GET /v1/messages/batches/${batchId}`);
    expect(calls.at(-1)).toBe(`GET /v1/messages/batches/${batchId}/results`);
    expect(usage).toHaveLength(1);
    expect(usage[0].cacheReadTokens).toBe(80);
    expect(memory.get("research")?.batchId).toBe(batchId);
  });

  it("reuses a saved answer with no API call and no new usage", async () => {
    calls.length = 0;
    const again = await createLlm(config, secrets, "research", (u) => usage.push(u)).batchJson("research", req, schema, store);
    expect(again).toEqual({ answer: "ok" });
    expect(calls).toHaveLength(0);
    expect(usage).toHaveLength(1);
  });

  it("resumes a batch that was left behind by a stopped run, with no second submit", async () => {
    memory.set("audit", { batchId });
    lastKey = "audit";
    calls.length = 0;
    const resumed = await createLlm(config, secrets, "research", (u) => usage.push(u)).batchJson("audit", req, schema, store);
    expect(resumed).toEqual({ answer: "ok" });
    expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
    expect(memory.get("audit")?.text).toBe('{"answer": "ok"}');
  });

  it("answers through the normal path for other providers, with no batch calls", async () => {
    calls.length = 0;
    const openai = { ...config, llm: { ...config.llm, provider: "openai" as const, model: "gpt-test" } };
    const fake = createLlm(openai, { llmApiKey: "sk-test" }, "research", () => {});
    const sse =
      [{ choices: [{ delta: { content: '{"answer": "ok"}' } }] }, { choices: [], usage: { prompt_tokens: 1, completion_tokens: 1 } }]
        .map((c) => `data: ${JSON.stringify(c)}\n\n`)
        .join("") + "data: [DONE]\n\n";
    globalThis.fetch = (async () => new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } })) as typeof fetch;
    const viaOpenAi = await fake.batchJson("research", req, schema, store);
    globalThis.fetch = realFetch;
    expect(viaOpenAi).toEqual({ answer: "ok" });
    expect(calls).toHaveLength(0);
  });
});
