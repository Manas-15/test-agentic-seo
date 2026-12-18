import "server-only";
import type { SerpProvider, SiteConfig, SiteSecrets } from "@/lib/site-config";
import { countryCode } from "@/lib/site-config";
import { serp as dataforseoSerp, type SerpResult } from "./dataforseo";

export type SerpData = { provider: SerpProvider; results: SerpResult[]; features: string[]; questions: string[] };

const domainOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

/** Which SERP service this site will use, or null when none is available. */
export function resolveSerpProvider(config: SiteConfig, secrets: SiteSecrets): Exclude<SerpProvider, "auto" | "none"> | null {
  const has = {
    serpapi: Boolean(secrets.serpapiKey),
    serper: Boolean(secrets.serperKey),
    brave: Boolean(secrets.braveKey),
    dataforseo: Boolean(secrets.dataforseoLogin && secrets.dataforseoPassword),
  };
  const p = config.serp.provider;
  if (p === "none") return null;
  if (p !== "auto") return has[p] ? p : null;
  return (["serpapi", "serper", "brave", "dataforseo"] as const).find((x) => has[x]) ?? null;
}

async function serpapi(key: string, keyword: string, gl: string, hl: string): Promise<SerpData> {
  const qs = new URLSearchParams({ engine: "google", q: keyword, gl, hl, num: "10", api_key: key });
  const res = await fetch(`https://serpapi.com/search.json?${qs}`, { signal: AbortSignal.timeout(45_000) });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    organic_results?: { position: number; title: string; link: string; snippet?: string }[];
    related_questions?: { question: string }[];
    [k: string]: unknown;
  };
  if (!res.ok || data.error) throw new Error(`SerpApi: ${data.error ?? res.status}`);
  return {
    provider: "serpapi",
    results: (data.organic_results ?? []).slice(0, 10).map((r) => ({
      rank: r.position,
      title: r.title,
      url: r.link,
      domain: domainOf(r.link),
      description: (r.snippet ?? "").slice(0, 300),
    })),
    features: Object.keys(data).filter((k) => /answer_box|related_questions|knowledge_graph|top_stories|inline_videos|local_results|shopping|ai_overview/.test(k)),
    questions: (data.related_questions ?? []).map((q) => q.question).slice(0, 8),
  };
}

async function serper(key: string, keyword: string, gl: string, hl: string): Promise<SerpData> {
  const res = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: { "x-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ q: keyword, gl, hl, num: 10 }),
    signal: AbortSignal.timeout(45_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    message?: string;
    organic?: { position: number; title: string; link: string; snippet?: string }[];
    peopleAlsoAsk?: { question: string }[];
    [k: string]: unknown;
  };
  if (!res.ok) throw new Error(`Serper: ${data.message ?? res.status}`);
  return {
    provider: "serper",
    results: (data.organic ?? []).slice(0, 10).map((r) => ({
      rank: r.position,
      title: r.title,
      url: r.link,
      domain: domainOf(r.link),
      description: (r.snippet ?? "").slice(0, 300),
    })),
    features: Object.keys(data).filter((k) => /answerBox|peopleAlsoAsk|knowledgeGraph|topStories|videos|places|shopping/.test(k)),
    questions: (data.peopleAlsoAsk ?? []).map((q) => q.question).slice(0, 8),
  };
}

async function brave(key: string, keyword: string, country: string): Promise<SerpData> {
  const qs = new URLSearchParams({ q: keyword, country, count: "10" });
  const res = await fetch(`https://api.search.brave.com/res/v1/web/search?${qs}`, {
    headers: { "x-subscription-token": key, accept: "application/json" },
    signal: AbortSignal.timeout(45_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { detail?: string };
    web?: { results?: { title: string; url: string; description?: string }[] };
    faq?: { results?: { question: string }[] };
    [k: string]: unknown;
  };
  if (!res.ok) throw new Error(`Brave Search: ${data.error?.detail ?? res.status}`);
  return {
    provider: "brave",
    results: (data.web?.results ?? []).slice(0, 10).map((r, i) => ({
      rank: i + 1,
      title: r.title.replace(/<[^>]+>/g, ""),
      url: r.url,
      domain: domainOf(r.url),
      description: (r.description ?? "").replace(/<[^>]+>/g, "").slice(0, 300),
    })),
    features: Object.keys(data).filter((k) => /faq|discussions|videos|news|locations|infobox/.test(k)),
    questions: (data.faq?.results ?? []).map((q) => q.question).slice(0, 8),
  };
}

/** Top-10 search results for a keyword with the site's chosen service. */
export async function fetchSerp(config: SiteConfig, secrets: SiteSecrets, keyword: string, force?: SerpProvider): Promise<SerpData | null> {
  const provider = force && force !== "auto" ? force : resolveSerpProvider(config, secrets);
  const gl = countryCode(config.market.locationName);
  const hl = config.market.languageCode || "en";
  switch (provider) {
    case "serpapi":
      if (!secrets.serpapiKey) throw new Error("No SerpApi key.");
      return serpapi(secrets.serpapiKey, keyword, gl, hl);
    case "serper":
      if (!secrets.serperKey) throw new Error("No Serper key.");
      return serper(secrets.serperKey, keyword, gl, hl);
    case "brave":
      if (!secrets.braveKey) throw new Error("No Brave Search key.");
      return brave(secrets.braveKey, keyword, gl);
    case "dataforseo": {
      if (!secrets.dataforseoLogin || !secrets.dataforseoPassword) throw new Error("No DataForSEO login.");
      const r = await dataforseoSerp({ login: secrets.dataforseoLogin, password: secrets.dataforseoPassword }, keyword, config.market);
      return { provider: "dataforseo", results: r.results, features: r.features, questions: [] };
    }
    default:
      return null;
  }
}
