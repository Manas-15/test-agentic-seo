"use server";

import { AI_CRAWLERS, type CrawlVerdict, fetchRobots, judgeCrawler, parseRobots } from "@/lib/crawler-check";

// Public, free checker. It reads the public robots.txt of the address given and saves nothing.
export type CrawlerState = {
  error?: string;
  result?: { origin: string; hasFile: boolean; verdicts: (CrawlVerdict & { owner: string; purpose: string })[] };
} | null;

export async function checkCrawlersAction(_: CrawlerState, fd: FormData): Promise<CrawlerState> {
  const site = String(fd.get("site") ?? "");
  const fetched = await fetchRobots(site);
  if (!fetched.ok) return { error: fetched.error };

  const groups = fetched.text === null ? [] : parseRobots(fetched.text);
  const verdicts = AI_CRAWLERS.map((c) => ({ ...judgeCrawler(c.agent, groups), owner: c.owner, purpose: c.purpose }));
  return { result: { origin: fetched.origin, hasFile: fetched.text !== null, verdicts } };
}
