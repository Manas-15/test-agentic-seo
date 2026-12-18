import { autoFixDraft, fixCanonicalHost, fixEmDashes, fixExtraH1 } from "@/lib/qa/autofix";
import type { CheckInput, CheckRules } from "@/lib/qa/checks";

const rules: CheckRules = {
  maxReadingGrade: 12,
  banEmDash: true,
  bannedPhrases: [],
  minWords: 5,
  minImages: 0,
  imagesCritical: false,
  ctaUrls: [],
  siteUrl: "https://acme.test",
};

const base = (bodyMarkdown: string, extra: Partial<CheckInput> = {}): CheckInput => ({
  title: "Payroll Software for Small Business: A Simple Guide",
  metaTitle: "Payroll software for small business",
  metaDescription: "Learn how payroll software for small business saves time and keeps pay on schedule every month.",
  bodyMarkdown,
  keyword: "payroll software for small business",
  isRefresh: false,
  ...extra,
});

const status = (checks: { id: string; passed: boolean }[], id: string) => checks.find((c) => c.id === id)?.passed;

describe("fixEmDashes", () => {
  it("turns a spaced em dash into a comma", () => {
    expect(fixEmDashes("It is simple — set it up once.")).toBe("It is simple, set it up once.");
  });
  it("turns an en dash with spaces into a comma", () => {
    expect(fixEmDashes("Pay runs monthly – check the totals.")).toBe("Pay runs monthly, check the totals.");
  });
  it("does not leave a comma before a period", () => {
    expect(fixEmDashes("It is easy — done.")).toBe("It is easy, done.");
    expect(fixEmDashes("It is easy — it is done.")).toBe("It is easy, it is done.");
    expect(fixEmDashes("Done. — Next step.")).toBe("Done. Next step.");
    expect(fixEmDashes("Stop here.— Next step.")).toBe("Stop here. Next step.");
  });
  it("leaves an en dash in a number range alone", () => {
    expect(fixEmDashes("Between 2020–2024 the rules changed.")).toBe("Between 2020–2024 the rules changed.");
  });
});

describe("fixCanonicalHost", () => {
  it("rewrites a www link to the canonical host", () => {
    expect(fixCanonicalHost("See [pricing](https://www.acme.test/pricing).", "https://acme.test")).toBe("See [pricing](https://acme.test/pricing).");
  });
  it("keeps a link that already uses the canonical host", () => {
    const md = "See [pricing](https://acme.test/pricing).";
    expect(fixCanonicalHost(md, "https://acme.test")).toBe(md);
  });
  it("does not touch links to other sites", () => {
    const md = "See [docs](https://www.other.test/docs).";
    expect(fixCanonicalHost(md, "https://acme.test")).toBe(md);
  });
});

describe("fixExtraH1", () => {
  it("turns a body H1 into H2", () => {
    expect(fixExtraH1("# Second title\n\nText.")).toBe("## Second title\n\nText.");
  });
  it("leaves H2 and H3 headings alone", () => {
    const md = "## Section\n### Detail";
    expect(fixExtraH1(md)).toBe(md);
  });
});

describe("autoFixDraft", () => {
  it("fixes em dashes, the www host and an extra H1, then passes those checks", () => {
    const md = [
      "## TL;DR",
      "Payroll software for small business is simple — you add staff once.",
      "",
      "# Another heading",
      "",
      "Read [pricing](https://www.acme.test/pricing) before you start.",
      "",
      "## Steps",
      "Set pay. Run it. Check the totals.",
    ].join("\n");
    const r = autoFixDraft(base(md), rules);
    expect(r.applied.map((a) => a.checkId).sort()).toEqual(["canonical_host", "em_dash", "heading_spacing", "no_h1"]);
    expect(status(r.before, "em_dash")).toBe(false);
    expect(status(r.after, "em_dash")).toBe(true);
    expect(status(r.after, "canonical_host")).toBe(true);
    expect(status(r.after, "no_h1")).toBe(true);
    expect(r.input.bodyMarkdown).not.toMatch(/—/);
    expect(r.input.bodyMarkdown).toContain("https://acme.test/pricing");
  });

  it("changes nothing when the draft already passes those checks", () => {
    const md = "## TL;DR\n\nPayroll is simple. You add staff once.\n\n## Steps\n\nSet pay. Run it.\n\n## More\n\nCheck the totals.";
    const r = autoFixDraft(base(md), rules);
    expect(r.applied).toEqual([]);
    expect(r.input.bodyMarkdown).toBe(md);
  });

  it("leaves failures that need a person, and reports them as remaining", () => {
    const md = "Short text with no summary and no sections.";
    const r = autoFixDraft(base(md), rules);
    expect(r.applied).toEqual([]);
    expect(r.remaining.map((c) => c.id)).toContain("tldr");
  });

  it("does not report a fix as applied when its check still fails after it", () => {
    // The em dash is in the title, but the title is not covered by the em dash fix when banEmDash is off.
    const r = autoFixDraft(base("## TL;DR\nText.", { title: "A — B" }), { ...rules, banEmDash: false });
    expect(r.applied.map((a) => a.checkId)).not.toContain("em_dash");
  });
});

describe("fixes built from the draft's own text", () => {
  const hub = [
    "Use cases",
    "",
    "## Start with the question your team already asks",
    "",
    "Pick the use case closest to your work. Each one gives you three questions to ask in order.",
    "",
    "## Chat with your data",
    "",
    "To chat with your data means asking plain-language questions about your own data file, then getting the answers as charts. You type the question the way you would ask a colleague.",
    "",
    "## How it works",
    "",
    "Bring one export, then ask three questions in order. Each answer shows its working.",
  ].join("\n");

  it("adds a TL;DR before the first H2, using sentences already in the article", () => {
    const r = autoFixDraft(base(hub, { keyword: "chat with your data" }), rules);
    expect(r.applied.map((a) => a.checkId)).toContain("tldr");
    expect(status(r.after, "tldr")).toBe(true);
    const body = r.input.bodyMarkdown;
    expect(body.indexOf("## TL;DR")).toBeLessThan(body.indexOf("## Start with"));
    for (const line of body.split("\n").filter((l) => l.startsWith("- "))) expect(hub).toContain(line.slice(2));
  });

  it("adds an FAQ whose answers come from the article", () => {
    const r = autoFixDraft(base(hub, { keyword: "chat with your data" }), rules);
    expect(r.applied.map((a) => a.checkId)).toContain("faq");
    expect(status(r.after, "faq")).toBe(true);
    expect(r.input.bodyMarkdown).toContain("### What is chat with your data?");
    expect(r.input.bodyMarkdown).toContain("### How does it work?");
  });

  it("does not add an FAQ when there are fewer than 2 questions to answer", () => {
    const r = autoFixDraft(base("A short page about something else entirely, with one plain paragraph.\n\n## Details\n\nSome detail here."), rules);
    expect(r.input.bodyMarkdown).not.toContain("## FAQ");
  });

  it("links a real privacy claim to the official page, and leaves the rest alone", () => {
    const md = "## TL;DR\n- Your data is stored for 30 days.\n\nYour data is stored in the EU. Nothing else changes here.\n\nA plain paragraph.";
    const r = autoFixDraft(base(md), { ...rules, docUrls: ["https://acme.test/privacy"] });
    expect(r.applied.map((a) => a.checkId)).toContain("claims_sourced");
    expect(r.input.bodyMarkdown).toContain("[privacy policy](https://acme.test/privacy)");
    expect(r.input.bodyMarkdown.trimEnd().endsWith("A plain paragraph.")).toBe(true);
  });

  it("does not treat 'chat with your data' as a privacy claim", () => {
    const md = "## TL;DR\n- Ask questions.\n\nTo chat with your data means asking plain questions about your own data file.";
    const r = autoFixDraft(base(md), { ...rules, docUrls: ["https://acme.test/privacy"] });
    expect(status(r.before, "claims_sourced")).toBe(true);
  });
});

describe("writer notes and long paragraphs", () => {
  it("removes a Writer notes section and keeps the rest", async () => {
    const { stripWriterNotes } = await import("@/lib/qa/autofix");
    const md = "## TL;DR\n\n- one\n\n## Section\n\nBody text.\n\n## Writer notes\n\nImpressions 400, clicks 3.\n\n## FAQ\n\n### Q?\n\nA.\n";
    const out = stripWriterNotes(md);
    expect(out).not.toMatch(/Writer notes|Impressions/);
    expect(out).toContain("## FAQ");
    expect(out).toContain("Body text.");
  });

  it("splits a paragraph over 80 words at sentence ends and loses no words", async () => {
    const { splitLongParagraphs } = await import("@/lib/qa/autofix");
    const sentence = "This is a plain sentence with exactly twelve words in it for the test.";
    const para = Array.from({ length: 10 }, () => sentence).join(" ");
    const out = splitLongParagraphs(`## H\n\n${para}\n\n- a list item`);
    const paras = out.split(/\n\s*\n/).filter((p) => !p.startsWith("#") && !p.startsWith("-"));
    expect(paras.length).toBeGreaterThan(1);
    for (const p of paras) expect(p.split(/\s+/).length).toBeLessThanOrEqual(80);
    expect(out.replace(/\s+/g, " ")).toContain(para);
  });
});

describe("external links limited by the brief", () => {
  const brief = "Links: the brief allows only the nine competitor URLs as external links. Otterly https://otterly.ai/pricing";
  it("reads the allowlist only when the brief limits external links", async () => {
    const { externalLinkAllowlist } = await import("@/lib/qa/checks");
    expect(externalLinkAllowlist("Link to any good source.", [])).toBeUndefined();
    expect(externalLinkAllowlist(brief, ["https://peec.ai"])).toEqual(["otterly.ai", "peec.ai"]);
  });
  it("turns links that are not allowed into plain text and keeps the rest", async () => {
    const { unlinkDisallowedExternal } = await import("@/lib/qa/autofix");
    const md = "Ask [ChatGPT](https://chatgpt.com) or [Otterly](https://www.otterly.ai/x). See [pricing](https://www.agenticseo.tools/pricing) and [Console](https://search.google.com/search-console). ![img](asset:abc)";
    const out = unlinkDisallowedExternal(md, ["otterly.ai"], "https://www.agenticseo.tools");
    expect(out).toContain("Ask ChatGPT or [Otterly](https://www.otterly.ai/x).");
    expect(out).toContain("[pricing](https://www.agenticseo.tools/pricing)");
    expect(out).toContain("See pricing and Console.".replace("See pricing", "See [pricing](https://www.agenticseo.tools/pricing)"));
    expect(out).toContain("![img](asset:abc)");
    expect(out).not.toContain("chatgpt.com");
  });
});

describe("a kept live title with a dash", () => {
  const live = "Analytics Use Cases by Team — DashboardGPT";
  const input = (extra: Partial<CheckInput> = {}) =>
    base("Plain words only here, and the page stays short.", { title: live, metaTitle: live, isRefresh: true, protectTitle: true, ...extra });

  it("is not counted by the em dash check", () => {
    expect(autoFixDraft(input(), rules).before.find((c) => c.id === "em_dash")?.passed).toBe(true);
  });
  it("is not rewritten by the fixer, while dashes in the body still are", () => {
    const fixed = autoFixDraft(input({ bodyMarkdown: "It is simple — set it up once." }), rules);
    expect(fixed.input.title).toBe(live);
    expect(fixed.input.metaTitle).toBe(live);
    expect(fixed.input.bodyMarkdown).toBe("It is simple, set it up once.");
  });
  it("is still fixed on a title we are free to change", () => {
    expect(autoFixDraft(input({ isRefresh: false, protectTitle: false }), rules).input.title).toBe("Analytics Use Cases by Team, DashboardGPT");
  });
});

import { fixHeadingSpacing, shortenTitle } from "@/lib/qa/autofix";
describe("shortenTitle", () => {
  it("cuts at the last natural break that keeps the keyword and fits", () => {
    const t = "Best Peec AI Alternatives in 2026: Pricing, Features and How to Pick One for Your Team";
    const out = shortenTitle(t, "peec ai alternatives");
    expect(out.length).toBeLessThanOrEqual(65);
    expect(out.toLowerCase()).toContain("peec ai alternatives");
    expect(t.startsWith(out)).toBe(true);
  });
  it("leaves a short title, or one it cannot cut safely, alone", () => {
    expect(shortenTitle("Short title about tools", "tools")).toBe("Short title about tools");
    const nobreak = "Extraordinarilylongtitlewithoutanyseparatorsthatkeepsgoingandgoingandgoingforeverandever";
    expect(shortenTitle(nobreak, "tools")).toBe(nobreak);
  });
});
describe("fixHeadingSpacing", () => {
  it("adds a blank line before and after headings, but not inside code fences", () => {
    const md = "Intro text.\n## First\nBody text.\n```\n## not a heading\n```\n### Second\nMore.";
    expect(fixHeadingSpacing(md)).toBe("Intro text.\n\n## First\n\nBody text.\n```\n## not a heading\n```\n\n### Second\n\nMore.");
  });
  it("changes nothing when spacing is already right", () => {
    const ok = "## A\n\nText.\n\n## B\n\nText.";
    expect(fixHeadingSpacing(ok)).toBe(ok);
  });
});
