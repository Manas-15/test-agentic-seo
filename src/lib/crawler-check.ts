import { lookup } from "node:dns/promises";
import net from "node:net";

// Crawlers that AI answer tools and search engines send. Purposes are summarised from each company's crawler notes;
// companies change these, so the page links to the owners' own documentation.
export const AI_CRAWLERS = [
  { agent: "OAI-SearchBot", owner: "OpenAI", purpose: "Finds pages for ChatGPT search results." },
  { agent: "ChatGPT-User", owner: "OpenAI", purpose: "Opens a page when a ChatGPT user asks for it." },
  { agent: "GPTBot", owner: "OpenAI", purpose: "Collects content used to improve OpenAI models." },
  { agent: "PerplexityBot", owner: "Perplexity", purpose: "Finds pages for Perplexity answers." },
  { agent: "Perplexity-User", owner: "Perplexity", purpose: "Opens a page when a Perplexity user asks for it." },
  { agent: "ClaudeBot", owner: "Anthropic", purpose: "Collects content used to train Claude models." },
  { agent: "Claude-SearchBot", owner: "Anthropic", purpose: "Finds pages to improve Claude search results." },
  { agent: "Claude-User", owner: "Anthropic", purpose: "Opens a page when a Claude user asks for it." },
  { agent: "Googlebot", owner: "Google", purpose: "Crawls pages for Google Search." },
  { agent: "Google-Extended", owner: "Google", purpose: "Controls use of your content for Gemini. It does not affect Google Search rankings." },
  { agent: "Bingbot", owner: "Microsoft", purpose: "Crawls pages for Bing, which Microsoft Copilot also draws on." },
  { agent: "Applebot-Extended", owner: "Apple", purpose: "Controls use of your content for Apple Intelligence." },
  { agent: "CCBot", owner: "Common Crawl", purpose: "Collects a public web archive that many AI projects use." },
  { agent: "Meta-ExternalAgent", owner: "Meta", purpose: "Fetches content for Meta's AI products." },
] as const;

export type Rule = { type: "allow" | "disallow"; path: string };
export type Group = { agents: string[]; rules: Rule[] };

/** Splits robots.txt into groups. Consecutive User-agent lines share one group. */
export function parseRobots(text: string): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if ((key === "allow" || key === "disallow") && value) current.rules.push({ type: key, path: value });
  }
  return groups;
}

export type CrawlStatus = "allowed" | "partly" | "blocked";
export type CrawlVerdict = { agent: string; status: CrawlStatus; matched: "own" | "all" | "none"; detail: string };

/** Decides whether a crawler may open the home page, using its own group if one exists, otherwise the * group. */
export function judgeCrawler(agent: string, groups: Group[]): CrawlVerdict {
  const name = agent.toLowerCase();
  const own = groups.find((g) => g.agents.includes(name));
  const shared = groups.find((g) => g.agents.includes("*"));
  const group = own ?? shared;
  const matched = own ? "own" : shared ? "all" : "none";
  if (!group) return { agent, status: "allowed", matched, detail: "No rule names this crawler, so it may visit." };

  const homeAllowed = group.rules.some((r) => r.type === "allow" && r.path === "/");
  const blocksHome = group.rules.some((r) => r.type === "disallow" && r.path === "/");
  const blocksSome = group.rules.some((r) => r.type === "disallow" && r.path !== "/");
  if (blocksHome && !homeAllowed) {
    return { agent, status: "blocked", matched, detail: "Blocked from the whole site." };
  }
  if (blocksSome) {
    return { agent, status: "partly", matched, detail: "Allowed on the home page, but some folders are blocked." };
  }
  return { agent, status: "allowed", matched, detail: "Allowed on the whole site." };
}

// IPv4-mapped IPv6 (::ffff:...) is refused outright: "::ffff:127.0.0.1" reaches the same host as 127.0.0.1,
// and matching its IPv4 part would mean parsing both the dotted and the hex forms.
const PRIVATE = [/^10\./, /^127\./, /^0\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./, /^::/, /^fc/i, /^fd/i, /^fe80/i];

/** Refuses hosts that point at private or local addresses, so the checker cannot be used to probe internal services. */
export async function assertPublicHost(hostname: string) {
  if (hostname === "localhost" || hostname.endsWith(".local") || hostname.endsWith(".internal")) throw new Error("That address is not public.");
  const addresses = net.isIP(hostname) ? [{ address: hostname }] : await lookup(hostname, { all: true });
  for (const a of addresses) {
    if (PRIVATE.some((re) => re.test(a.address))) throw new Error("That address is not public.");
  }
}

export type RobotsFetch = { ok: true; origin: string; text: string | null } | { ok: false; error: string };

const MAX_BYTES = 500_000;

/** Reads https://site/robots.txt. A missing file counts as "no rules" (text null). Follows at most three redirects, each on a public host. */
export async function fetchRobots(input: string): Promise<RobotsFetch> {
  const raw = input.trim();
  if (!raw) return { ok: false, error: "Enter your website address." };
  let url: URL;
  try {
    url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
  } catch {
    return { ok: false, error: "That does not look like a website address." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, error: "Use a web address (http or https)." };
  const origin = `${url.protocol}//${url.host}`;
  let target = new URL("/robots.txt", origin);

  try {
    for (let hop = 0; hop < 4; hop++) {
      await assertPublicHost(target.hostname);
      const res = await fetch(target, { redirect: "manual", signal: AbortSignal.timeout(60_000), headers: { "user-agent": "AgenticSEO-checker" } });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        target = new URL(res.headers.get("location")!, target);
        continue;
      }
      if (res.status === 404 || res.status === 410) return { ok: true, origin, text: null };
      if (!res.ok) return { ok: false, error: `Your robots.txt returned an error (${res.status}). Fix the server, then check again.` };
      const text = (await res.text()).slice(0, MAX_BYTES);
      return { ok: true, origin, text };
    }
    return { ok: false, error: "Too many redirects while reading robots.txt." };
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    if (message === "That address is not public.") return { ok: false, error: message };
    const name = e instanceof Error ? e.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      return { ok: false, error: "The website took longer than 60 seconds to respond, so the check stopped. It may be slow right now or blocking automated visits. Try again in a few minutes." };
    }
    return { ok: false, error: "Could not reach that website. Check the address and try again." };
  }
}
