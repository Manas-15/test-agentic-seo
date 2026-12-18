import { isSafePageFilePath, pageContentMarkdown, pageFileFor, pagePathKey, parsePageContentMarkdown, withPageFile } from "@/lib/integrations/page-files";

describe("pagePathKey", () => {
  it("keys a page by its lowercase path, without a trailing slash", () => {
    expect(pagePathKey("https://wakeupsales.com/Pricing/")).toBe("/pricing");
    expect(pagePathKey("/pricing")).toBe("/pricing");
    expect(pagePathKey("https://wakeupsales.com/")).toBe("/");
    expect(pagePathKey("https://wakeupsales.com/pricing?ref=x#top")).toBe("/pricing");
  });
});

describe("isSafePageFilePath", () => {
  it("accepts Markdown files inside a page content folder", () => {
    expect(isSafePageFilePath("content/pages/pricing.md")).toBe(true);
    expect(isSafePageFilePath("src/content/pages/features/sso.md")).toBe(true);
  });

  it("rejects anything outside the page folders or with a way out of them", () => {
    expect(isSafePageFilePath("content/blog/post.md")).toBe(false);
    expect(isSafePageFilePath("app/pricing/page.tsx")).toBe(false);
    expect(isSafePageFilePath("content/pages/pricing.mdx")).toBe(false);
    expect(isSafePageFilePath("content/pages/../../package.json")).toBe(false);
    expect(isSafePageFilePath("/content/pages/pricing.md")).toBe(false);
    expect(isSafePageFilePath("content/pages//pricing.md")).toBe(false);
    expect(isSafePageFilePath("content/pages/.md")).toBe(false);
    expect(isSafePageFilePath("content\\pages\\pricing.md")).toBe(false);
    expect(isSafePageFilePath("")).toBe(false);
  });
});

describe("mapping", () => {
  it("sets, reads and clears one page without touching the others", () => {
    let m = withPageFile(undefined, "https://wakeupsales.com/pricing", "content/pages/pricing.md");
    m = withPageFile(m, "https://wakeupsales.com/features", "content/pages/features.md");
    expect(pageFileFor(m, "https://wakeupsales.com/pricing/")).toBe("content/pages/pricing.md");
    expect(pageFileFor(m, "https://wakeupsales.com/features")).toBe("content/pages/features.md");
    m = withPageFile(m, "https://wakeupsales.com/pricing", "");
    expect(pageFileFor(m, "https://wakeupsales.com/pricing")).toBeNull();
    expect(pageFileFor(m, "https://wakeupsales.com/features")).toBe("content/pages/features.md");
  });

  it("returns null when no mapping exists", () => {
    expect(pageFileFor(undefined, "https://wakeupsales.com/pricing")).toBeNull();
  });

  it("does not change the mapping it was given", () => {
    const before = { "/pricing": "content/pages/pricing.md" };
    withPageFile(before, "/features", "content/pages/features.md");
    expect(before).toEqual({ "/pricing": "content/pages/pricing.md" });
  });
});

describe("pageContentMarkdown", () => {
  it("writes front matter and body that read back exactly", () => {
    const md = pageContentMarkdown({
      title: 'Pricing: "start free"',
      metaTitle: "",
      metaDescription: "Plans for teams.\nStart free.",
      bodyMarkdown: "## Plans\n\nPick one.\n",
    });
    expect(md.startsWith("---\n")).toBe(true);
    const back = parsePageContentMarkdown(md);
    expect(back).toEqual({
      title: 'Pricing: "start free"',
      metaTitle: 'Pricing: "start free"',
      description: "Plans for teams. Start free.",
      body: "## Plans\n\nPick one.",
    });
  });

  it("returns null for text without front matter", () => {
    expect(parsePageContentMarkdown("just text")).toBeNull();
  });
});
