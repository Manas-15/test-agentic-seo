import "server-only";
import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import { marked } from "marked";
import { fillCompanyTokens } from "./company";
import { fmtDate } from "@/lib/date-format";
import { linkTerms } from "@/lib/interlinks";

// Markdown content for the marketing site: content/{blog,alternatives,docs,legal}. See content/_brief.md for the format.

const ROOT = path.join(process.cwd(), "content");

export type Faq = { q: string; a: string };
export type TocItem = { id: string; text: string; level: 2 | 3 };
export type Doc<T> = { slug: string; meta: T; html: string; toc: TocItem[]; words: number; minutes: number };

export type BlogMeta = {
  title: string;
  description: string;
  date: string;
  updated?: string;
  author: string;
  pillar: string;
  type: "listicle" | "guide" | "comparison" | "news";
  keyword?: string;
  tags: string[];
  featured?: boolean;
  faq: Faq[];
};
export type AltMeta = {
  title: string;
  description: string;
  competitor: string;
  competitorUrl: string;
  category: string;
  competitorPrice: string;
  agenticPrice: string;
  date: string;
  updated?: string;
  bestFor: string;
  switchIf: string[];
  stayIf: string[];
  compare: { feature: string; them: string; us: string }[];
  alternatives: { name: string; bestFor: string; price: string }[];
  faq: Faq[];
};
export type PageMeta = { title: string; description: string; order?: number; updated?: string };

export const PILLARS = [
  { slug: "ai-visibility", name: "AI Visibility", short: "GEO & AEO", description: "How ChatGPT, Gemini and AI search choose the brands they name, and how to get into those answers.", accent: "from-brand-500 to-violet-600" },
  { slug: "tools", name: "Tools & Reviews", short: "Reviews", description: "Honest lists and comparisons of AI visibility, GEO and AI SEO tools, with prices.", accent: "from-sky-500 to-brand-600" },
  { slug: "saas-seo", name: "SaaS Growth", short: "SaaS", description: "Comparison pages, alternatives pages and the content that gets SaaS products recommended.", accent: "from-emerald-500 to-teal-600" },
  { slug: "analytics", name: "Measurement", short: "Analytics", description: "Search Console, GA4 and AI referral tracking: measure what brings customers.", accent: "from-amber-500 to-orange-600" },
  { slug: "content-automation", name: "Content Ops", short: "Workflow", description: "Weekly workflows, QA checklists and automation for small content teams.", accent: "from-rose-500 to-pink-600" },
] as const;
export type Pillar = (typeof PILLARS)[number];
export const pillarBySlug = (slug: string) => PILLARS.find((p) => p.slug === slug);

/** The docs topics, in the order they show on /docs. `icon` is a key of DOC_ICONS in components/marketing/docs-icons. */
export const DOC_SECTIONS = [
  { slug: "get-started", name: "Get started", icon: "rocket", description: "Sign up, add your website and see your first results in about ten minutes." },
  { slug: "app", name: "Your dashboard", icon: "layout", description: "A tour of every tab in your site: the board, calendar, insights, search results and settings." },
  { slug: "ai-visibility", name: "AI visibility", icon: "sparkles", description: "Find out whether ChatGPT and Gemini name your business, and what to do when they do not." },
  { slug: "pipeline", name: "Content and publishing", icon: "pen", description: "How articles are planned, written, checked, reviewed by you and published to your website." },
  { slug: "connections", name: "Connect your tools", icon: "plug", description: "Link Google Search Console, analytics and your other accounts so the advice uses real data." },
  { slug: "account", name: "Plans, billing and help", icon: "life-buoy", description: "Credits, plans, invoices, answers to common questions and what to do when something goes wrong." },
] as const;
export type DocSectionSlug = (typeof DOC_SECTIONS)[number]["slug"];

function parseValue(raw: string): unknown {
  const v = raw.trim();
  if (v.startsWith("[") || v.startsWith("{")) {
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  }
  if (v === "true" || v === "false") return v === "true";
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  // A double-quoted value may hold escaped quotes (written by the admin export as JSON).
  if (v.length > 1 && v.startsWith('"') && v.endsWith('"')) {
    try {
      return JSON.parse(v) as string;
    } catch {
      /* fall through to the plain rule below */
    }
  }
  return v.replace(/^["'](.*)["']$/, "$1");
}

/** Splits "---\nkey: value\n---\nbody". Values: plain text, numbers, booleans or one-line JSON. */
export function parseFrontmatter(src: string): { data: Record<string, unknown>; body: string } {
  const m = src.replace(/^﻿/, "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: src };
  const data: Record<string, unknown> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i <= 0) continue;
    data[line.slice(0, i).trim()] = parseValue(line.slice(i + 1));
  }
  return { data, body: m[2] };
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z#0-9]+;/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 80);

const stripTags = (s: string) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

/** Markdown to HTML with heading ids, a table of contents, callouts, scrollable tables and safe external links. */
export function renderMarkdown(md: string): { html: string; toc: TocItem[] } {
  let html = marked.parse(fillCompanyTokens(md), { async: false, gfm: true }) as string;
  const toc: TocItem[] = [];
  const used = new Set<string>();
  html = html.replace(/<h([23])>([\s\S]*?)<\/h\1>/g, (_, lvl: string, inner: string) => {
    let id = slugify(stripTags(inner)) || "section";
    while (used.has(id)) id += "-x";
    used.add(id);
    toc.push({ id, text: stripTags(inner), level: Number(lvl) as 2 | 3 });
    return `<h${lvl} id="${id}"><a href="#${id}" class="anchor">${inner}</a></h${lvl}>`;
  });
  html = html.replace(/<blockquote>\s*<p><strong>(Note|Tip|Warning|Summary):<\/strong>/g, (_, kind: string) => `<blockquote class="callout callout-${kind.toLowerCase()}"><p><strong>${kind}:</strong>`);
  html = html.replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, "</table></div>");
  html = html.replace(/<a href="(https?:\/\/[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener noreferrer"');
  return { html, toc };
}

function readDir(dir: string): { slug: string; file: string }[] {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  return fs
    .readdirSync(abs)
    .filter((f) => f.endsWith(".md") && !f.startsWith("_"))
    .map((f) => ({ slug: f.replace(/\.md$/, ""), file: path.join(abs, f) }));
}

function load<T>(slug: string, file: string, transform?: (body: string) => string): Doc<T> {
  const { data, body: raw } = parseFrontmatter(fs.readFileSync(file, "utf8"));
  const body = transform ? transform(raw) : raw;
  const { html, toc } = renderMarkdown(body);
  const words = raw.split(/\s+/).filter(Boolean).length;
  return { slug, meta: data as T, html, toc, words, minutes: Math.max(1, Math.round(words / 230)) };
}

const withDefaults = (m: BlogMeta): BlogMeta => ({ ...m, tags: m.tags ?? [], faq: m.faq ?? [], author: m.author || "AgenticSEO Editorial Team" });

export const getPosts = cache((): Doc<BlogMeta>[] =>
  readDir("blog")
    .map(({ slug, file }) => load<BlogMeta>(slug, file))
    .map((d) => ({ ...d, meta: withDefaults(d.meta) }))
    .sort((a, b) => (b.meta.date ?? "").localeCompare(a.meta.date ?? "")),
);
export const getPost = (slug: string) => getPosts().find((p) => p.slug === slug);

export const getAlternatives = cache((): Doc<AltMeta>[] =>
  readDir("alternatives")
    .map(({ slug, file }) => load<AltMeta>(slug, file))
    .map((d) => ({ ...d, meta: { ...d.meta, switchIf: d.meta.switchIf ?? [], stayIf: d.meta.stayIf ?? [], compare: d.meta.compare ?? [], alternatives: d.meta.alternatives ?? [], faq: d.meta.faq ?? [] } }))
    .sort((a, b) => a.meta.competitor.localeCompare(b.meta.competitor)),
);
export const getAlternative = (slug: string) => getAlternatives().find((p) => p.slug === slug);

export const getLegalPages = cache((): Doc<PageMeta>[] =>
  readDir("legal")
    .map(({ slug, file }) => {
      // The title and description show in search results and in the page header, so the company tokens are filled there too.
      const d = load<PageMeta>(slug, file);
      return { ...d, meta: { ...d.meta, title: fillCompanyTokens(d.meta.title), description: fillCompanyTokens(d.meta.description) } };
    })
    .sort((a, b) => (a.meta.order ?? 99) - (b.meta.order ?? 99)),
);
export const getLegalPage = (slug: string) => getLegalPages().find((p) => p.slug === slug);

export type JourneyMeta = { title: string; description: string; chapter: number; tag: string; published: string; updated?: string };

/** The Journey chapters (content/journey), in order. Each "## Day N: ..." heading is one day of the story. */
export const getJourneyChapters = cache((): Doc<JourneyMeta>[] =>
  readDir("journey")
    .map(({ slug, file }) => load<JourneyMeta>(slug.replace(/^\d+-/, ""), file))
    .sort((a, b) => a.meta.chapter - b.meta.chapter),
);
export const getJourneyChapter = (slug: string) => getJourneyChapters().find((c) => c.slug === slug);

export type RoadmapLink = { label: string; href: string };
export type RoadmapItem = { tag: string; title: string; description: string; links: RoadmapLink[] };
export type RoadmapSection = { title: string; items: RoadmapItem[] };

/** The public product roadmap, from content/roadmap.md: one "## " section per status, one bullet per card. */
export const getRoadmap = cache((): { meta: PageMeta; sections: RoadmapSection[] } => {
  const { data, body } = parseFrontmatter(fs.readFileSync(path.join(ROOT, "roadmap.md"), "utf8"));
  const sections: RoadmapSection[] = [];
  for (const block of body.split(/^## /m).slice(1)) {
    const [heading, ...lines] = block.split("\n");
    const items: RoadmapItem[] = [];
    for (const line of lines) {
      const m = line.match(/^- \*\*(.+?)\*\*\s*(.*)$/);
      if (!m) continue;
      const [tag, ...rest] = m[1].split(": ");
      const hasTag = rest.length > 0;
      const links = [...m[2].matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)].map((l) => ({ label: l[1], href: l[2] }));
      items.push({
        tag: hasTag ? tag : "",
        title: hasTag ? rest.join(": ") : tag,
        description: m[2].replace(/\s*\[[^\]]+\]\([^)]+\)/g, "").trim(),
        links,
      });
    }
    sections.push({ title: heading.trim(), items });
  }
  return { meta: data as PageMeta, sections };
});

export type DocPage = Doc<PageMeta> & { section: string; href: string };
export const getDocs = cache((): DocPage[] =>
  DOC_SECTIONS.flatMap((s) =>
    readDir(path.join("docs", s.slug))
      .map(({ slug, file }) => {
        const href = `/docs/${s.slug}/${slug}`;
        return { ...load<PageMeta>(slug, file, (body) => linkTerms(body, { skipHref: href })), section: s.slug, href };
      })
      .sort((a, b) => (a.meta.order ?? 99) - (b.meta.order ?? 99)),
  ),
);
export const getDoc = (section: string, slug: string) => getDocs().find((d) => d.section === section && d.slug === slug);

/** The raw markdown body of a docs guide (no frontmatter), for the .md and agent-facing versions of the page. */
export function getDocMarkdown(section: string, slug: string): string | undefined {
  if (!/^[a-z0-9-]+$/.test(slug) || !DOC_SECTIONS.some((s) => s.slug === section)) return undefined;
  const file = path.join(ROOT, "docs", section, `${slug}.md`);
  if (!fs.existsSync(file)) return undefined;
  return fillCompanyTokens(parseFrontmatter(fs.readFileSync(file, "utf8")).body);
}

export function formatDate(d?: string) {
  if (!d) return "";
  return fmtDate(d);
}

/** The markdown body of a file post (without its frontmatter), for the admin panel's scores and export. */
export function getPostBody(slug: string): string | undefined {
  if (!/^[a-z0-9-]+$/.test(slug)) return undefined;
  const file = path.join(ROOT, "blog", `${slug}.md`);
  if (!fs.existsSync(file)) return undefined;
  return parseFrontmatter(fs.readFileSync(file, "utf8")).body;
}

/** Plain entries for the docs search boxes: title, description, topic and the headings of each guide. */
export const docSearchEntries = cache(() =>
  getDocs().map((d) => ({
    title: d.meta.title,
    description: d.meta.description,
    href: d.href,
    section: DOC_SECTIONS.find((s) => s.slug === d.section)?.name ?? "",
    keywords: d.toc.map((t) => t.text).join(" "),
  })),
);
