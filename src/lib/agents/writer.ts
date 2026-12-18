import "server-only";
import { and, desc, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { schema } from "@/db";
import type { Article, ArticleImage, QaReport, Ticket } from "@/db/schema";
import { extractJson } from "@/lib/llm";
import { ensureBlogCover, existingPageCover } from "@/lib/blog-cover-store";
import { screenshotsAvailable, takeSiteScreenshot } from "@/lib/integrations/screenshots";
import { fetchPageText, urlPath } from "@/lib/integrations/sitemap";
import { comparisonRulesFor, writerOutputFor, writerSystemFor } from "./prompts";
import { ARTICLE_MAX_WORDS, META_TITLE_MAX_CHARS, TITLE_MAX_CHARS } from "@/lib/qa/limits";
import { proseFromMarkdown, type CheckInput } from "@/lib/qa/checks";
import { autoFixDraft, removeExtraTldr } from "@/lib/qa/autofix";
import { quotedFindings, removeUnsupportedSentences, sentencesOf } from "@/lib/qa/unsupported";
import { exactTitleIn, approvedMetaTitleIn, approvedMetaDescriptionIn, replacedTitleIn, extraApprovedText, canonicalizeLinks, docUrls, screenshotFailedIn, titleFactErrorSaid, isHowTo, keepsTitleFor, libraryImages, livePages, overlappingPages, targetPageTraffic, ticketNeedsImage, isPageUrl, pagePerformance, latestPagePerformance, performanceBrief, describePerformance } from "./content-context";
import { buildCheckRules } from "./qa";
import { buildAsks } from "@/lib/qa/asks";
import { preflightWrite } from "./preflight";
import { businessBrief, type AgentContext } from "./context";
import { applyPatch, joinSections, parsePatchAnswer, patchSize, splitSections } from "./sections";

const MetaSchema = z.object({
  title: z.string().min(5),
  slug: z.string().min(2),
  metaTitle: z.string().default(""),
  metaDescription: z.string().default(""),
  excerpt: z.string().default(""),
  faq: z.array(z.object({ question: z.string(), answer: z.string() })).default([]),
  schemaType: z.string().default("Article"),
  notes: z.string().default(""),
});

const MAX_SCREENSHOTS = 6;

export function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/**
 * Splits the writer answer into the <meta> JSON and the <article> Markdown.
 * The meta block runs to the <article> tag (not to the first "</meta>", which can appear inside notes),
 * and the article runs to the last "</article>".
 */
export function parseWriterOutput(raw: string) {
  const metaStart = raw.search(/<meta>/i);
  const articleStart = raw.search(/<article>/i);
  if (metaStart === -1 || articleStart === -1 || articleStart < metaStart) {
    throw new Error("Writer output is missing the <meta> or <article> block.");
  }
  const metaRaw = raw
    .slice(metaStart + "<meta>".length, articleStart)
    .trim()
    .replace(/<\/meta>\s*$/i, "");
  const afterArticle = raw.slice(articleStart + "<article>".length);
  const close = afterArticle.toLowerCase().lastIndexOf("</article>");
  const body = (close === -1 ? afterArticle : afterArticle.slice(0, close)).trim();
  if (!body) throw new Error("Writer output has an empty <article> block.");
  let json: unknown;
  try {
    json = extractJson(metaRaw);
  } catch (e) {
    throw new Error(`The <meta> JSON from the writer is not valid (${(e as Error).message}). Start: ${metaRaw.slice(0, 120)}`);
  }
  const meta = MetaSchema.safeParse(json);
  if (!meta.success) throw new Error(`The <meta> JSON from the writer is missing fields: ${meta.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  return { meta: meta.data, body };
}

/** Replaces ![alt](screenshot:URL) with captured assets. Removes images we cannot capture. */
async function resolveScreenshots(ctx: AgentContext, body: string): Promise<{ body: string; images: ArticleImage[]; notes: string[] }> {
  const images: ArticleImage[] = [];
  const notes: string[] = [];
  const re = /!\[([^\]]*)\]\(screenshot:([^)\s]+)\)/g;
  const matches = [...body.matchAll(re)];
  const available = screenshotsAvailable(ctx.config, ctx.secrets);
  let out = body;
  let count = 0;
  for (const m of matches) {
    const [full, alt, url] = m;
    if (!available || count >= MAX_SCREENSHOTS || !/^https?:\/\//.test(url)) {
      out = out.replace(full, "");
      notes.push(`Image not added for ${url}${available ? "" : " (screenshots are off or not set up)"}.`);
      continue;
    }
    try {
      // Reuse a screenshot of the same URL from the last 30 days.
      const since = new Date(Date.now() - 30 * 86400_000);
      const [existing] = await ctx.db
        .select({ id: schema.assets.id })
        .from(schema.assets)
        .where(and(eq(schema.assets.siteId, ctx.site.id), eq(schema.assets.sourceUrl, url), gt(schema.assets.createdAt, since)))
        .limit(1);
      let assetId = existing?.id;
      if (!assetId) {
        ctx.log(`Taking screenshot of ${url} (${ctx.config.screenshots.provider})`);
        const shot = await takeSiteScreenshot(ctx.config, ctx.secrets, url);
        ctx.track("screenshot", ctx.config.screenshots.provider, 1, url);
        const [row] = await ctx.db
          .insert(schema.assets)
          .values({ siteId: ctx.site.id, mime: shot.mime, dataBase64: shot.data.toString("base64"), sourceUrl: url, alt })
          .returning({ id: schema.assets.id });
        assetId = row.id;
        count++;
      }
      out = out.replace(full, `![${alt}](asset:${assetId})`);
      images.push({ assetId, sourceUrl: url, alt });
    } catch (e) {
      out = out.replace(full, "");
      notes.push(`Screenshot failed for ${url}: ${(e as Error).message}`);
    }
  }
  return { body: out.replace(/\n{3,}/g, "\n\n"), images, notes };
}

export function buildSchema(ctx: AgentContext, meta: z.infer<typeof MetaSchema>, url: string) {
  const graph: Record<string, unknown>[] = [
    {
      "@type": meta.schemaType === "HowTo" ? "HowTo" : "Article",
      headline: meta.title,
      name: meta.title,
      description: meta.metaDescription,
      url,
      publisher: { "@type": "Organization", name: ctx.site.name, url: ctx.site.siteUrl },
      dateModified: new Date().toISOString(),
    },
  ];
  if (meta.faq.length) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: meta.faq.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

/**
 * The site's writing skill (its skill.md) as prompt text. A YAML frontmatter block (--- ... ---) is removed, because it is
 * metadata for a tool, not writing guidance. Empty when the site has no skill.
 */
export function writingSkillBlock(skill: string | undefined): string {
  const body = (skill ?? "").replace(/^﻿?---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").trim();
  if (!body) return "";
  return `# Writing skill (this site's own guide to how articles are written)\nFollow it for structure, tone, examples and what to avoid. The content brief, the approved product facts, the documentation links and the QA rules always win over it. If the skill conflicts with them, follow them and say so in the meta "notes".\n\n${body}`;
}

/** Draft Markdown for a prompt: stored images go back to their screenshot:URL form. */
function draftForPrompt(article: Article) {
  return article.bodyMarkdown.replace(/!\[([^\]]*)\]\(asset:[^)]+\)/g, (_m, alt) => {
    const img = article.images.find((i) => i.alt === alt);
    if (img?.sourceUrl.startsWith("library:")) return `![${alt}](asset:${img.assetId})`;
    return img ? `![${alt}](screenshot:${img.sourceUrl})` : "";
  });
}

/** Words the way QA counts them (prose only: no code, link URLs or image syntax). */
const proseWords = (md: string) => proseFromMarkdown(md).split(/\s+/).filter(Boolean).length;

/**
 * Safety net for "Enough depth". When the finished draft is under the minimum (a rewrite came out short, or the last
 * attempt deleted unsupported sentences), the writer is asked for new on-topic sections only, and they are added after the
 * existing text. Up to two tries. The existing text is never changed. Returns the body unchanged when it already has enough words.
 */
export async function topUpLength(ctx: AgentContext, ticket: Ticket, body: string, brief: string, docs: string[]): Promise<string> {
  const min = ctx.config.qa.minWords;
  let current = body;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const have = proseWords(current);
    if (have >= min) return current;
    const need = min - have + 80;
    ctx.log(`The draft has ${have} words, the minimum is ${min}. Asking the writer for about ${need} more words of new on-topic sections (try ${attempt} of 2).`);
    try {
      const raw = await ctx.llm("writer").text({
        system: writerSystemFor(isPageUrl(ticket.targetUrl)),
        stablePrefix: brief,
        prompt: [
          `# Ticket #${ticket.number}: ${ticket.title}\nPrimary keyword: ${ticket.keyword}\nIntent: ${ticket.intent}`,
          `# Content brief (the contract)\n${ticket.brief}`,
          `# The article is too short\nIt has ${have} words and needs at least ${min}. Write about ${need} more words as NEW sections: a section that deepens a topic the brief names, a worked example, or answers to related reader questions. This beats any line in the brief that limits scope. Use only the approved facts, the brief and what the article already says. Never add a price, limit, date, statistic or product claim that is not supported there. Grade ${ctx.config.qa.maxReadingGrade} reading level or lower. ${ctx.config.qa.banEmDash ? "No em dashes or en dashes." : ""}`,
      docs.length ? `# Documentation pages (link the right one next to every privacy, security, data or pricing claim)\n${docs.map((d) => `- ${d}`).join("\n")}` : "",
          `# Current article\n${current}`,
          `Return only new sections, each as <add after="END"> ... </add> or <add after="exact heading of the section it follows"> ... </add>. The first line inside is ## Heading. Do not repeat a heading the article already has. Output nothing else.`,
        ]
          .filter(Boolean)
          .join("\n\n"),
        maxTokens: 8000,
        effort: "high",
      });
      const next = applyPatch(splitSections(current), { replace: [], add: parsePatchAnswer(raw).add, meta: {} });
      if (next) current = joinSections(next);
    } catch (e) {
      ctx.log(`Adding length failed (${(e as Error).message.slice(0, 160)}).`);
    }
  }
  return current;
}

type DraftText = { title: string; metaTitle: string; metaDescription: string; bodyMarkdown: string };

/**
 * The writer's own check before a draft is saved. The same code checks QA runs are run on the new text. Mechanical problems
 * are fixed in code, the rest go back to the writer as edits (up to two rounds). So a first draft is saved already passing the
 * code checks, instead of costing a whole version to find out.
 */
/** Text a QA fix says must appear word for word ("replace ... with exactly '...'", "change '...' to '...'"), and text it says must be gone. */
export function requiredTextsFrom(fixes: string[]): { must: string[]; gone: string[] } {
  const must: string[] = [];
  const gone: string[] = [];
  for (const f of fixes) {
    for (const m of f.matchAll(/\b(?:replace|change)\b[^'"\u2018\u201c]{0,80}?(?:['"\u2018\u201c]([^'"\u2019\u201d]{6,300})['"\u2019\u201d]\s*)?(?:with|to)\s+(?:exactly\s+)?(?:this text:?\s*|these words:?\s*)?['"\u2018\u201c]([^'"\u2019\u201d]{6,500})['"\u2019\u201d]/gi)) {
      const to = m[2].trim();
      must.push(to);
      const from = m[1]?.trim();
      if (from && !to.toLowerCase().includes(from.toLowerCase())) gone.push(from);
    }
    for (const d of deleteFixesFrom([f])) if (!d.url) gone.push(d.quote);
  }
  return { must, gone };
}

/** The required texts a draft does not have yet, as lines the writer can act on. Empty when every checkable fix is in the draft. */
export function unmetRequired(fixes: string[], draft: { title: string; metaTitle: string; metaDescription: string; bodyMarkdown: string; notes?: string }): string[] {
  const flat = (t: string) => t.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim().toLowerCase();
  const pool = flat([draft.title, draft.metaTitle, draft.metaDescription, draft.notes ?? "", draft.bodyMarkdown].join("\n"));
  const body = flat(draft.bodyMarkdown);
  const { must, gone } = requiredTextsFrom(fixes);
  const out: string[] = [];
  for (const t of must) if (!pool.includes(flat(t))) out.push(`Use this exact text: "${t}"`);
  for (const g of gone) if (body.includes(flat(g))) out.push(`Delete this text: "${g}"`);
  return out;
}

export async function repairBeforeSave(ctx: AgentContext, ticket: Ticket, draft: DraftText, brief: string, docs: string[], lockedTitle?: string | null, lockedMetaTitle?: string | null, requiredFixes: string[] = []): Promise<DraftText> {
  const built = await buildCheckRules(ctx, ticket);
  const { rules, isRefresh } = built;
  // A title that is locked (by the brief or by a QA fix that quotes it) is never shortened, reworded or sent back to the writer.
  const protectTitle = built.protectTitle || !!lockedTitle;
  let cur = { ...draft };
  for (let round = 1; round <= 2; round++) {
    const input: CheckInput = {
      ...cur,
      keyword: ticket.keyword,
      isRefresh,
      // A page gets no automatic TL;DR or FAQ: the automatic fixes only add them when the checks ask for them.
      isPage: isPageUrl(ticket.targetUrl),
      isHowTo: isHowTo(ticket),
      protectTitle,
      // The automatic cover is added when the draft is saved, and it counts as an image.
      // Every draft has a cover (the page's own, or a generated one), so it always counts as the image.
      coverImages: [{ alt: ticket.title, assetId: "cover" }],
    };
    const fixed = autoFixDraft(input, rules);
    cur = { title: lockedTitle ?? fixed.input.title, metaTitle: lockedMetaTitle ?? fixed.input.metaTitle, metaDescription: fixed.input.metaDescription, bodyMarkdown: fixed.input.bodyMarkdown };
    const fails = fixed.remaining.filter((c) => !["images", "image_alt"].includes(c.id));
    // QA's exact-wording fixes that the draft still lacks are asked for again, the same way as a failed code check.
    const unmet = unmetRequired(requiredFixes, cur);
    if (!fails.length && !unmet.length) return cur;
    ctx.log(`Checking the draft before saving: ${fails.length + unmet.length} problem(s) (${[...fails.map((f) => f.label), ...unmet.map((u) => u.slice(0, 60))].join(", ")}). Asking the writer to fix them in this version (round ${round} of 2).`);
    try {
      const raw = await ctx.llm("writer").text({
        system: writerSystemFor(isPageUrl(ticket.targetUrl)),
        stablePrefix: brief,
        prompt: [
          `# Ticket #${ticket.number}: ${ticket.title}\nPrimary keyword: ${ticket.keyword}\nIntent: ${ticket.intent}`,
          `# Content brief (the contract)\n${ticket.brief}`,
          `# Failed checks to fix\n${[...fails.map((f) => `- ${f.label}: ${f.detail}`), ...unmet.map((u) => `- QA fix not in the draft: ${u}`)].join("\n") || "(none)"}\n${isPageUrl(ticket.targetUrl) ? "Length" : "Length, a TL;DR near the top and an FAQ"} beat any line in the brief that limits scope. Add only what the approved facts, the brief and the article support.`,
          docs.length ? `# Documentation pages (link the right one next to every privacy, security, data or pricing claim)\n${docs.map((d) => `- ${d}`).join("\n")}` : "",
          `# Current draft\nTitle: ${cur.title}\nMeta title: ${cur.metaTitle}\nMeta description: ${cur.metaDescription}\n\n${cur.bodyMarkdown}`,
          `Return only the edits that fix the failed checks, as these blocks and nothing else:
- <section> ... </section>: an existing section that must change, written in full (first line is its exact ## heading).
- <intro> ... </intro>: the text before the first ## heading, rewritten in full.
- <add after="TOP|END|exact heading"> ... </add>: a new section (first line ## Heading).
- <meta>{"metaTitle": "...", "metaDescription": "..."}</meta>: only the meta fields that change.
Keep every link of a section you rewrite. Never leave an unchanged sentence out of a section you rewrite.`,
        ]
          .filter(Boolean)
          .join("\n\n"),
        maxTokens: 32000,
        effort: "medium",
      });
      const patch = parsePatchAnswer(raw);
      const next = patchSize(patch) ? applyPatch(splitSections(cur.bodyMarkdown), patch) : null;
      if (!next) {
        ctx.log("The writer's edits could not be applied. The draft is saved as it is.");
        return cur;
      }
      const m = patch.meta as Record<string, unknown>;
      const pick = (k: string, fallback: string) => (typeof m[k] === "string" && (m[k] as string).trim() ? (m[k] as string).trim() : fallback);
      cur = {
        title: lockedTitle ?? (protectTitle ? cur.title : pick("title", cur.title)),
        metaTitle: lockedMetaTitle ?? (protectTitle ? cur.metaTitle : pick("metaTitle", cur.metaTitle)),
        metaDescription: pick("metaDescription", cur.metaDescription),
        bodyMarkdown: joinSections(next),
      };
    } catch (e) {
      ctx.log(`Fixing the draft before saving failed (${(e as Error).message.slice(0, 160)}). It is saved as it is.`);
      return cur;
    }
  }
  return cur;
}

export type ReviewInput = { base: Article; notes: { authorName: string; quote: string; body: string }[] };


/**
 * Everything a rewrite must act on: the reviewer's required fixes, its critical fails, and the items the badge lists as
 * "Needs your decision". The writer resolves those itself (cut or soften what cannot be backed, link the closest page)
 * instead of leaving them for the owner. Only a conflict with the approved facts is left, because the writer follows the facts.
 */
export function rewriteWorklist(qa: QaReport, opts: { titleLocked?: boolean; screenshots?: boolean } = {}): { fixes: string[]; decisions: string[] } {
  // Items only a person can do (an image from the library) are not the writer's job. Leaving them in the list pulls its attention off the fixes it can make.
  const personOnly = qa.checks.filter((c) => !c.passed && ["images", "product_image"].includes(c.id)).map((c) => `${c.label}:`);
  const isPersonOnly = (t: string) => personOnly.some((l) => t.startsWith(l));
  // Some asks cannot be met, and the writer would only fight the code. A title the brief locks is restored from the live page in code,
  // so a title, H1 or meta change is not sent. A screenshot cannot be added when this server cannot capture one.
  const blocked = (t: string) =>
    (opts.titleLocked && /\b(title field|meta title|meta description|title must contain|keyword in title|keyword in meta|h1)\b/i.test(t) && !/writer notes?/i.test(t)) || (opts.screenshots === false && /\bscreenshot/i.test(t));
  const fixes = qa.requiredFixes.filter((f) => !isPersonOnly(f) && !blocked(f));
  const seen = (t: string) => fixes.some((f) => f.includes(t.slice(0, 60)) || t.includes(f.slice(0, 60)));
  for (const c of qa.criticalFails) if (!isPersonOnly(c) && !blocked(c) && !seen(c) && !qa.checks.some((k) => !k.passed && c.startsWith(`${k.label}:`))) fixes.push(c);
  const decisions = buildAsks(qa)
    .filter((a) => a.needsYou && a.id !== "facts-conflict" && a.where !== "settings" && a.id !== "images" && a.id !== "product_image")
    .map((a) => `${a.title}: ${a.ask}`)
    .filter((t) => !seen(t) && !blocked(t));
  return { fixes, decisions };
}

/** Text the QA report says the writer notes must contain exactly ("set the Writer notes field to exactly '...'"). Set in code, so it cannot be missed. */
export function exactNotesFrom(fixes: string[]): string[] {
  return fixes.flatMap((f) => [...f.matchAll(/writer notes?[^'"\u2018\u201c]{0,80}exactly\s+['"\u2018\u201c]([^'"\u2019\u201d]{3,200}?)['"\u2019\u201d]/gi)].map((m) => m[1].trim()));
}

/**
 * The exact title a QA fix or the brief locks ("restore the locked title exactly, 'X'", "keep 'X' exactly"). The title is set in code, so the
 * writer cannot miss it, and it works when the draft has no H1 or the page is not live yet (the live page is not the only source of the title).
 */
export function lockedTitleFrom(texts: string[], brief = "", opts: { brand?: string; reject?: string[] } = {}): string | null {
  // The brief is the contract, so it is read first.
  return exactTitleIn([brief, ...texts], opts);
}

/** "Change the alt text to 'NEW'. The current alt text ... ('OLD')": pairs of old and new alt text the QA report asks for word for word. */
export function altFixesFrom(fixes: string[]): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  for (const f of fixes) {
    const to = f.match(/\balt text[^'"\u2018\u201c]{0,60}\bto\s+['"\u2018\u201c](.{5,300}?)['"\u2019\u201d](?=\s|$)/i)?.[1]?.trim();
    const from = f.match(/\bcurrent alt(?: text)?[^(]{0,100}\(['"\u2018\u201c](.{3,300}?)['"\u2019\u201d]\)/i)?.[1]?.trim();
    if (to && from && to !== from) out.push({ from, to });
  }
  return out;
}

/** Replaces the old alt text of an image with the new one, in the body and in the image list. Nothing else changes. */
export function applyAltFixes<T extends { alt?: string | null }>(body: string, images: T[], pairs: { from: string; to: string }[]): { body: string; images: T[] } {
  let text = body;
  for (const { from, to } of pairs) {
    text = text.split(`![${from}](`).join(`![${to}](`);
    for (const img of images) if (img.alt === from) img.alt = to;
  }
  return { body: text, images };
}

/**
 * "## Section (section 6): add the approved pricing screenshot captured from https://x/pricing, placed after the plan table. Use alt text 'ALT'."
 * The image line is placed in code (after the first table of that section, or at its end), so the writer cannot forget it or write it in a form that is dropped.
 */
export function screenshotFixesFrom(fixes: string[], brief = ""): { heading: string; url: string; alt: string }[] {
  const out: { heading: string; url: string; alt: string }[] = [];
  // A fix that gives no address ("insert the screenshot ... alt text '...'") uses the page the brief names for the screenshot, else its pricing page.
  const briefUrl = (brief.match(/\bscreenshot\b[^\n]{0,160}?(https?:\/\/[^\s,'")]+)/i)?.[1] ?? brief.match(/https?:\/\/[^\s,'")]*pricing[^\s,'")]*/i)?.[0])?.replace(/[.;]+$/, "");
  for (const f of fixes) {
    if (!/\bscreenshot\b/i.test(f)) continue;
    const url = f.match(/\bscreenshot\b[^'"]{0,80}?\b(?:from|of)\s+(https?:\/\/[^\s,'")]+)/i)?.[1]?.replace(/[.;]+$/, "") ?? briefUrl;
    const alt = f.match(/\balt text\s+['"\u2018\u201c](.{5,300}?)['"\u2019\u201d](?=[.\s]|$)/i)?.[1]?.trim();
    // "## Heading (section 6): add ..." or "In the '## Heading' section, add ...". Without a heading the image goes after the first section.
    const heading = f.match(/^#{2,3}\s+(.+?)\s*(?:\(|:)/)?.[1]?.trim() ?? f.match(/^['"\u2018\u201c]([^'"\u2019\u201d]{3,80})['"\u2019\u201d]\s*[:(]/)?.[1]?.trim() ?? f.match(/['"\u2018\u201c]#{2,3}\s+(.+?)['"\u2019\u201d]\s+section/i)?.[1]?.trim() ?? f.match(/^(.{3,80}?)\s+section\b/i)?.[1]?.trim() ?? "";
    if (url && alt) out.push({ heading, url, alt });
  }
  return out;
}

export function insertScreenshots(body: string, pairs: { heading: string; url: string; alt: string }[]): string {
  let lines = body.split("\n");
  const norm = (t: string) => t.replace(/^#+\s+/, "").replace(/[*_`]/g, "").trim().toLowerCase();
  for (const { heading, url, alt } of pairs) {
    if (lines.some((l) => l.includes(`screenshot:${url}`)) || lines.some((l) => l.startsWith(`![${alt}](`))) continue;
    const isH = (l: string) => /^#{2,3}\s/.test(l);
    let at = heading ? lines.findIndex((l) => isH(l) && norm(l) === norm(heading)) : -1;
    // The QA wording rarely repeats a heading letter for letter, so a heading that contains it (or the reverse) counts.
    if (at === -1 && heading) at = lines.findIndex((l) => isH(l) && (norm(l).includes(norm(heading)) || norm(heading).includes(norm(l))));
    // Still no match: the image goes at the end of the first section, so the fix is never left undone.
    if (at === -1) at = lines.findIndex(isH);
    if (at === -1) continue;
    let end = lines.findIndex((l, i) => i > at && /^#{1,3}\s/.test(l));
    if (end === -1) end = lines.length;
    const firstRow = lines.findIndex((l, i) => i > at && i < end && /^\s*\|/.test(l));
    let insertAt = end;
    if (firstRow !== -1) {
      insertAt = firstRow;
      while (insertAt < end && /^\s*\|/.test(lines[insertAt])) insertAt++;
    } else {
      while (insertAt > at + 1 && lines[insertAt - 1].trim() === "") insertAt--;
    }
    lines = [...lines.slice(0, insertAt), "", `![${alt}](screenshot:${url})`, "", ...lines.slice(insertAt)];
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}

/** "Change the link anchor 'pricing' in 'compare the plans on pricing' to 'See pricing'": the link text is replaced, the address stays. */
export function anchorFixesFrom(fixes: string[]): { from: string; context: string; to: string }[] {
  const q = `['"\u2018\u201c]`;
  const e = `['"\u2019\u201d]`;
  const re = new RegExp(`link (?:anchor|text)\\s+${q}(.{1,100}?)${e}\\s+in\\s+${q}(.{3,200}?)${e}\\s+to\\s+${q}(.{1,100}?)${e}`, "i");
  return fixes.flatMap((f) => {
    const m = f.match(re);
    return m && m[1] !== m[3] ? [{ from: m[1], context: m[2], to: m[3] }] : [];
  });
}

export function applyAnchorFixes(body: string, pairs: { from: string; context: string; to: string }[]): string {
  const plain = (l: string) => l.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").toLowerCase();
  let lines = body.split("\n");
  for (const { from, context, to } of pairs) {
    const i = lines.findIndex((l) => l.includes(`[${from}](`) && plain(l).includes(context.toLowerCase()));
    if (i !== -1) lines = [...lines.slice(0, i), lines[i].replace(`[${from}](`, `[${to}](`), ...lines.slice(i + 1)];
  }
  return lines.join("\n");
}

/**
 * "Delete 'For details, read our privacy policy' and its link to https://x/privacy": the sentence (and the link to that address) is removed in code,
 * so the writer cannot say it was done and leave it in. Links to the business's own documentation pages are never removed: they are required
 * next to privacy, security and data claims, so that fix is reported back as not applied instead of fighting the code check.
 */
export function deleteFixesFrom(fixes: string[]): { quote: string; url?: string }[] {
  const out: { quote: string; url?: string }[] = [];
  for (const f of fixes) {
    for (const m of f.matchAll(/\b(?:delete|remove)\s+(?:the\s+)?(?:(?:whole\s+|full\s+)?(?:sentence|line|paragraph|bullet)s?\s+)?['"\u2018\u201c]([^'"\u2019\u201d]{8,300})['"\u2019\u201d](?:\s+and\s+its\s+link(?:\s+to\s+(https?:\/\/[^\s'")]+))?)?/gi)) {
      out.push({ quote: m[1].trim().replace(/[.,;:]+$/, ""), url: m[2]?.replace(/[.,;]+$/, "") });
    }
  }
  return out;
}

export function applyDeleteFixes(body: string, fixes: { quote: string; url?: string }[], keepUrls: string[]): { body: string; removed: string[]; skipped: string[] } {
  const removed: string[] = [];
  const skipped: string[] = [];
  let text = body;
  const flat = (t: string) => t.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").toLowerCase();
  const sameUrl = (a: string, b: string) => a.replace(/\/+$/, "").toLowerCase() === b.replace(/\/+$/, "").toLowerCase();
  for (const { quote, url } of fixes) {
    if (url && keepUrls.some((k) => sameUrl(k, url))) {
      skipped.push(quote);
      continue;
    }
    const q = flat(quote);
    let hit = false;
    text = text
      .split("\n")
      .map((line) => {
        if (!line.trim() || /^\s*(#|\||!|<)/.test(line)) return line;
        const kept = sentencesOf(line).filter((sent) => {
          if (flat(sent).includes(q)) {
            hit = true;
            return false;
          }
          return true;
        });
        return kept.join(" ");
      })
      .join("\n");
    if (url) text = text.replace(new RegExp(`\\[([^\\]]*)\\]\\(${url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\/?\\)`, "gi"), "$1");
    if (hit) removed.push(quote);
  }
  return { body: text.replace(/\n{3,}/g, "\n\n"), removed, skipped };
}

/**
 * "Replace the vague 'Later, Brand B (sample data) grows...' paragraph with the required worked example: 'Brand B ... = ₹5,340 a month.'":
 * the text is swapped in code, so the exact wording the report asks for lands in the draft whatever the writer did.
 */
export function replaceFixesFrom(fixes: string[]): { from: string; to: string; whole: boolean }[] {
  const out: { from: string; to: string; whole: boolean }[] = [];
  const re = /\breplace\s+(?:the\s+)?(?:[a-z ]{0,30}?)['"\u2018\u201c]([^'"\u2019\u201d]{6,200}?)(?:\.\.\.|\u2026)?['"\u2019\u201d]\s*(paragraph|sentence|line|text|passage)?\s*with\s+(?:the\s+)?(?:[a-z ]{0,40}?[:,]\s*)?['"\u2018\u201c]([^'"\u2019\u201d]{10,500})['"\u2019\u201d]/gi;
  for (const f of fixes) {
    if (/\b(meta title|title field|alt text)\b/i.test(f)) continue;
    for (const m of f.matchAll(re)) out.push({ from: m[1].trim(), to: m[3].trim(), whole: /^(paragraph|line|passage)$/i.test(m[2] ?? "") });
  }
  return out;
}

export function applyReplaceFixes(body: string, fixes: { from: string; to: string; whole: boolean }[]): { body: string; replaced: string[] } {
  const replaced: string[] = [];
  const flat = (t: string) => t.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").toLowerCase();
  const lines = body.split("\n");
  for (const { from, to, whole } of fixes) {
    const q = flat(from);
    if (lines.some((l) => flat(l).includes(flat(to)))) continue;
    const idx = lines.map((l, i) => (l.trim() && !/^\s*(#|\||!|<)/.test(l) && flat(l).includes(q) ? i : -1)).filter((i) => i >= 0);
    if (idx.length !== 1) continue;
    const i = idx[0];
    lines[i] = whole ? to : sentencesOf(lines[i]).map((sent) => (flat(sent).includes(q) ? to : sent)).join(" ");
    replaced.push(from);
  }
  return { body: lines.join("\n"), replaced };
}

/** The QA reports of a ticket, newest first (fixes and critical fails together). */
export async function recentQaItems(ctx: AgentContext, ticketId: string, limit = 4): Promise<string[][]> {
  const rows = await ctx.db
    .select({ fixes: schema.qaReports.requiredFixes, fails: schema.qaReports.criticalFails })
    .from(schema.qaReports)
    .where(eq(schema.qaReports.ticketId, ticketId))
    .orderBy(desc(schema.qaReports.createdAt))
    .limit(limit);
  return rows.map((r) => [...r.fails, ...r.fixes]);
}

/** Items of the newest report that an earlier report already listed: they were asked before and are still open. */
export function stuckItems(reports: string[][]): string[] {
  const key = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 60);
  const [cur, ...older] = reports;
  if (!cur) return [];
  const before = new Set(older.slice(0, 2).flat().map(key));
  return cur.filter((c) => before.has(key(c))).slice(0, 6);
}

export const SOURCE_OF_TRUTH = `# Which source wins when instructions disagree
1. The brief. 2. The business's own live pages (given above when available, and the page being improved). 3. The approved product facts. 4. The QA report's fixes. 5. Your own taste.
Decide every conflict yourself. Never leave it open and never ask the owner. Apply the higher source, and say in one sentence in the meta "notes" what you chose and why.
Links to the business's own documentation pages (privacy, security, terms) are always allowed. They are the right link next to a privacy, security or data claim. Do not delete them.`;

/** Rules the QA report keeps asking for in a rewrite. Stated up front, so the first rewrite gets them right. */
export const REWRITE_FORMAT_RULES = `# Format rules for every edit
- Markdown: a blank line before and after every heading, list and table. A heading never runs into a paragraph.
- Title: ${TITLE_MAX_CHARS} characters or fewer, with the primary keyword in the first words. When a fix says the title is too long, return a shorter one in <meta> that keeps the keyword and the meaning.
- Define each term once, in plain words, the first time it appears. When two terms sound alike (for example "prompt check" and "run"), say in one sentence how they differ, using only the approved facts. Never invent a number to explain a term.
- When a fix gives the approved wording for a sentence, use that wording and keep the sentences around it.`;

export const DECISION_RULE = `## Items that used to be left for the owner
Decide these yourself in the text. Do not leave them open and do not ask the owner. If a claim, figure or promise cannot be backed by the approved facts or the brief, delete it or reword it so it no longer claims it. If a source or link is missing, add the closest real page from the lists above. If the draft is too short, add on-topic depth. Never invent a fact to settle an item. Say in the meta "notes" what you decided and why.`;

/**
 * When a product screenshot is needed and the approved library has one, the app adds it itself, right after the first section,
 * so a missing image is never left as a job for the owner. The library image that best matches the title is chosen.
 * A draft that already uses a library image, or does not talk about the product, is left alone.
 */
export function addProductImage(body: string, library: { id: string; alt: string | null; description: string | null }[], needed: boolean, productName: string, title: string): string {
  if (!needed || !library.length || library.some((l) => body.includes(`asset:${l.id}`))) return body;
  const escaped = productName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!productName || (body.match(new RegExp(escaped, "gi")) ?? []).length < 2) return body;
  const words = title.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  const score = (l: { alt: string | null; description: string | null }) => words.filter((w) => `${l.alt ?? ""} ${l.description ?? ""}`.toLowerCase().includes(w)).length;
  const best = [...library].sort((x, y) => score(y) - score(x))[0];
  const alt = (best.alt || best.description || `${productName} screenshot`).replace(/[\[\]\n]/g, " ").trim();
  const image = `![${alt}](asset:${best.id})`;
  const second = [...body.matchAll(/^## /gm)][1];
  return second?.index != null ? `${body.slice(0, second.index)}${image}\n\n${body.slice(second.index)}` : `${body.trimEnd()}\n\n${image}\n`;
}

/** Step 3: writes (or rewrites after QA, or revises with review notes) the article for a ticket. Never publishes. */
export async function writeArticle(
  ctx: AgentContext,
  ticket: Ticket,
  previous?: { article: Article; qa: QaReport },
  review?: ReviewInput,
  strict = false,
): Promise<Article> {
  const { db, site, config } = ctx;
  const isRefresh = ["refresh", "snippet", "internal_links"].includes(ticket.type);
  // A page (any address outside /blog/) gets page copy: no TL;DR, FAQ or article structure.
  const isPage = isPageUrl(ticket.targetUrl);
  const existing = isRefresh && ticket.targetUrl ? await fetchPageText(ticket.targetUrl, 25000) : null;
  // Before any text is written: a ticket with a Page to improve keeps the cover that page already shows. Only without one is a cover generated.
  const pageCover = ticket.targetUrl ? await existingPageCover(site.id, ticket.targetUrl, ticket.title).catch(() => null) : null;
  if (pageCover) ctx.log(`Cover: kept the image the page already shows (${ticket.targetUrl}).`);

  const linkable = await db
    .select({ url: schema.pages.url, title: schema.pages.title, type: schema.pages.pageType, conv: schema.pages.conversions })
    .from(schema.pages)
    .where(eq(schema.pages.siteId, site.id))
    .orderBy(desc(schema.pages.conversions), desc(schema.pages.clicks))
    .limit(80);
  const library = await libraryImages(ctx);
  const docs = docUrls(ctx);
  const live = previous ? await livePages(ctx) : [];
  const liveBlock = live.length ? `# Live product pages (the latest truth)\nWhen an existing sentence, or the approved facts, disagree with these pages on a price, limit, plan content or account rule, write what these pages say. This beats "keep the existing sentence". Say in the meta "notes" which sentence you corrected.\n\n${live.map((l) => `## ${l.url}\n${l.text}`).join("\n\n")}` : "";
  const overlap = ticket.type === "new_content" ? await overlappingPages(ctx, ticket) : [];
  const canonicalHost = new URL(site.siteUrl).host;
  const traffic = isRefresh ? await targetPageTraffic(ctx, ticket) : null;
  const clicks = traffic?.clicks ?? null;
  // A page that is already live: read its own search numbers first, so the rewrite goes after the real problem (ranking or snippet).
  // A rewrite reads the newest Search Console numbers, not the stored daily pull; a first draft uses what is stored.
  const livePerf = previous ? await latestPagePerformance(ctx, ticket) : await pagePerformance(ctx, ticket);
  if (livePerf) ctx.log(`Performance check: ${describePerformance(livePerf)}`);
  // An earlier QA report says the title or meta has a wrong or invented claim: the traffic rule does not keep it.
  const titleFactError = !!previous && titleFactErrorSaid([...previous.qa.requiredFixes, ...previous.qa.criticalFails, previous.qa.summary]);
  // Title locks are removed: the writer may change the title, meta title and meta description. Links and snippet tickets still keep their title.
  const titleLocked = isRefresh && ["internal_links", "snippet"].includes(ticket.type);

  // What earlier QA rounds asked for. A locked title or an approved meta title given in any recent round still counts, and an item asked twice is stuck.
  const history = previous ? await recentQaItems(ctx, ticket.id) : [];
  const stuck = previous ? stuckItems(history) : [];
  const stuckBlock = stuck.length
    ? `# Items asked in an earlier round that are STILL open\nEach of these came back at least twice, so rewording around it did not work. Look at the current draft, do exactly what the item says, and do these first. If an item contradicts a higher source (see the source order), apply the closest safe version and write one sentence starting "Not applied:" in the meta "notes" with the reason.\n${stuck.map((t) => `- ${t}`).join("\n")}`
    : "";
  if (stuck.length) ctx.log(`${stuck.length} item(s) were asked in earlier rounds and are still open. The writer is told to do them first.`);

  // The business brief is the same for every ticket of the site, so it is sent as a cached prefix.
  const brief = await businessBrief(ctx, ["business", "writing"]);
  const parts = [
    `# Ticket #${ticket.number}: ${ticket.title}\nType: ${ticket.type}\nPrimary keyword: ${ticket.keyword}\nSecondary: ${ticket.secondaryKeywords.join(", ")}\nIntent: ${ticket.intent}\n${ticket.targetUrl ? `Existing URL: ${ticket.targetUrl}` : `Proposed slug: ${ticket.proposedSlug ?? slugify(ticket.keyword)}`}`,
    `# Content brief (the contract)\n${ticket.brief}\n\nIf the brief names a statement or note that must appear in the writer notes, copy it into the meta "notes" word for word.`,
    writingSkillBlock(ctx.config.business.writingSkill),
    `# Site domain\nUse exactly https://${canonicalHost} for every internal link.`,
    `# Length\nAt least ${ctx.config.qa.minWords} words and no more than ${ARTICLE_MAX_WORDS} words. QA rejects anything outside this range.${isRefresh ? `\nThis rule${isPage ? "" : ", an FAQ section and a TL;DR near the top (only when the current page has none; never add a second TL;DR)"} beat any line in the brief that limits the scope (for example "change nothing else"). If the finished page is shorter than ${ctx.config.qa.minWords} words, add useful on-topic material until it passes: a short section that deepens a topic the brief already names, a worked example, or answers to related questions. Use only the approved facts, the brief and what the current page already says. Keep every existing sentence of the current page as it is; only add.` : ""}`,
    isRefresh
      ? keepsTitleFor(ticket, true, traffic, titleFactError)
        ? titleLocked
          ? `# Title policy\nThe brief locks this page's title, H1, meta title and meta description. Copy them exactly as they are on the live page. Do not change a word, and do not add the keyword to them. Say in the writer notes that the title and meta were kept as the brief requires. Keep the slug.`
          : clicks === null
          ? `# Title policy\nThere is no search data for this page yet, so the ranking is unknown. Keep the current title and H1 exactly. Keep the current meta title unless the Meta title rule below says to change it. Say in the writer notes that the title was kept because the ranking is unknown. Keep the slug.`
          : `# Title policy\nThis page gets ${traffic?.clicks ?? 0} search clicks and ${traffic?.impressions ?? 0} impressions in 28 days, so it has traffic or ranks. Keep the current title, H1 and meta title exactly. Keep the slug.`
        : `# Title policy\nThis page has no search clicks or impressions in 28 days, so it does not rank yet. Improve the title (H1), meta title and meta description using the SEO rules. Keep the slug.`
      : "",
    livePerf ? performanceBrief(livePerf, ticket.keyword) : "",
    library.length
      ? `# Approved product images (use these for the product's own screens; syntax ![alt](asset:ID))\n${library.map((l) => `- asset:${l.id} | ${l.description || l.alt}`).join("\n")}`
      : "",
    docs.length ? `# Documentation pages (link the right one next to every privacy, security, data or pricing claim)\n${docs.map((d) => `- ${d}`).join("\n")}` : "",
    overlap.length
      ? `# Existing pages on the same topic (do not duplicate them: take a clearly different angle and link to them)\n${overlap.map((o) => `- ${o.url} ${o.title}`).join("\n")}`
      : "",
    `# Real internal pages you may link to\n${linkable.map((l) => `- ${l.url} (${l.type}${l.conv ? `, converts` : ""})`).join("\n")}`,
    existing && titleLocked
      ? `# Locked by the brief: title and meta\nCopy these exactly.\nH1: ${existing.text.match(/^# +(.+)$/m)?.[1]?.trim() ?? "(the current H1 of the page below)"}\nMeta title (title tag): ${existing.title}\nMeta description: ${existing.metaDescription}`
      : existing && keepsTitleFor(ticket, isRefresh, traffic, titleFactError)
      ? `# The title is kept on this page. Meta title rule: if the current meta title is more than ${META_TITLE_MAX_CHARS} characters, use a recommended meta title of ${META_TITLE_MAX_CHARS} characters or fewer that contains the primary keyword, and state the current and recommended meta titles in the writer notes. Otherwise keep it, except that QA requires the primary keyword in both the meta title and the meta description: if the current one lacks the keyword, change it as little as possible so it contains the keyword once, in words a reader would use, and say what you changed in the writer notes. Keep the meta description as it is when it already contains the primary keyword; otherwise rewrite it to 120 to 160 characters with the keyword.\nMeta title (the page's current title tag): ${existing.title}\nMeta description: ${existing.metaDescription || "(none on the page: write one that is 120 to 160 characters and contains the primary keyword)"}`
      : "",
    existing ? `# Current version of the page (refresh it, keep what ranks)\nTitle: ${existing.title}\n\n${existing.text}` : "",
    config.qa.banEmDash
      ? `Hard rule: zero em dashes and zero en dashes in the whole output.${isRefresh && keepsTitleFor(ticket, true, traffic, titleFactError) ? " The one exception is the kept title and meta title: copy them exactly, even if they contain a dash." : ""}`
      : "",
    `Hard rule: Flesch-Kincaid grade ${config.qa.maxReadingGrade} or lower. At least ${config.qa.minWords} words.`,
  ];

  // A fresh article: look at the page it replaces and the numbers QA will check before writing, so the first draft is written to pass.
  if (!previous && !review) {
    const pre = await preflightWrite(ctx, ticket);
    pre.log.forEach((l) => ctx.log(`Pre-write check: ${l}`));
    parts.push(pre.prompt);
  }

  const notesList = (review?.notes ?? []).map((n, i) => `${i + 1}. ${n.authorName}${n.quote ? ` on "${n.quote}"` : ""}: ${n.body}`).join("\n");
  if (review && !previous) {
    parts.push(
      `# Revise the current draft (v${review.base.version}) with these review notes from the team.\nApply every note. Notes are about this draft; a quoted part shows where. Keep everything the notes do not ask to change. Keep the article's structure, facts and links unless a note asks otherwise. If a note conflicts with the approved product facts, follow the facts.\n\n## Review notes\n${notesList}\n\n## Current draft\nTitle: ${review.base.title}\n\n${draftForPrompt(review.base)}`,
    );
  }
  if (previous) {
    const failed = previous.qa.checks.filter((c) => !c.passed).map((c) => `- ${c.label}: ${c.detail}`);
    const work = rewriteWorklist(previous.qa, { titleLocked: titleLocked || !!exactTitleIn([ticket.brief]), screenshots: screenshotsAvailable(ctx.config, ctx.secrets) && !screenshotFailedIn(previous.article.notes) });
    const prevWords = previous.article.bodyMarkdown.split(/\s+/).filter(Boolean).length;
    const short = ctx.config.qa.minWords - prevWords;
    if (short > 0) failed.push(`- Length: the previous draft has ${prevWords} words. Add at least ${short + 60} more words of useful, on-topic content so the new draft has ${ctx.config.qa.minWords} or more. Do not remove existing text to make room.`);
    parts.push(
      `# QA FAILED your previous draft (v${previous.article.version}). Rewrite it.${isPage ? "\nThis is a page: rebuild it as page copy. Remove any TL;DR, FAQ, worked example or article intro that the previous draft has. Keep its facts and the page's own wording where that works." : ""}\nFix every item below. Keep what works. Do not start from scratch unless the structure is broken.\n\n## Required fixes\n${work.fixes.map((f) => `- ${f}`).join("\n")}${work.decisions.length ? `\n\n${DECISION_RULE}\n${work.decisions.map((f) => `- ${f}`).join("\n")}` : ""}\n\n## Failed checks\n${failed.join("\n")}\n\n## QA summary\n${previous.qa.summary}${review ? `\n\n## Team review notes (still apply them)\n${notesList}` : ""}\n\n${strict ? "\n\n## Final automatic attempt\nThis is the last rewrite. For each failed claim, figure or fact, delete that sentence or section instead of rewording it. Never add a price, limit, date, statistic or product claim that is not in the approved facts or the brief. Make every remaining sentence something the approved facts or the brief support." : ""}\n\n## Previous draft\nTitle: ${previous.article.title}\n\n${draftForPrompt(previous.article)}`,
    );
  }
  if (previous && liveBlock) parts.push(liveBlock);
  if (previous && stuckBlock) parts.push(stuckBlock);
  if (previous) parts.push(SOURCE_OF_TRUTH, REWRITE_FORMAT_RULES);
  if (isPageUrl(ticket.targetUrl)) {
    // Rule: only /blog/ and /alternatives/ addresses are articles. Any other page is written as page copy: no TL;DR, no FAQ, no cover.
    parts.push(
      `# This is a page, not a blog article\nThe address ${ticket.targetUrl} is not under /blog/ or /alternatives/, so write page copy for it. Do not add a TL;DR, an FAQ section or a cover image. Keep the page's own structure and wording where the brief does not ask to change them. Keep the title and meta description in the output as the brief asks.`,
    );
  } else if (ctx.config.markdownFormat.id === "1ai-tools") {
    parts.push(
      `# Article layout for this website (1ai.tools import)\nThe article is imported as a file with a marked intro, body and FAQ. Write it so it fits:\n- Right after the H1: a "## TL;DR" section of 3 short bullets. Nothing else before the first "## " heading.\n- Then the body in "## " sections. Do not add a FAQ section to the body: the FAQ comes from the FAQ list in the output, and is written in its own block.\n- Keep the title and meta description in the output as the brief asks.`,
    );
  }
  const comparison = comparisonRulesFor(ticket.type, isPage);
  if (comparison) parts.push(comparison);
  parts.push(writerOutputFor(isPage));

  ctx.log(`${previous ? "Rewriting" : review ? "Revising" : "Writing"} article for #${ticket.number}${review && !previous ? " with the review notes" : ""}, model ${ctx.llm("writer").label}`);
  const skillChars = ctx.config.business.writingSkill.trim().length;
  ctx.log(skillChars ? `Writing skill applied: the site's skill.md (${skillChars} characters) is in the writer prompt.` : "No writing skill set for this site, so the writer uses the base rules only.");
  const prompt = parts.filter(Boolean).join("\n\n");
  let parsed: ReturnType<typeof parseWriterOutput> | null = null;
  let parseError = "";
  // Patch rewrite: the writer reads the QA report's fixes and returns only the edits (changed sections, new sections such as a
  // TL;DR, FAQ or extra depth, changed meta). The rest of the draft is kept exactly as it was. If the answer cannot be applied,
  // it falls back to the full rewrite below, which still starts from the previous draft.
  let carriedImages: ArticleImage[] = [];
  // A page is never patched section by section: that keeps the article sections (TL;DR, FAQ, worked example) of an older draft.
  // A page goes to the full rewrite below, where the page rule applies.
  if (previous && !review && !isPage) {
    const sections = splitSections(previous.article.bodyMarkdown);
    const work = rewriteWorklist(previous.qa, { titleLocked: titleLocked || !!exactTitleIn([ticket.brief]), screenshots: screenshotsAvailable(ctx.config, ctx.secrets) && !screenshotFailedIn(previous.article.notes) });
    const fixes = work.fixes;
    const failed = previous.qa.checks.filter((c) => !c.passed).map((c) => `- ${c.label}: ${c.detail}`);
    const prevWords = previous.article.bodyMarkdown.split(/\s+/).filter(Boolean).length;
    const short = ctx.config.qa.minWords - prevWords;
    ctx.log(`Fixing draft v${previous.article.version} from its QA report (${fixes.length} fix(es)). Only the parts QA named are changed.`);
    const patchPrompt = [
      `# Ticket #${ticket.number}: ${ticket.title}\nType: ${ticket.type}\nPrimary keyword: ${ticket.keyword}\nIntent: ${ticket.intent}`,
      `# Content brief (the contract)\n${ticket.brief}`,
      writingSkillBlock(ctx.config.business.writingSkill),
      `# Site domain\nUse exactly https://${canonicalHost} for every internal link.`,
      `# Required fixes from the QA report\n${fixes.map((f) => `- ${f}`).join("\n")}${work.decisions.length ? `\n\n${DECISION_RULE}\n${work.decisions.map((f) => `- ${f}`).join("\n")}` : ""}${failed.length ? `\n\n## Failed checks\n${failed.join("\n")}` : ""}${previous.qa.summary ? `\n\n## QA summary\n${previous.qa.summary}` : ""}`,
      stuckBlock,
      SOURCE_OF_TRUTH,
      liveBlock,
      REWRITE_FORMAT_RULES,
      `# Length\nThe draft has ${prevWords} words. It needs ${ctx.config.qa.minWords} to ${ARTICLE_MAX_WORDS}.${short > 0 ? ` Add at least ${short + 60} words of useful, on-topic content (a section that deepens a topic the brief names, a worked example, answers to related questions).` : ""}${isPage ? "" : " A TL;DR near the top and an FAQ section are required. These beat any line in the brief that limits scope."} Keep every existing sentence that QA did not flag; only add.`,
      config.qa.banEmDash ? "Hard rule: zero em dashes and zero en dashes in new text. A kept title and meta title are copied exactly." : "",
      docs.length ? `# Documentation pages (link the right one next to every privacy, security, data or pricing claim)\n${docs.map((d) => `- ${d}`).join("\n")}` : "",
      `# Real internal pages you may link to\n${linkable.slice(0, 40).map((l) => `- ${l.url} (${l.type})`).join("\n")}`,
      livePerf ? performanceBrief(livePerf, ticket.keyword) : "",
      `# Current draft (v${previous.article.version})\nTitle: ${previous.article.title}\n\n${draftForPrompt(previous.article)}`,
      `Do NOT rewrite the article. Return only the edits that fix the items above, as these blocks and nothing else:
- <section> ... </section>: an existing section that must change, written in full. Its first line is its exact heading line (## ...). Use this only for sections QA named or that the fix needs.
- <intro> ... </intro>: the text before the first ## heading, rewritten in full. Use it only when a fix is about that text.
- <add after="TOP"> ... </add>: a NEW section (first line ## Heading). after is TOP (right after the intro${isPage ? "" : ", for the TL;DR"}), END${isPage ? "" : " (for the FAQ)"}, or the exact heading of the section it follows.
- <meta>{"metaTitle": "...", "metaDescription": "...", "notes": "..."}</meta>: only when a fix is about the title, meta title, meta description, excerpt, FAQ list or the writer notes; include only the keys that change. "notes" is the full writer notes: state truthfully what you changed (for example a changed date line) and what you kept. A fix that quotes the notes wording, use that wording.
Keep every link, image reference (![](asset:ID)) and CTA of a section you rewrite. Keep the approved product facts. Never add a price, limit, date, statistic or product claim that the approved facts or the brief do not support.${strict ? " This is the last automatic attempt: for each failed claim, delete that sentence instead of rewording it." : ""}`,
    ]
      .filter(Boolean)
      .join("\n\n");
    try {
      const raw = await ctx.llm("writer").text({ system: writerSystemFor(isPageUrl(ticket.targetUrl)), stablePrefix: brief, prompt: patchPrompt, maxTokens: 32000, effort: "medium" });
      const patch = parsePatchAnswer(raw);
      const next = patchSize(patch) ? applyPatch(sections, patch) : null;
      if (next) {
        const m = patch.meta as Record<string, unknown>;
        const str = (k: string, fallback: string) => (typeof m[k] === "string" && (m[k] as string).trim() ? (m[k] as string).trim() : fallback);
        const faq = Array.isArray(m.faq)
          ? (m.faq as unknown[]).filter((f): f is { question: string; answer: string } => !!f && typeof (f as { question?: unknown }).question === "string" && typeof (f as { answer?: unknown }).answer === "string")
          : previous.article.faq ?? [];
        carriedImages = previous.article.images;
        ctx.log(`Applied ${patch.replace.length + (patch.intro ? 1 : 0)} changed and ${patch.add.length} new section(s)${Object.keys(patch.meta).length ? " and meta changes" : ""}.`);
        parsed = {
          meta: {
            title: str("title", previous.article.title),
            slug: previous.article.slug,
            metaTitle: str("metaTitle", previous.article.metaTitle),
            metaDescription: str("metaDescription", previous.article.metaDescription),
            excerpt: str("excerpt", previous.article.excerpt ?? ""),
            faq: isPage ? [] : faq,
            schemaType: isPage ? "WebPage" : "Article",
            notes: str("notes", ""),
          },
          body: joinSections(next),
        };
      } else {
        ctx.log("The edits could not be applied to the draft. Rewriting the whole article from the draft and the QA report.");
      }
    } catch (e) {
      ctx.log(`Fixing from the QA report failed (${(e as Error).message.slice(0, 200)}). Rewriting the whole article from the draft and the QA report.`);
    }
  }
  // One retry when the answer's format is broken, instead of failing the whole job.
  for (let attempt = 1; attempt <= 2 && !parsed; attempt++) {
    const raw = await ctx.llm("writer").text({
      system: writerSystemFor(isPageUrl(ticket.targetUrl)),
      stablePrefix: brief,
      prompt:
        attempt === 1
          ? prompt
          : `${prompt}\n\nYour last answer could not be read: ${parseError}\nReturn both blocks again. The <meta> block must be one valid JSON object: escape quotes and line breaks inside strings, and no code fences.`,
      maxTokens: 64000,
      effort: "high",
    });
    try {
      parsed = parseWriterOutput(raw);
      // A page has no FAQ list, whatever the writer returned.
      if (isPage) parsed.meta.faq = [];
    } catch (e) {
      parseError = (e as Error).message;
      ctx.log(`Writer answer format problem: ${parseError.slice(0, 300)}${attempt === 1 ? " Asking the writer again." : ""}`);
    }
  }
  if (!parsed) throw new Error(`The writer answer could not be read two times: ${parseError}`);
  const meta = { ...parsed.meta };
  const body = parsed.body;
  // A kept title is kept in code, not by asking: the meta title stays the page's current one (unless it is over the limit),
  // and the notes carry the risk line QA asks for. The writer cannot get these wrong.
  if (isRefresh && existing && keepsTitleFor(ticket, true, traffic, titleFactError)) {
    if (existing.title && (titleLocked || existing.title.length <= META_TITLE_MAX_CHARS)) meta.metaTitle = existing.title;
    if (titleLocked) {
      // The brief locks the title, H1 and meta: they are restored from the live page, so a rewrite can never drift from the brief.
      const h1 = existing.text.match(/^# +(.+)$/m)?.[1]?.trim();
      if (h1) meta.title = h1;
      if (existing.metaDescription) meta.metaDescription = existing.metaDescription;
      if (!/\bkept\b/i.test(meta.notes)) meta.notes = [meta.notes, "Title, H1, meta title and meta description kept exactly as the brief requires."].filter(Boolean).join("\n");
    } else if (!/\bkept\b/i.test(meta.notes)) {
      const why = clicks === null ? "there is no search data for this page yet" : `the page gets ${clicks} search clicks in 28 days`;
      const gap = existing.title.toLowerCase().includes(ticket.keyword.toLowerCase()) ? "" : ` Risk: the title does not contain the primary keyword "${ticket.keyword}". Revisit it once Search Console shows impressions.`;
      meta.notes = [meta.notes, `Title and meta title kept: ${why}, so there is no ranking to protect or improve on yet.${gap}`].filter(Boolean).join("\n");
    }
  }

  // A meta title the QA report gives word for word ("replace it with the approved text '...'") is set here, after the kept-title rule above,
  // so neither that rule nor the writer can bring the old one back. The draft's current titles are never taken for the approved one.
  const approvedMeta = previous ? approvedMetaTitleIn([...previous.qa.requiredFixes, ...previous.qa.criticalFails, ...history.flat()], { reject: [previous.article.metaTitle, previous.article.title, existing?.title ?? ""], maxChars: META_TITLE_MAX_CHARS }) : null;
  if (approvedMeta && meta.metaTitle !== approvedMeta) {
    ctx.log(`Set the meta title to the approved wording: "${approvedMeta}"`);
    meta.metaTitle = approvedMeta;
  }
  if (approvedMeta && !meta.notes.includes(approvedMeta)) meta.notes = [meta.notes, `Meta title set to the approved wording: ${approvedMeta}`].filter(Boolean).join("\n");

  // Notes the QA report asks for word for word are set here.
  if (previous) for (const n of exactNotesFrom(previous.qa.requiredFixes)) if (!meta.notes.includes(n)) meta.notes = [n, meta.notes].filter(Boolean).join("\n");

  // A title the QA report or the brief gives word for word is set here, whether or not the page is live, the draft has an H1 or this is the first draft.
  const qaTexts = previous ? [...previous.qa.requiredFixes, ...previous.qa.criticalFails, ...history.flat()] : [];
  // A title the brief locks wins. Otherwise a title QA quotes as "replace 'current' with exactly 'new'" is the new one, so the old lock cannot bring the rejected title back.
  const briefTitle = lockedTitleFrom(qaTexts, ticket.brief, { brand: site.name, reject: previous ? [previous.article.title] : [] });
  const lockedTitle = briefTitle ?? (previous ? replacedTitleIn(qaTexts, previous.article.title) : null);
  if (lockedTitle && meta.title !== lockedTitle) {
    ctx.log(`Restored the locked title: "${lockedTitle}"`);
    meta.title = lockedTitle;
  }

  // Refreshes keep the live slug. A new alternatives page takes the slug of the address research gave it.
  const keepsAddressSlug = (isRefresh || ticket.type === "comparison") && ticket.targetUrl;
  const slug = keepsAddressSlug ? urlPath(ticket.targetUrl!).split("/").filter(Boolean).pop() || slugify(meta.slug) : slugify(meta.slug);
  const withShots = previous && !screenshotFailedIn(previous.article.notes) ? insertScreenshots(body, screenshotFixesFrom(previous.qa.requiredFixes, ticket.brief)) : body;
  const shots = await resolveScreenshots(ctx, canonicalizeLinks(withShots, site.siteUrl));
  shots.body = addProductImage(shots.body, library, await ticketNeedsImage(ticket), ctx.site.name, meta.title);
  // Approved library images the writer used (asset:ID) also belong to the article, so publishers upload them.
  for (const m of shots.body.matchAll(/!\[([^\]]*)\]\(asset:([0-9a-f-]{36})\)/g)) {
    const lib = library.find((l) => l.id === m[2]);
    if (lib && !shots.images.some((i) => i.assetId === lib.id)) shots.images.push({ assetId: lib.id, sourceUrl: `library:${lib.id}`, alt: m[1] });
  }
  // Alt text the QA report gives word for word is set here too.
  if (previous) shots.body = applyAnchorFixes(applyAltFixes(shots.body, shots.images, altFixesFrom(previous.qa.requiredFixes)).body, anchorFixesFrom(previous.qa.requiredFixes));
  // Text the QA report says to replace with exact wording is swapped here.
  if (previous) {
    const rp = applyReplaceFixes(shots.body, replaceFixesFrom(previous.qa.requiredFixes));
    shots.body = rp.body;
    if (rp.replaced.length) ctx.log(`Replaced as QA asked: ${rp.replaced.map((q) => `"${q.slice(0, 70)}"`).join(", ")}`);
  }
  // Sentences the QA report says to delete are removed here. A link to the business's own documentation is kept: code requires it beside privacy claims.
  if (previous) {
    const del = applyDeleteFixes(shots.body, deleteFixesFrom(previous.qa.requiredFixes), docs);
    shots.body = del.body;
    if (del.removed.length) ctx.log(`Removed as QA asked: ${del.removed.map((q) => `"${q.slice(0, 70)}"`).join(", ")}`);
    if (del.skipped.length) meta.notes = [meta.notes, `Not applied: QA asked to delete "${del.skipped[0].slice(0, 100)}" and its link, but that link goes to your documentation page, which must stay next to privacy and data claims.`].filter(Boolean).join("\n");
  }
  // Remove references to images that do not exist.
  shots.body = shots.body.replace(/!\[[^\]]*\]\(asset:([0-9a-f-]{36})\)/g, (m, id) => (shots.images.some((i) => i.assetId === id) ? m : ""));
  // Images of the kept sections still belong to the article.
  for (const img of carriedImages) {
    if (shots.body.includes(`asset:${img.assetId}`) && !shots.images.some((i) => i.assetId === img.assetId)) shots.images.push(img);
  }
  const url = ticket.targetUrl ?? `${site.siteUrl.replace(/\/$/, "")}/${slug}`;

  const [last] = await db
    .select({ v: schema.articles.version })
    .from(schema.articles)
    .where(eq(schema.articles.ticketId, ticket.id))
    .orderBy(desc(schema.articles.version))
    .limit(1);

  // The last automatic rewrite deletes the claims QA named as unsupported, instead of leaving them in the text.
  let bodyMarkdown = shots.body;
  if (strict && previous) {
    // The brief and the figures a required fix quotes count as approved, and a sentence a required fix asked for is never cut.
    const asked = quotedFindings(previous.qa.requiredFixes);
    const cut = removeUnsupportedSentences(shots.body, [ctx.config.business.productFacts ?? "", extraApprovedText(ticket.brief, previous.qa.requiredFixes)].join("\n"), quotedFindings(previous.qa.criticalFails), asked.filter((q) => q.length >= 20));
    bodyMarkdown = cut.text;
    if (cut.removed.length) ctx.log(`Removed ${cut.removed.length} sentence(s) with unsupported claims: ${cut.removed.map((s) => `"${s.slice(0, 80)}"`).join(" ")}`);
  }

  // Whatever the writer did (or the unsupported-claim cut removed), the draft must have the minimum length. The writer adds it, not the user.
  bodyMarkdown = await topUpLength(ctx, ticket, bodyMarkdown, brief, docs);
  // Then the code checks QA runs: fix what they find now, in this version.
  // A meta description QA gives word for word is set before the repair, so the repair checks the text that is really saved.
  const approvedDescription = previous ? approvedMetaDescriptionIn([...previous.qa.requiredFixes, ...previous.qa.criticalFails, ...history.flat()], { reject: [previous.article.metaDescription, existing?.text ?? ""] }) : null;
  if (approvedDescription && meta.metaDescription !== approvedDescription) {
    ctx.log(`Set the meta description to the approved wording (${approvedDescription.length} characters).`);
    meta.metaDescription = approvedDescription;
  }
  const requiredFixes = previous ? [...previous.qa.requiredFixes, ...previous.qa.criticalFails] : [];
  // A kept page keeps its live meta title through the repair loop too, so a fix for another item cannot change it.
  const keptMetaTitle = isRefresh && existing?.title && existing.title.length <= META_TITLE_MAX_CHARS && keepsTitleFor(ticket, true, traffic, titleFactError) ? existing.title : null;
  const repaired = await repairBeforeSave(ctx, ticket, { title: meta.title, metaTitle: meta.metaTitle, metaDescription: meta.metaDescription, bodyMarkdown }, brief, docs, lockedTitle, keptMetaTitle ?? approvedMeta, requiredFixes);
  for (const line of unmetRequired(requiredFixes, { ...repaired, bodyMarkdown: repaired.bodyMarkdown, notes: meta.notes })) ctx.log(`Still not in the draft after the writer's fixes: ${line}`);
  meta.title = repaired.title;
  meta.metaTitle = repaired.metaTitle;
  meta.metaDescription = repaired.metaDescription;
  bodyMarkdown = removeExtraTldr(repaired.bodyMarkdown);
  // The repair can bring back a screenshot line the capture step had already dropped. Resolve it again (a failed capture removes the line),
  // so no unresolved image reference is ever saved in the body.
  if (/\]\(screenshot:/.test(bodyMarkdown)) {
    const again = await resolveScreenshots(ctx, bodyMarkdown);
    bodyMarkdown = again.body;
    for (const img of again.images) if (!shots.images.some((i) => i.assetId === img.assetId)) shots.images.push(img);
    shots.notes.push(...again.notes);
  }

  // A cover picked with Change cover stays on the next version. Only the automatic title cover is made again. Pages that only get link or snippet edits have no cover.
  // A passing draft rewritten by hand has no `previous` (only failed QA sets it), so read the cover from the ticket's current draft.
  const coverFrom = previous?.article ?? review?.base ?? (ticket.currentArticleId
    ? (await db.select({ images: schema.articles.images }).from(schema.articles).where(eq(schema.articles.id, ticket.currentArticleId)).limit(1))[0]
    : undefined);
  const chosenCover = coverFrom?.images.find((i) => i.sourceUrl === "library");
  // The top image: a cover a person picked stays, then the page's own cover, and only with no page cover a generated title cover.
  const cover = chosenCover ?? pageCover ?? (await ensureBlogCover(site.id, site.name, site.siteUrl, meta.title));

  const [article] = await db
    .insert(schema.articles)
    .values({
      siteId: site.id,
      ticketId: ticket.id,
      version: (last?.v ?? 0) + 1,
      title: meta.title,
      slug,
      metaTitle: meta.metaTitle,
      metaDescription: meta.metaDescription,
      excerpt: meta.excerpt,
      bodyMarkdown,
      faq: meta.faq,
      schemaJsonLd: buildSchema(ctx, meta, url),
      // The blog cover (title on the site's brand) goes first, so every draft has its top image ready to publish.
      images: [cover, ...shots.images.filter((i) => i.assetId !== cover.assetId)],
      notes: [meta.notes, ...shots.notes].filter(Boolean).join("\n"),
    })
    .returning();
  await db.update(schema.tickets).set({ currentArticleId: article.id, updatedAt: new Date() }).where(eq(schema.tickets.id, ticket.id));
  ctx.log(`Draft v${article.version} saved: "${article.title}"`);
  return article;
}
