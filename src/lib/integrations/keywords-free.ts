import "server-only";

export type FreeKeyword = { keyword: string; source: "autocomplete" | "bing"; impressions?: number };

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

// Patterns people type around a topic. Each one is a separate autocomplete request.
const PREFIXES = ["", "how to ", "best ", "what is ", "free "];
const SUFFIXES = [" for", " vs", " without", " example", " template", " tool", " alternative", " cost"];

async function suggest(q: string, hl: string, gl: string): Promise<string[]> {
  const url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=${encodeURIComponent(hl)}&gl=${encodeURIComponent(gl)}&q=${encodeURIComponent(q)}`;
  try {
    const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return [];
    const data = (await res.json()) as [string, string[]];
    return Array.isArray(data?.[1]) ? data[1] : [];
  } catch {
    return [];
  }
}

/** How many Autocomplete requests autocompleteIdeas makes for these seeds. */
export function autocompleteRequestCount(seeds: string[]): number {
  return seeds.slice(0, 8).filter((s) => s.trim()).length * (PREFIXES.length + SUFFIXES.length);
}

/**
 * Long-tail ideas from Google Autocomplete (free, no key, no search volumes).
 * Up to 8 seeds x 13 patterns; 4 requests at a time with a short pause to stay polite.
 */
export async function autocompleteIdeas(seeds: string[], languageCode: string, country: string): Promise<FreeKeyword[]> {
  const queries: string[] = [];
  for (const seed of seeds.slice(0, 8)) {
    const s = seed.trim().toLowerCase();
    if (!s) continue;
    for (const p of PREFIXES) queries.push(`${p}${s}`);
    for (const x of SUFFIXES) queries.push(`${s}${x}`);
  }
  const found = new Map<string, FreeKeyword>();
  for (let i = 0; i < queries.length; i += 4) {
    const batch = await Promise.all(queries.slice(i, i + 4).map((q) => suggest(q, languageCode || "en", country)));
    for (const list of batch) for (const k of list) found.set(k.toLowerCase(), { keyword: k.toLowerCase(), source: "autocomplete" });
    await new Promise((r) => setTimeout(r, 250));
  }
  return [...found.values()];
}

// ---------------- Bing Webmaster Tools (beta) ----------------

const BING = "https://ssl.bing.com/webmaster/api.svc/json";

async function bingGet<T>(apiKey: string, method: string, params: Record<string, string> = {}): Promise<T> {
  const qs = new URLSearchParams({ apikey: apiKey, ...params });
  const res = await fetch(`${BING}/${method}?${qs}`, { signal: AbortSignal.timeout(20_000) });
  const text = await res.text();
  if (!res.ok) throw new Error(`Bing Webmaster ${method} error ${res.status}: ${text.slice(0, 200)}`);
  const data = JSON.parse(text) as { d?: T };
  return data.d as T;
}

/** Related keywords with Bing impression counts (a demand signal). Bing data only. */
export async function bingRelatedKeywords(apiKey: string, seeds: string[], languageCode: string, country: string): Promise<FreeKeyword[]> {
  const end = new Date();
  const start = new Date(Date.now() - 90 * 86400_000);
  const language = `${languageCode || "en"}-${country.toUpperCase()}`;
  const out = new Map<string, FreeKeyword>();
  let lastError = "";
  for (const seed of seeds.slice(0, 8)) {
    try {
      const rows = await bingGet<{ Query: string; Impressions: number; BroadImpressions: number }[]>(apiKey, "GetRelatedKeywords", {
        q: seed,
        country,
        language,
        startDate: start.toISOString().slice(0, 10),
        endDate: end.toISOString().slice(0, 10),
      });
      for (const r of rows ?? []) {
        const k = r.Query.toLowerCase();
        const imp = Math.max(r.Impressions ?? 0, r.BroadImpressions ?? 0);
        if (!out.has(k) || (out.get(k)!.impressions ?? 0) < imp) out.set(k, { keyword: k, source: "bing", impressions: imp });
      }
    } catch (e) {
      lastError = (e as Error).message;
    }
  }
  if (out.size === 0 && lastError) throw new Error(lastError);
  return [...out.values()].sort((a, b) => (b.impressions ?? 0) - (a.impressions ?? 0));
}

export async function bingTest(apiKey: string, seed: string, languageCode: string, country: string) {
  const sites = await bingGet<{ Url: string; IsVerified: boolean }[]>(apiKey, "GetUserSites");
  const verified = (sites ?? []).filter((s) => s.IsVerified).map((s) => s.Url);
  let keywords = "";
  try {
    const kws = await bingRelatedKeywords(apiKey, [seed], languageCode, country);
    keywords = ` Keyword data works: ${kws.length} related keywords for "${seed}".`;
  } catch (e) {
    keywords = ` The key works, but keyword data failed: ${(e as Error).message}`;
  }
  return `Connected. ${verified.length} verified site(s): ${verified.slice(0, 3).join(", ") || "none"}.${keywords}`;
}
