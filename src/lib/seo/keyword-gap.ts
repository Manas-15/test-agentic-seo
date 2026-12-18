// Competitor keyword gaps. Pure code (no network, no server-only), so it can be tested on its own.

export type RankedKeyword = {
  keyword: string;
  volume: number | null;
  difficulty: number | null;
  cpc: number | null;
  intent: string | null;
  /** Where the domain ranks on Google for this keyword. */
  position: number;
  url: string;
};

/** missing: we do not rank in the top 100. weak: we rank, but below the top 20. behind: we are on page 1 or 2 but a competitor is clearly higher. */
export type GapKind = "missing" | "weak" | "behind";

export type KeywordGap = {
  keyword: string;
  volume: number | null;
  difficulty: number | null;
  cpc: number | null;
  intent: string | null;
  kind: GapKind;
  ourPosition: number | null;
  ourUrl: string;
  competitors: { domain: string; position: number; url: string }[];
  /** Higher is a better target: search volume, boosted when several competitors rank, reduced for hard keywords. */
  opportunity: number;
};

export const normalizeKw = (k: string) => k.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();

/** True when the keyword is a search for a competitor's own brand ("acme pricing"), which we cannot win and should not write for. */
export function isBranded(keyword: string, brands: { name: string; domain: string }[]): boolean {
  const k = ` ${normalizeKw(keyword)} `;
  return brands.some((b) => {
    const names = [b.name, b.domain.split(".")[0]].map(normalizeKw).filter((n) => n.length >= 4);
    return names.some((n) => k.includes(` ${n} `) || k.includes(` ${n.replace(/ /g, "")} `));
  });
}

export type GapOptions = {
  /** Competitor must rank at or above this position (default 20). */
  maxCompetitorPosition?: number;
  /** Ignore keywords with less search volume than this (default 30). Unknown volume is kept. */
  minVolume?: number;
  /** "behind" needs the competitor at least this many places above us (default 5). */
  behindBy?: number;
  /** Own brand names, so searches for our own brand are not listed as gaps. */
  ownBrands?: { name: string; domain: string }[];
  competitorBrands?: { name: string; domain: string }[];
};

/**
 * own: the keywords our site ranks for (keyword to best position and page).
 * competitors: what each competitor ranks for. Returns the gaps, best opportunity first.
 */
export function computeGaps(
  own: Map<string, { position: number; url: string }>,
  competitors: { domain: string; rows: RankedKeyword[] }[],
  opts: GapOptions = {},
): KeywordGap[] {
  const maxPos = opts.maxCompetitorPosition ?? 20;
  const minVolume = opts.minVolume ?? 30;
  const behindBy = opts.behindBy ?? 5;
  const brands = [...(opts.competitorBrands ?? []), ...(opts.ownBrands ?? [])];

  const byKeyword = new Map<string, KeywordGap>();
  for (const comp of competitors) {
    for (const r of comp.rows) {
      if (r.position > maxPos || r.position < 1) continue;
      if (r.volume != null && r.volume < minVolume) continue;
      const key = normalizeKw(r.keyword);
      if (!key || isBranded(key, brands)) continue;
      const ours = own.get(key);
      let kind: GapKind | null = null;
      if (!ours || ours.position > 100) kind = "missing";
      else if (ours.position > 20) kind = "weak";
      else if (ours.position - r.position >= behindBy) kind = "behind";
      if (!kind) continue;

      const cur = byKeyword.get(key);
      const entry = { domain: comp.domain, position: r.position, url: r.url };
      if (cur) {
        cur.competitors.push(entry);
        cur.volume = cur.volume ?? r.volume;
        cur.difficulty = cur.difficulty ?? r.difficulty;
      } else {
        byKeyword.set(key, {
          keyword: r.keyword,
          volume: r.volume,
          difficulty: r.difficulty,
          cpc: r.cpc,
          intent: r.intent,
          kind,
          ourPosition: ours && ours.position <= 100 ? ours.position : null,
          ourUrl: ours?.url ?? "",
          competitors: [entry],
          opportunity: 0,
        });
      }
    }
  }
  const gaps = [...byKeyword.values()];
  for (const g of gaps) {
    g.competitors.sort((a, b) => a.position - b.position);
    const base = g.volume ?? 20;
    const hard = g.difficulty == null ? 0.7 : 1 - Math.min(100, g.difficulty) / 150;
    const boost = 1 + 0.5 * (g.competitors.length - 1);
    // A keyword we already rank for is easier than one we have no page for.
    const ease = g.kind === "missing" ? 1 : g.kind === "weak" ? 1.2 : 1.4;
    g.opportunity = Math.round(base * boost * hard * ease);
  }
  return gaps.sort((a, b) => b.opportunity - a.opportunity);
}
