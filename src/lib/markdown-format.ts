// Markdown export formats: how an article's .md file is laid out so a website's importer accepts it.
// No server-only import, so forms can use the labels and the pure functions can be tested.

export const MARKDOWN_FORMATS = ["standard", "1ai-tools"] as const;
export type MarkdownFormatId = (typeof MARKDOWN_FORMATS)[number];

export const MARKDOWN_FORMAT_LABEL: Record<MarkdownFormatId, string> = {
  standard: "Default",
  "1ai-tools": "1ai.tools",
};

export function isMarkdownFormat(v: unknown): v is MarkdownFormatId {
  return typeof v === "string" && (MARKDOWN_FORMATS as readonly string[]).includes(v);
}

/** What is stored on the site. `source` is "manual" when the user chose it, which detection never overwrites. */
export type MarkdownFormatInfo = {
  id: MarkdownFormatId;
  source: "detected" | "manual" | "";
};

export const DEFAULT_MARKDOWN_FORMAT: MarkdownFormatInfo = { id: "standard", source: "" };

/**
 * Picks the format for a website. A site's HTML does not say how its importer reads Markdown, so this matches the
 * websites whose import format we know. Every other site gets the standard format until the user chooses one.
 */
export function detectMarkdownFormat(siteUrl: string): MarkdownFormatId {
  let host = "";
  try {
    host = new URL(siteUrl).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "standard";
  }
  if (host === "1ai.tools" || host.endsWith(".1ai.tools")) return "1ai-tools";
  return "standard";
}

export type MarkdownArticle = {
  title: string;
  slug: string;
  metaTitle: string;
  metaDescription: string;
  excerpt: string;
  bodyMarkdown: string;
  faq: { question: string; answer: string }[];
};

export type MarkdownSite = { name: string; audience: string };

/** Renders an article's Markdown in the chosen format. `bodyMarkdown` is the article body without the FAQ. */
export function renderArticleMarkdown(a: MarkdownArticle, format: MarkdownFormatId, site: MarkdownSite): string {
  if (format === "1ai-tools") return render1aiTools(a, site);
  return `---\ntitle: ${JSON.stringify(a.title)}\nslug: ${JSON.stringify(a.slug)}\nmetaTitle: ${JSON.stringify(a.metaTitle)}\ndescription: ${JSON.stringify(a.metaDescription)}\n---\n\n# ${a.title}\n\n${a.bodyMarkdown}\n`;
}

function render1aiTools(a: MarkdownArticle, site: MarkdownSite): string {
  const front = [
    ["title", a.title],
    ["slug", a.slug],
    ["excerpt", a.excerpt || a.metaDescription],
    ["track", ""],
    ["kind", "guide"],
    ["audience", site.audience],
    ["emoji", ""],
    ["autoCategory", ""],
    ["metaTitle", a.metaTitle],
    ["metaDescription", a.metaDescription],
    ["author", `${site.name} editors`],
  ]
    .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
    .join("\n");

  // Split the body at the first "## " heading: what comes before it is the intro, the rest is the body. A FAQ heading
  // at the end is removed from the body, because the FAQ is written from the article's FAQ list below.
  const noH1 = a.bodyMarkdown.replace(/^#\s+.+\n+/, "");
  const faqStart = noH1.search(/^##\s+(FAQ|Frequently asked questions)\b.*$/im);
  const main = faqStart === -1 ? noH1 : noH1.slice(0, faqStart);
  // The TL;DR section, when it comes first, is part of the intro too, as in the 1ai.tools layout.
  const firstH2 = main.search(/^##\s+/m);
  const tldr = main.slice(firstH2 === -1 ? 0 : firstH2).match(/^##\s+TL;?DR\b[^\n]*\n[\s\S]*?(?=^##\s|$(?![\s\S]))/im);
  const introEnd = tldr && firstH2 !== -1 ? firstH2 + (tldr.index ?? 0) + tldr[0].length : firstH2;
  const intro = (introEnd === -1 ? main : main.slice(0, introEnd === firstH2 ? firstH2 : introEnd)).trim();
  const body = (introEnd === -1 ? "" : main.slice(introEnd)).trim();

  const faq = a.faq.map((f) => `Q: ${f.question.trim()}\nA: ${f.answer.trim()}`).join("\n\n");

  return `---\n${front}\n---\n\n<!-- intro -->\n${intro}\n<!-- /intro -->\n\n<!-- body -->\n${body}\n<!-- /body -->\n\n<!-- items -->\n\n<!-- /items -->\n\n<!-- faq -->\n${faq}\n<!-- /faq -->\n`;
}
