import "server-only";
import { LlmHttpError, parseRetryAfter, withRetry } from "@/lib/llm-retry";

export type AssistantAnswer = {
  engine: "chatgpt" | "gemini";
  model: string;
  text: string;
  citations: { url: string; title: string; domain: string }[];
  usage: { inputTokens: number; outputTokens: number };
  searches: number;
};

const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

/** Asks ChatGPT (OpenAI Responses API) with web search on, like a user in the ChatGPT app. */
async function askChatGptOnce(apiKey: string, model: string, prompt: string, country: string): Promise<AssistantAnswer> {
  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({
      model,
      input: prompt,
      tools: [{ type: "web_search", user_location: { type: "approximate", country: country.toUpperCase() } }],
      // Each web search adds the pages it read to the input tokens, so cap searches and reasoning to keep a check cheap.
      max_tool_calls: 1,
      ...(/^(gpt-5|o\d)/.test(model) ? { reasoning: { effort: "low" } } : {}),
      max_output_tokens: 2000,
    }),
    signal: AbortSignal.timeout(180_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    model?: string;
    output?: { type: string; content?: { type: string; text?: string; annotations?: { type: string; url?: string; title?: string }[] }[] }[];
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  if (!res.ok) throw new LlmHttpError(`OpenAI: ${data.error?.message ?? res.status}`, res.status, parseRetryAfter(res.headers.get("retry-after")));
  let text = "";
  const citations: AssistantAnswer["citations"] = [];
  let searches = 0;
  for (const item of data.output ?? []) {
    if (item.type === "web_search_call") searches++;
    for (const c of item.content ?? []) {
      if (c.type !== "output_text") continue;
      text += c.text ?? "";
      for (const a of c.annotations ?? []) {
        if (a.type === "url_citation" && a.url) citations.push({ url: a.url, title: a.title ?? "", domain: hostOf(a.url) });
      }
    }
  }
  return {
    engine: "chatgpt",
    model: data.model ?? model,
    text,
    citations,
    usage: { inputTokens: data.usage?.input_tokens ?? 0, outputTokens: data.usage?.output_tokens ?? 0 },
    searches,
  };
}

/** Asks Gemini with Google Search grounding on. Source links are Google redirects, so the domain comes from the title. */
async function askGeminiOnce(apiKey: string, model: string, prompt: string): Promise<AssistantAnswer> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": apiKey, "content-type": "application/json" },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], tools: [{ google_search: {} }] }),
    signal: AbortSignal.timeout(180_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    modelVersion?: string;
    candidates?: {
      content?: { parts?: { text?: string }[] };
      groundingMetadata?: { webSearchQueries?: string[]; groundingChunks?: { web?: { uri?: string; title?: string } }[] };
    }[];
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; toolUsePromptTokenCount?: number };
  };
  if (!res.ok) throw new LlmHttpError(`Gemini: ${data.error?.message ?? res.status}`, res.status, parseRetryAfter(res.headers.get("retry-after")));
  const cand = data.candidates?.[0];
  const text = (cand?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  const citations = (cand?.groundingMetadata?.groundingChunks ?? [])
    .map((c) => c.web)
    .filter((w): w is { uri?: string; title?: string } => Boolean(w))
    .map((w) => {
      const title = (w.title ?? "").trim();
      const domain = /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(title) ? title.replace(/^www\./, "").toLowerCase() : hostOf(w.uri ?? "");
      return { url: w.uri ?? "", title, domain };
    });
  const u = data.usageMetadata ?? {};
  return {
    engine: "gemini",
    model: data.modelVersion ?? model,
    text,
    citations,
    usage: { inputTokens: (u.promptTokenCount ?? 0) + (u.toolUsePromptTokenCount ?? 0), outputTokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) },
    searches: cand?.groundingMetadata?.webSearchQueries?.length ?? 0,
  };
}

export type Brand = { name: string; domain: string };

/** Reads the competitors field ("Name - URL" per line, or names) into names and domains. */
export function parseCompetitors(field: string): Brand[] {
  return field
    .split(/\n|;/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const url = line.match(/https?:\/\/[^\s)\]>,]+|[a-z0-9-]+\.[a-z]{2,}(\/[^\s)\]>,]*)?/i)?.[0] ?? "";
      const name = line
        .replace(url, "")
        .replace(/[\s\-–(),:|]+$/g, "")
        .replace(/^\s*[-*]\s*/, "")
        .trim();
      const domain = url ? hostOf(url.startsWith("http") ? url : `https://${url}`) : "";
      return { name: name || domain.split(".")[0], domain };
    })
    .filter((b) => b.name.length > 1);
}

function mentions(text: string, brand: Brand): boolean {
  const t = text.toLowerCase();
  const name = brand.name.toLowerCase();
  const root = brand.domain.split(".")[0];
  const word = (w: string) => w.length > 2 && new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`, "i").test(t);
  return word(name) || (brand.domain ? t.includes(brand.domain) || word(root) : false);
}

/** Did the answer name or cite the site, and which competitors did it name or cite? */
export function analyzeAnswer(answer: AssistantAnswer, site: Brand, competitors: Brand[]) {
  const citedDomains = [...new Set(answer.citations.map((c) => c.domain).filter(Boolean))];
  const isSite = (d: string) => d === site.domain || d.endsWith(`.${site.domain}`);
  const cited = citedDomains.some(isSite);
  const mentioned = mentions(answer.text, site) || cited;
  const named = competitors
    .filter((c) => mentions(answer.text, c) || (c.domain && citedDomains.some((d) => d === c.domain || d.endsWith(`.${c.domain}`))))
    .map((c) => c.name);
  return {
    mentioned,
    cited,
    citedDomains,
    citedUrls: answer.citations.filter((c) => isSite(c.domain)).map((c) => c.url),
    competitors: named,
  };
}

/** Each check is retried (3 tries) when the provider is rate limiting or overloaded. */
export const askChatGpt = (...args: Parameters<typeof askChatGptOnce>) => withRetry(() => askChatGptOnce(...args), { attempts: 3 });
export const askGemini = (...args: Parameters<typeof askGeminiOnce>) => withRetry(() => askGeminiOnce(...args), { attempts: 3 });
