import { scorePost } from "@/lib/blog/score";
import { parseUpload, slugify, toMarkdown, validatePost, type PostInput } from "@/lib/blog/store";
import { parseFrontmatter } from "@/lib/content";

const body = `Most founders ask which AI visibility tools are worth paying for. This guide compares five tools by price, coverage and fit, and says which one to pick for each stage.

## Why AI answers name some brands

AI assistants pick brands from sources they trust. [Google's guidance](https://developers.google.com/search/docs) explains how pages are found, and [Schema.org](https://schema.org) explains how to mark them up.

- Give a direct answer first.
- Name your sources.
- Keep facts current.

## The five tools

| Tool | Price | Best for |
| --- | --- | --- |
| Alpha | $49 | Small teams |
| Beta | $99 | Agencies |
| Gamma | $199 | Enterprises |

See also [our tools list](/blog/best-ai-visibility-tools) and [the category page](/blog/category/tools).

## How to choose

${"Pick the tool that matches your team size and budget, then test it for a month. ".repeat(40)}

## FAQ

Answer the buyer question in one sentence.
`;

const faq = [
  { q: "Which tool is cheapest?", a: "Alpha, at $49 a month." },
  { q: "Is there a free plan?", a: "Some tools offer one." },
  { q: "How long should I test?", a: "About a month." },
];

describe("scorePost", () => {
  it("scores a structured article high on AEO and GEO", () => {
    const s = scorePost({ title: "Best AI visibility tools in 2026", description: "Compare five AI visibility tools by price, coverage and fit.", keyword: "AI visibility tools", faq, bodyMarkdown: body });
    expect(s.aeo).toBeGreaterThanOrEqual(60);
    expect(s.geo).toBeGreaterThanOrEqual(60);
    expect(s.checks.find((c) => c.label === "Sources linked")?.passed).toBe(true);
    expect(s.checks.find((c) => c.label === "FAQ")?.passed).toBe(true);
  });

  it("scores a thin draft low and explains what fails", () => {
    const s = scorePost({ title: "Tools", description: "", keyword: "", faq: [], bodyMarkdown: "Short text with no structure at all here." });
    expect(s.seo).toBeLessThan(60);
    expect(s.geo).toBeLessThan(60);
    const failing = s.checks.filter((c) => !c.passed);
    expect(failing.length).toBeGreaterThan(0);
    expect(failing.every((c) => c.detail.length > 0)).toBe(true);
  });

  it("keeps every score between 0 and 100", () => {
    const s = scorePost({ title: "x", description: "", keyword: "", faq: [], bodyMarkdown: "" });
    for (const v of [s.seo, s.aeo, s.geo]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(100);
    }
  });
});

describe("markdown upload and export", () => {
  it("reads frontmatter, tags as text, FAQ and the body", () => {
    const raw = `---\ntitle: "Hello world"\ndescription: "A short one"\npillar: analytics\ntags: ai, seo\nfaq: [{"q":"Why?","a":"Because."}]\n---\n\n## Intro\n\nBody text.\n`;
    const p = parseUpload(raw, "Hello World.md");
    expect(p.title).toBe("Hello world");
    expect(p.pillar).toBe("analytics");
    expect(p.tags).toEqual(["ai", "seo"]);
    expect(p.faq).toEqual([{ q: "Why?", a: "Because." }]);
    expect(p.slug).toBe("hello-world");
    expect(p.bodyMarkdown.startsWith("## Intro")).toBe(true);
  });

  it("exports a post that uploads back to the same fields", () => {
    const post: PostInput = { slug: "round-trip", title: 'A "quoted" title', description: "Desc", pillar: "tools", type: "guide", keyword: "kw", tags: ["a", "b"], faq, author: "Editor", bodyMarkdown: body.trim() };
    const back = parseUpload(toMarkdown({ ...post, date: "2026-11-01" }), "round-trip.md");
    expect(back).toEqual(post);
    expect(parseFrontmatter(toMarkdown(post)).data.date).toBeDefined();
  });

  it("slugifies titles and filenames", () => {
    expect(slugify("  Best AI Tools, 2026!  ")).toBe("best-ai-tools-2026");
  });
});

describe("validatePost", () => {
  const ok: PostInput = { slug: "good-post", title: "Good", description: "", pillar: "tools", type: "guide", keyword: "", tags: [], faq: [], author: "", bodyMarkdown: "x".repeat(300) };
  it("accepts a complete post", () => {
    expect(validatePost(ok)).toBeNull();
  });
  it("rejects a bad slug, empty title and a short body", () => {
    expect(validatePost({ ...ok, slug: "Bad Slug" })).toMatch(/slug/);
    expect(validatePost({ ...ok, title: " " })).toMatch(/title/);
    expect(validatePost({ ...ok, bodyMarkdown: "short" })).toMatch(/200/);
  });
});
