import "server-only";
import { AI_UNAVAILABLE } from "@/lib/ai-messages";
import Anthropic from "@anthropic-ai/sdk";
import type { z } from "zod";
import type { LlmProvider, LlmTask, SiteConfig, SiteSecrets } from "./site-config";
import { DEFAULT_MODELS } from "./site-config";
import { JobStoppedError, throwIfStopped } from "./jobs/stop";
import { LlmHttpError, parseRetryAfter, withRetry } from "./llm-retry";

export type LlmRequest = {
  system: string;
  prompt: string;
  /** Stable text that starts the prompt (the business brief). Anthropic caches it between calls, other providers get it as plain text. */
  stablePrefix?: string;
  /** Ask the provider for a JSON object response where supported. */
  json?: boolean;
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
};

export type LlmUsage = {
  provider: LlmProvider;
  /** The model that answered (can differ from the one asked for, for example after a refusal fallback). */
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  durationMs: number;
};

/** A finished call. `error` is set when tokens were spent but the answer cannot be used. */
type CallResult = { text: string; usage: Omit<LlmUsage, "provider" | "durationMs">; error?: string };

export type Llm = {
  label: string;
  text(req: LlmRequest): Promise<string>;
  json<T>(req: LlmRequest, schema: z.ZodType<T>): Promise<T>;
  batchJson<T>(key: string, req: LlmRequest, schema: z.ZodType<T>, store: BatchStore): Promise<T>;
};

/** Progress of one batched AI call, saved on the job so a rerun resumes it. */
export type BatchState = {
  batchId?: string;
  text?: string;
  model?: string;
  usage?: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number };
};
export type BatchStore = {
  get(key: string): Promise<BatchState | null>;
  set(key: string, state: BatchState): Promise<void>;
};

// Claude models that accept the server-side refusal fallback ("default" form).
const FALLBACK_MODELS = new Set(["claude-opus-5-5", "claude-opus-5", "claude-fable-5-1", "claude-sonnet-5-5"]);

/** Creates the AI client for a site. With a task, it uses that task's model when one is set. The signal stops a call when the user stops the job. */
export function createLlm(
  config: SiteConfig,
  secrets: SiteSecrets,
  task?: LlmTask,
  onUsage?: (u: LlmUsage) => void,
  signal?: AbortSignal,
): Llm {
  const provider = config.llm.provider;
  const model = (task && config.llm.taskModels[task]) || config.llm.model || DEFAULT_MODELS[provider];
  const apiKey = secrets.llmApiKey;
  if (!apiKey) throw new Error(AI_UNAVAILABLE);
  if (!model) throw new Error(AI_UNAVAILABLE);

  let raw: (req: LlmRequest, signal?: AbortSignal) => Promise<CallResult>;
  switch (provider) {
    case "anthropic":
      raw = (req, s) => callAnthropic(apiKey, model, req, s);
      break;
    case "openai":
      raw = (req, s) => callOpenAi(apiKey, model, "https://api.openai.com/v1", req, s);
      break;
    case "openai_compatible":
      if (!config.llm.baseUrl) throw new Error("Set the base URL for the OpenAI-compatible provider.");
      raw = (req, s) => callOpenAi(apiKey, model, config.llm.baseUrl.replace(/\/$/, ""), req, s);
      break;
    case "gemini":
      raw = (req, s) => callGemini(apiKey, model, req, s);
      break;
    default:
      throw new Error(`Unknown AI provider: ${provider}`);
  }

  // Every call reports its token usage, so it can be shown per job, ticket and site.
  const call = async (req: LlmRequest): Promise<string> => {
    throwIfStopped(signal);
    const started = Date.now();
    let out: CallResult;
    const sent = provider === "anthropic" || !req.stablePrefix ? req : { ...req, prompt: `${req.stablePrefix}\n\n${req.prompt}` };
    try {
      // Rate limits, overload and network drops are retried with backoff. A stopped job ends the wait at once.
      out = await withRetry(() => raw(sent, signal), {
        signal,
        onRetry: ({ attempt, delayMs, error }) => console.warn(`[llm] ${provider}/${model} try ${attempt} failed (${(error as Error).message.slice(0, 120)}). Waiting ${Math.round(delayMs / 1000)}s.`),
      });
    } catch (e) {
      if (signal?.aborted) throw new JobStoppedError();
      throw e;
    }
    try {
      onUsage?.({ provider, ...out.usage, durationMs: Date.now() - started });
    } catch {
      /* usage reporting must never break a job */
    }
    if (out.error) throw new Error(out.error);
    return out.text;
  };

  const llm: Llm = {
    label: `${provider}/${model}`,
    text: call,
    async json<T>(req: LlmRequest, schema: z.ZodType<T>): Promise<T> {
      const jsonReq = { ...req, json: true, system: `${req.system}\n\nRespond with one valid JSON object only. No prose, no code fences.` };
      let lastError = "";
      for (let attempt = 0; attempt < 2; attempt++) {
        const prompt =
          attempt === 0
            ? jsonReq.prompt
            : `${jsonReq.prompt}\n\nYour previous answer was not valid for the schema: ${lastError}\nReturn corrected JSON only.`;
        const answer = await call({ ...jsonReq, prompt });
        try {
          const parsed = schema.safeParse(extractJson(answer));
          if (parsed.success) return parsed.data;
          lastError = parsed.error.message.slice(0, 1500);
        } catch (e) {
          lastError = (e as Error).message;
        }
      }
      throw new Error(`AI model did not return valid JSON: ${lastError}`);
    },
    /**
     * Anthropic only: sends the request through the Message Batches API (50% off) and waits for the answer.
     * The batch id is saved in `store`, so a run that stops while waiting resumes the same batch.
     */
    async batchJson<T>(key: string, req: LlmRequest, schema: z.ZodType<T>, store: BatchStore): Promise<T> {
      if (provider !== "anthropic") return llm.json(req, schema);
      const jsonReq = { ...req, json: true, system: `${req.system}\n\nRespond with one valid JSON object only. No prose, no code fences.` };
      const saved = await store.get(key);
      let answer = saved?.text ? { text: saved.text, model: saved.model ?? model, usage: saved.usage } : null;
      if (!answer) {
        const client = new Anthropic({ apiKey });
        let batchId = saved?.batchId;
        if (!batchId) {
          throwIfStopped(signal);
          const batch = await client.messages.batches.create({ requests: [{ custom_id: key, params: batchParams(model, jsonReq) }] });
          batchId = batch.id;
          await store.set(key, { batchId });
        }
        const got = await waitForBatch(client, batchId, key, signal);
        if (got.error) throw new Error(got.error);
        answer = got;
        await store.set(key, { batchId, text: got.text, model: got.model, usage: got.usage });
        onUsage?.({ provider, model: got.model, inputTokens: got.usage.inputTokens, outputTokens: got.usage.outputTokens, cacheReadTokens: got.usage.cacheReadTokens, cacheWriteTokens: got.usage.cacheWriteTokens, durationMs: 0 });
      }
      const parsed = (() => {
        try {
          return schema.safeParse(extractJson(answer.text));
        } catch {
          return null;
        }
      })();
      if (parsed?.success) return parsed.data;
      // The batch answer was not valid JSON for the schema: one normal call (full price) instead of failing the job.
      return llm.json(req, schema);
    },
  };
  return llm;
}

/** Request body for one message in a batch (Message Batches API, no beta features). */
function batchParams(model: string, req: LlmRequest) {
  return {
    model,
    max_tokens: req.maxTokens ?? 64000,
    system: [{ type: "text" as const, text: req.system, cache_control: { type: "ephemeral" as const } }],
    messages: [
      {
        role: "user" as const,
        content: req.stablePrefix
          ? [
              { type: "text" as const, text: req.stablePrefix, cache_control: { type: "ephemeral" as const } },
              { type: "text" as const, text: req.prompt },
            ]
          : req.prompt,
      },
    ],
    thinking: { type: "adaptive" as const },
    output_config: { effort: req.effort ?? ("medium" as const) },
  };
}

const BATCH_POLL_MS = 30_000;
/** How long one run waits for a batch. Past this the job fails, and the next run resumes the same batch. */
const BATCH_WAIT_MS = 45 * 60_000;

/** Waits until the batch ends, then reads this request's answer. Errors are returned, not thrown, so tokens already spent are kept. */
async function waitForBatch(
  client: Anthropic,
  batchId: string,
  key: string,
  signal?: AbortSignal,
): Promise<{ text: string; model: string; usage: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number }; error?: string }> {
  const deadline = Date.now() + BATCH_WAIT_MS;
  for (;;) {
    throwIfStopped(signal);
    const batch = await client.messages.batches.retrieve(batchId);
    if (batch.processing_status === "ended") break;
    if (Date.now() > deadline) {
      throw new Error("The AI batch is still running. The job stops here and continues the same batch the next time it runs.");
    }
    await new Promise((resolve) => setTimeout(resolve, BATCH_POLL_MS));
  }
  for await (const item of await client.messages.batches.results(batchId)) {
    if (item.custom_id !== key) continue;
    const empty = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
    if (item.result.type !== "succeeded") {
      return { text: "", model: "", usage: empty, error: `The AI batch request ended as "${item.result.type}".` };
    }
    const message = item.result.message;
    const usage = {
      inputTokens: message.usage.input_tokens ?? 0,
      outputTokens: message.usage.output_tokens ?? 0,
      cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
      cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
    };
    if (message.stop_reason === "refusal") {
      return { text: "", model: message.model, usage, error: `The model declined the request (${message.stop_details?.category ?? "no category"}).` };
    }
    if (message.stop_reason === "max_tokens") return { text: "", model: message.model, usage, error: "The model hit the output token limit." };
    const text = message.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    return { text, model: message.model, usage };
  }
  return { text: "", model: "", usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }, error: "The AI batch has no answer for this request." };
}

/**
 * Reads JSON from a model answer. Tries, in order: the whole text, the outer {...} or [...],
 * then each ``` code fence. A fence inside a string value (for example in notes) no longer breaks it.
 */
export function extractJson(raw: string): unknown {
  const s = raw.trim().replace(/^﻿/, "");
  const candidates: string[] = [s];
  const start = s.search(/[[{]/);
  const end = Math.max(s.lastIndexOf("}"), s.lastIndexOf("]"));
  if (start !== -1 && end > start) candidates.push(s.slice(start, end + 1));
  for (const m of s.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)) candidates.push(m[1].trim());
  let firstError: Error | null = null;
  for (const c of candidates) {
    try {
      return JSON.parse(c);
    } catch (e) {
      firstError ??= e as Error;
    }
  }
  if (start === -1) throw new Error("No JSON found in model output");
  throw firstError ?? new Error("Model output is not valid JSON");
}

async function callAnthropic(apiKey: string, model: string, req: LlmRequest, signal?: AbortSignal): Promise<CallResult> {
  const client = new Anthropic({ apiKey });
  const useFallback = FALLBACK_MODELS.has(model);
  try {
    const stream = client.beta.messages.stream(
      {
        model,
        max_tokens: req.maxTokens ?? 64000,
        // Prompt caching: the system prompt and the stable prefix (business brief) are the same on every call of a task.
        system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
        messages: [
          {
            role: "user",
            content: req.stablePrefix
              ? [
                  { type: "text", text: req.stablePrefix, cache_control: { type: "ephemeral" } },
                  { type: "text", text: req.prompt },
                ]
              : req.prompt,
          },
        ],
        thinking: { type: "adaptive" },
        output_config: { effort: req.effort ?? "medium" },
        ...(useFallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      },
      { signal },
    );
    const message = await stream.finalMessage();
    const usage = {
      model: message.model || model,
      inputTokens: message.usage.input_tokens ?? 0,
      outputTokens: message.usage.output_tokens ?? 0,
      cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
      cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
    };
    if (message.stop_reason === "refusal") {
      return { text: "", usage, error: `The model declined the request (${message.stop_details?.category ?? "no category"}).` };
    }
    const text = message.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    if (message.stop_reason === "max_tokens") return { text, usage, error: "The model hit the output token limit." };
    return { text, usage };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) throw new Error("Anthropic API key is not valid.");
    if (error instanceof Anthropic.RateLimitError) throw new LlmHttpError("Anthropic rate limit reached.", 429, parseRetryAfter(error.headers?.get?.("retry-after")));
    if (error instanceof Anthropic.APIError && error.status) throw new LlmHttpError(`Anthropic API error ${error.status}: ${error.message}`, error.status, parseRetryAfter(error.headers?.get?.("retry-after")));
    if (error instanceof Anthropic.APIError) throw new LlmHttpError(`Anthropic connection error: ${error.message}`, 503);
    throw error;
  }
}

/** Reads a server-sent-events body and yields each `data:` payload. */
async function* sse(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (line.startsWith("data:")) yield line.slice(5).trim();
    }
  }
}

async function callOpenAi(apiKey: string, model: string, baseUrl: string, req: LlmRequest, signal?: AbortSignal): Promise<CallResult> {
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      stream: true,
      stream_options: { include_usage: true },
      messages: [
        { role: "system", content: req.system },
        { role: "user", content: req.prompt },
      ],
      ...(req.json ? { response_format: { type: "json_object" } } : {}),
      max_completion_tokens: req.maxTokens ?? 32000,
    }),
  });
  if (!res.ok || !res.body) throw new LlmHttpError(`AI provider error ${res.status}: ${(await res.text()).slice(0, 500)}`, res.status, parseRetryAfter(res.headers.get("retry-after")));
  let out = "";
  let answeredBy = model;
  const usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };
  for await (const data of sse(res.body)) {
    if (data === "[DONE]") break;
    try {
      const chunk = JSON.parse(data);
      out += chunk.choices?.[0]?.delta?.content ?? "";
      if (chunk.model) answeredBy = chunk.model;
      // With stream_options.include_usage the last chunk carries the totals.
      if (chunk.usage) {
        usage.inputTokens = chunk.usage.prompt_tokens ?? 0;
        usage.outputTokens = chunk.usage.completion_tokens ?? 0;
        usage.cacheReadTokens = chunk.usage.prompt_tokens_details?.cached_tokens ?? 0;
      }
    } catch {
      /* ignore keep-alive lines */
    }
  }
  return { text: out, usage: { model: answeredBy, ...usage, cacheWriteTokens: 0 } };
}

async function callGemini(apiKey: string, model: string, req: LlmRequest, signal?: AbortSignal): Promise<CallResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
  const res = await fetch(url, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: "user", parts: [{ text: req.prompt }] }],
      generationConfig: {
        maxOutputTokens: req.maxTokens ?? 32000,
        ...(req.json ? { responseMimeType: "application/json" } : {}),
      },
    }),
  });
  if (!res.ok || !res.body) throw new LlmHttpError(`Gemini error ${res.status}: ${(await res.text()).slice(0, 500)}`, res.status, parseRetryAfter(res.headers.get("retry-after")));
  let out = "";
  const usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };
  for await (const data of sse(res.body)) {
    try {
      const chunk = JSON.parse(data);
      for (const part of chunk.candidates?.[0]?.content?.parts ?? []) out += part.text ?? "";
      // Each chunk has running totals; the last one wins. Thinking tokens are billed as output.
      const u = chunk.usageMetadata;
      if (u) {
        usage.inputTokens = u.promptTokenCount ?? 0;
        usage.outputTokens = (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0);
        usage.cacheReadTokens = u.cachedContentTokenCount ?? 0;
      }
    } catch {
      /* ignore */
    }
  }
  return { text: out, usage: { model, ...usage, cacheWriteTokens: 0 } };
}

export type ModelInfo = { id: string; name: string };

// Models that cannot write text (embeddings, images, audio, moderation).
const NOT_TEXT = /embed|whisper|tts|dall-e|davinci|babbage|moderation|image|audio|realtime|transcribe|search|computer-use|sora|aqa|imagen|veo/i;

/** Lists the text models the key can use, newest first where the provider says. */
export async function listModels(provider: LlmProvider, apiKey: string, baseUrl = ""): Promise<ModelInfo[]> {
  if (!apiKey) throw new Error("Enter the API key first.");
  if (provider === "anthropic") {
    const client = new Anthropic({ apiKey });
    const out: ModelInfo[] = [];
    try {
      for await (const m of client.models.list({ limit: 100 })) out.push({ id: m.id, name: m.display_name || m.id });
    } catch (error) {
      if (error instanceof Anthropic.AuthenticationError) throw new Error("Anthropic API key is not valid.");
      if (error instanceof Anthropic.APIError) throw new Error(`Anthropic API error ${error.status}: ${error.message}`);
      throw error;
    }
    return out;
  }
  if (provider === "gemini") {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000", { headers: { "x-goog-api-key": apiKey } });
    if (!res.ok) throw new Error(`Gemini error ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = (await res.json()) as { models?: { name: string; displayName?: string; supportedGenerationMethods?: string[] }[] };
    return (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent") && !NOT_TEXT.test(m.name))
      .map((m) => ({ id: m.name.replace(/^models\//, ""), name: m.displayName || m.name }));
  }
  const base = provider === "openai" ? "https://api.openai.com/v1" : baseUrl.replace(/\/$/, "");
  if (!base) throw new Error("Enter the base URL first.");
  const res = await fetch(`${base}/models`, { headers: { authorization: `Bearer ${apiKey}` } });
  if (!res.ok) throw new Error(`Model list error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { data?: { id: string; name?: string; created?: number }[] };
  return (data.data ?? [])
    .filter((m) => !NOT_TEXT.test(m.id))
    .sort((a, b) => (b.created ?? 0) - (a.created ?? 0) || a.id.localeCompare(b.id))
    .map((m) => ({ id: m.id, name: m.name || m.id }));
}
