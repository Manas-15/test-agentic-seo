import "server-only";
import type { Ticket } from "@/db/schema";
import { fetchPageText } from "@/lib/integrations/sitemap";
import { ARTICLE_MAX_WORDS } from "@/lib/qa/limits";
import { ctaUrls, type AgentContext } from "./context";
import { docUrls, ticketNeedsImage } from "./content-context";

export type Preflight = {
  /** Lines for the activity log. */
  log: string[];
  /** A block for the writer's prompt. */
  prompt: string;
  /** Words the finished article should aim for. */
  targetWords: number;
};

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/**
 * Before a fresh article is written: look at the page it will replace, decide whether it needs a cover,
 * and list the numbers and settings QA will check, so the first draft is written to pass.
 * It reads one web page and changes nothing.
 */
export async function preflightWrite(ctx: AgentContext, ticket: Ticket): Promise<Preflight> {
  const { config } = ctx;
  const min = config.qa.minWords;
  const log: string[] = [];
  const lines: string[] = [];
  // Aim a little over the minimum, never near the maximum.
  let targetWords = Math.min(ARTICLE_MAX_WORDS - 300, Math.max(min + 150, 1100));

  // 1. The page to improve.
  const isRefresh = ["refresh", "snippet", "internal_links"].includes(ticket.type);
  if (ticket.targetUrl) {
    const page = await fetchPageText(ticket.targetUrl, 60000).catch(() => null);
    if (!page || !page.text) {
      log.push(`Page to improve ${ticket.targetUrl}: could not be opened.`);
      lines.push(`- The page to improve (${ticket.targetUrl}) could not be opened. Write a complete page for that address; do not assume any existing text.`);
    } else {
      const n = words(page.text);
      const hasTldr = /tl;?dr/i.test(page.text.slice(0, 2500));
      const hasFaq = /^#{2,3}\s.*(faq|frequently asked)/im.test(page.text);
      log.push(`Page to improve ${ticket.targetUrl}: opens, "${page.title.slice(0, 80)}", about ${n} words, ${hasTldr ? "has" : "no"} TL;DR, ${hasFaq ? "has" : "no"} FAQ.`);
      lines.push(`- The page to improve opens. Its current title is "${page.title}". It has about ${n} words, ${hasTldr ? "a TL;DR" : "no TL;DR"} and ${hasFaq ? "an FAQ" : "no FAQ"}.`);
      if (n > ARTICLE_MAX_WORDS - 100) {
        targetWords = Math.min(ARTICLE_MAX_WORDS - 300, targetWords + 300);
        log.push(`The page has ${n} words, over the ${ARTICLE_MAX_WORDS} limit. The refresh must be shorter.`);
        lines.push(`- The current page is longer than the ${ARTICLE_MAX_WORDS}-word limit QA enforces. Condense it: keep what answers the keyword, cut repeated and side topics, and finish under ${ARTICLE_MAX_WORDS - 200} words.`);
      } else if (n < min) {
        lines.push(`- The current page is shorter than the ${min}-word minimum. Add useful on-topic depth until the article has at least ${min} words.`);
      }
      if (isRefresh && !hasTldr) lines.push("- The page has no TL;DR, so the new article must open with one.");
    }
  } else if (isRefresh) {
    log.push("This refresh has no Page to improve address.");
    lines.push("- This refresh has no page address. Write it as a complete new page.");
  }

  // 2. The cover. Every ticket gets one: the page's own image when it has a Page to improve, otherwise a generated cover.
  if (ticket.targetUrl) {
    log.push("Cover: the page to improve keeps the image it already shows. Only when it shows none is a cover made from the title.");
    lines.push("- The article's top image is the cover of the page to improve when that page has one, otherwise a cover made from the title. Either way it counts as the image QA asks for. Do not add a hero image yourself.");
  } else {
    log.push("Cover: a cover with the article title is made automatically.");
    lines.push(`- A cover with the article title is made automatically and counts as the ${config.qa.minImages} image QA asks for. Do not add a hero image yourself.`);
  }
  // A product screenshot is needed only where the old rule asked for one (not for link or snippet edits or a refresh of a bare page).
  if (!(await ticketNeedsImage(ticket))) {
    lines.push("- This ticket needs no product screenshot. Keep the body free of extra images.");
  }

  // 3. Settings QA depends on.
  const gaps: string[] = [];
  if (!ctaUrls(config).length) {
    gaps.push("no call to action is set");
    lines.push("- No call-to-action URL is set in Settings. End with a link to the most relevant converting page from the list of real pages.");
  }
  const profileEmpty = !(config.business.description ?? "").trim() && !(config.business.products ?? "").trim();
  if (profileEmpty) {
    gaps.push("the business profile (description, products) is empty");
    lines.push(`- The business profile is empty, so nothing is known about ${ctx.site.name}. The only thing you may say about it is its name and that the reader can try it on their own data. Do not say what it keeps, saves, shares, connects to, exports, charges or supports.`);
  }
  if (!(config.business.productFacts ?? "").trim()) {
    gaps.push("approved product facts are empty");
    lines.push("- The approved product facts are empty. Write no price, plan, limit, trial, integration or feature claim about the product that is not in the brief. Describe the product only in general terms the brief already uses.");
  }
  if (!docUrls(ctx).length) {
    gaps.push("no documentation pages are set");
    lines.push("- No documentation pages are set. Make no privacy, security or data-handling claim, because QA needs a link to the business's own docs next to each one.");
  }
  if (gaps.length) log.push(`Settings gaps that QA will notice: ${gaps.join("; ")}. The writer is told to write around them.`);

  // 4. The numbers.
  lines.push(
    `- Length: aim for about ${targetWords} words (QA needs ${min} to ${ARTICLE_MAX_WORDS}). Open with "## TL;DR", end with "## FAQ" (### per question), keep the primary keyword in the first 100 words, link at least 2 real internal pages, reading grade ${config.qa.maxReadingGrade} or lower${config.qa.banEmDash ? ", no em or en dashes" : ""}.`,
  );
  log.push(`Target: about ${targetWords} words, TL;DR first, FAQ last.`);

  return {
    log,
    targetWords,
    prompt: `# Pre-write check (the first draft must pass QA, so follow every line)\n${lines.join("\n")}`,
  };
}
