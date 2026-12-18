import "server-only";

export type KeywordIdea = {
  keyword: string;
  volume: number | null;
  difficulty: number | null;
  cpc: number | null;
  intent: string | null;
};

export type SerpResult = { rank: number; title: string; url: string; domain: string; description: string };

type Creds = { login: string; password: string };

async function post<T>(creds: Creds, path: string, body: unknown): Promise<T> {
  const res = await fetch(`${process.env.DATAFORSEO_API_BASE || "https://api.dataforseo.com/v3"}/${path}`, {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${creds.login}:${creds.password}`).toString("base64")}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`DataForSEO HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as {
    status_code: number;
    status_message: string;
    tasks?: { status_code: number; status_message: string; result?: T[] }[];
  };
  if (data.status_code !== 20000) throw new Error(`DataForSEO: ${data.status_message}`);
  const task = data.tasks?.[0];
  if (!task || task.status_code !== 20000) throw new Error(`DataForSEO task: ${task?.status_message ?? "no task"}`);
  return (task.result?.[0] ?? ({} as T)) as T;
}

/** Keyword ideas with volume and difficulty from DataForSEO Labs. */
export async function keywordIdeas(
  creds: Creds,
  seeds: string[],
  market: { locationName: string; languageCode: string },
  limit = 150,
): Promise<KeywordIdea[]> {
  if (seeds.length === 0) return [];
  type Item = {
    keyword: string;
    keyword_info?: { search_volume?: number; cpc?: number };
    keyword_properties?: { keyword_difficulty?: number };
    search_intent_info?: { main_intent?: string };
  };
  const result = await post<{ items?: Item[] }>(creds, "dataforseo_labs/google/keyword_ideas/live", [
    {
      keywords: seeds.slice(0, 20),
      location_name: market.locationName,
      language_code: market.languageCode,
      limit,
      include_serp_info: false,
      order_by: ["keyword_info.search_volume,desc"],
    },
  ]);
  return (result.items ?? []).map((i) => ({
    keyword: i.keyword,
    volume: i.keyword_info?.search_volume ?? null,
    difficulty: i.keyword_properties?.keyword_difficulty ?? null,
    cpc: i.keyword_info?.cpc ?? null,
    intent: i.search_intent_info?.main_intent ?? null,
  }));
}

/** Live top-10 organic SERP for one keyword. */
export async function serp(
  creds: Creds,
  keyword: string,
  market: { locationName: string; languageCode: string },
): Promise<{ results: SerpResult[]; features: string[] }> {
  type Item = { type: string; rank_absolute?: number; title?: string; url?: string; domain?: string; description?: string };
  const result = await post<{ items?: Item[]; item_types?: string[] }>(creds, "serp/google/organic/live/advanced", [
    { keyword, location_name: market.locationName, language_code: market.languageCode, depth: 10 },
  ]);
  const results = (result.items ?? [])
    .filter((i) => i.type === "organic")
    .slice(0, 10)
    .map((i) => ({
      rank: i.rank_absolute ?? 0,
      title: i.title ?? "",
      url: i.url ?? "",
      domain: i.domain ?? "",
      description: (i.description ?? "").slice(0, 300),
    }));
  return { results, features: result.item_types ?? [] };
}

export async function dataforseoTest(creds: Creds) {
  const res = await fetch("https://api.dataforseo.com/v3/appendix/user_data", {
    headers: { authorization: `Basic ${Buffer.from(`${creds.login}:${creds.password}`).toString("base64")}` },
  });
  if (!res.ok) throw new Error(`DataForSEO HTTP ${res.status}`);
  const data = (await res.json()) as { tasks?: { result?: { money?: { balance?: number } }[] }[] };
  const balance = data.tasks?.[0]?.result?.[0]?.money?.balance;
  return `Connected. Balance: ${balance ?? "unknown"} USD.`;
}

/** Exact monthly Google search volume for a list of keywords (Google Ads data). */
export async function searchVolume(
  creds: Creds,
  keywords: string[],
  market: { locationName: string; languageCode: string },
): Promise<Map<string, number>> {
  const list = [...new Set(keywords.map((k) => k.toLowerCase().trim()).filter(Boolean))].slice(0, 1000);
  if (!list.length) return new Map();
  type Item = { keyword: string; search_volume: number | null };
  const res = await fetch("https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live", {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${creds.login}:${creds.password}`).toString("base64")}`,
      "content-type": "application/json",
    },
    body: JSON.stringify([{ keywords: list, location_name: market.locationName, language_code: market.languageCode }]),
  });
  if (!res.ok) throw new Error(`DataForSEO HTTP ${res.status}`);
  const data = (await res.json()) as { tasks?: { status_code: number; status_message: string; result?: Item[] }[] };
  const task = data.tasks?.[0];
  if (!task || task.status_code !== 20000) throw new Error(`DataForSEO: ${task?.status_message ?? "no task"}`);
  return new Map((task.result ?? []).filter((r) => r.search_volume != null).map((r) => [r.keyword.toLowerCase(), r.search_volume as number]));
}

/**
 * Keywords a domain ranks for on Google, with volume and the page that ranks (DataForSEO Labs "ranked keywords").
 * Best volume first. Costs a little per request and per keyword returned, billed to the site's own DataForSEO account.
 */
export async function rankedKeywords(
  creds: Creds,
  domain: string,
  market: { locationName: string; languageCode: string },
  opts: { limit?: number; maxPosition?: number; minVolume?: number } = {},
): Promise<RankedKeywordRow[]> {
  type Item = {
    keyword_data?: {
      keyword?: string;
      keyword_info?: { search_volume?: number | null; cpc?: number | null };
      keyword_properties?: { keyword_difficulty?: number | null };
      search_intent_info?: { main_intent?: string | null };
    };
    ranked_serps_element?: { serp_item?: { rank_group?: number; rank_absolute?: number; url?: string; relative_url?: string } };
  };
  const filters: unknown[] = [["ranked_serps_element.serp_item.rank_group", "<=", opts.maxPosition ?? 100]];
  if (opts.minVolume) filters.push("and", ["keyword_data.keyword_info.search_volume", ">=", opts.minVolume]);
  const result = await post<{ items?: Item[] }>(creds, "dataforseo_labs/google/ranked_keywords/live", [
    {
      target: domain,
      location_name: market.locationName,
      language_code: market.languageCode,
      limit: opts.limit ?? 300,
      ignore_synonyms: true,
      filters,
      order_by: ["keyword_data.keyword_info.search_volume,desc"],
    },
  ]);
  const rows: RankedKeywordRow[] = [];
  for (const i of result.items ?? []) {
    const k = i.keyword_data;
    const s = i.ranked_serps_element?.serp_item;
    if (!k?.keyword || !s) continue;
    rows.push({
      keyword: k.keyword,
      volume: k.keyword_info?.search_volume ?? null,
      difficulty: k.keyword_properties?.keyword_difficulty ?? null,
      cpc: k.keyword_info?.cpc ?? null,
      intent: k.search_intent_info?.main_intent ?? null,
      position: s.rank_group ?? s.rank_absolute ?? 0,
      url: s.url ?? "",
    });
  }
  return rows;
}

export type RankedKeywordRow = { keyword: string; volume: number | null; difficulty: number | null; cpc: number | null; intent: string | null; position: number; url: string };
