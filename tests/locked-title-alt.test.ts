import { altFixesFrom, applyAltFixes, lockedTitleFrom } from "@/lib/agents/writer";

const TITLE = "Best Peec AI Alternatives in 2026 (Including an All-in-One Option) · AgenticSEO";
const titleFix = `Frontmatter title: restore the locked title exactly, '${TITLE}'. Keep the meta title and meta description as they are.`;
const critical = `AI review: The frontmatter title was changed from the locked title. The brief says to keep '${TITLE}' exactly, but the draft uses 'Best Peec AI Alternatives in 2026'.`;
const altFix =
  "Plans and credits section, image below the plans table: change the alt text to 'AgenticSEO pricing page showing the Free, Starter and Pro plans.' The current alt text describes a generic cover ('AgenticSEO pricing cover, titled Pricing: AI visibility and SEO agents from $0.'), not the pricing page. Keep the image where it is.";

describe("lockedTitleFrom", () => {
  it("reads the exact title from the QA fix", () => expect(lockedTitleFrom([titleFix])).toBe(TITLE));
  it("reads it from the critical finding", () => expect(lockedTitleFrom([critical])).toBe(TITLE));
  it("reads it from the brief", () => expect(lockedTitleFrom([], `Keep the title '${TITLE}' exactly.`)).toBe(TITLE));
  it("returns null when no title is given", () => expect(lockedTitleFrom(["Add a TL;DR."])).toBeNull());
});

describe("alt text fixes", () => {
  it("pairs the old and new alt text", () =>
    expect(altFixesFrom([altFix])).toEqual([{ from: "AgenticSEO pricing cover, titled Pricing: AI visibility and SEO agents from $0.", to: "AgenticSEO pricing page showing the Free, Starter and Pro plans." }]));
  it("replaces the alt text in the body and the image list", () => {
    const [pair] = altFixesFrom([altFix]);
    const images = [{ alt: pair.from }];
    const out = applyAltFixes(`## Plans\n\n![${pair.from}](asset:1)\n`, images, [pair]);
    expect(out.body).toContain(`![${pair.to}](asset:1)`);
    expect(out.images[0].alt).toBe(pair.to);
  });
});

import { insertScreenshots, screenshotFixesFrom } from "@/lib/agents/writer";
import { screenshotFailedIn } from "@/lib/agents/content-context";

describe("screenshot fix", () => {
  const fix =
    "## What AgenticSEO costs for a switch (section 6): add the approved pricing screenshot captured from https://www.agenticseo.tools/pricing, placed after the plan table. Use alt text 'AgenticSEO pricing page showing Free, Starter and Pro plans.' Screenshot capture is working, so this image is required.";
  const body = "## Intro\n\nHi.\n\n## What AgenticSEO costs for a switch\n\n| Plan | Price |\n| --- | --- |\n| Free | $0 |\n\nAfter the table.\n\n## FAQ\n\nQ.\n";
  it("reads the heading, address and alt text", () =>
    expect(screenshotFixesFrom([fix])).toEqual([{ heading: "What AgenticSEO costs for a switch", url: "https://www.agenticseo.tools/pricing", alt: "AgenticSEO pricing page showing Free, Starter and Pro plans." }]));
  it("puts the image after the table, once", () => {
    const pairs = screenshotFixesFrom([fix]);
    const out = insertScreenshots(body, pairs);
    expect(out).toContain("| Free | $0 |\n\n![AgenticSEO pricing page showing Free, Starter and Pro plans.](screenshot:https://www.agenticseo.tools/pricing)\n\nAfter the table.");
    expect(insertScreenshots(out, pairs)).toBe(out);
  });
  it("sees a failed capture in the notes", () => {
    expect(screenshotFailedIn("Screenshot failed for https://x: timeout")).toBe(true);
    expect(screenshotFailedIn("kept")).toBe(false);
  });
});

import { anchorFixesFrom, applyAnchorFixes } from "@/lib/agents/writer";
import { keepsTitleFor } from "@/lib/agents/content-context";
import { autoFixDraft } from "@/lib/qa/autofix";

describe("link anchor fix", () => {
  const fix = "In '## How do you switch from Otterly.AI?', change the link anchor 'pricing' in 'compare the plans on pricing' to 'See pricing' and keep it pointing to https://www.agenticseo.tools/pricing.";
  it("replaces the link text and keeps the address", () => {
    const pairs = anchorFixesFrom([fix]);
    expect(pairs).toEqual([{ from: "pricing", context: "compare the plans on pricing", to: "See pricing" }]);
    const out = applyAnchorFixes("Please compare the plans on [pricing](https://www.agenticseo.tools/pricing) today.\n[pricing](https://x.com/other)", pairs);
    expect(out).toContain("[See pricing](https://www.agenticseo.tools/pricing)");
    expect(out).toContain("[pricing](https://x.com/other)");
  });
});

describe("screenshot fix, other wording", () => {
  const fix = "In the '## Otterly.AI vs AgenticSEO at a glance' section, add the required product screenshot of https://www.agenticseo.tools/pricing with the alt text 'AgenticSEO pricing plans showing Free, Starter and Pro.' The draft has none.";
  const body = "Intro.\n\n## Otterly.AI vs AgenticSEO at a glance\n\nText.\n\n## Next\n\nMore.\n";
  it("reads and places it", () => {
    const pairs = screenshotFixesFrom([fix]);
    expect(pairs).toHaveLength(1);
    expect(insertScreenshots(body, pairs)).toContain("Text.\n\n![AgenticSEO pricing plans showing Free, Starter and Pro.](screenshot:https://www.agenticseo.tools/pricing)\n\n## Next");
  });
  it("falls back to the first section when the heading is not found", () => {
    const out = insertScreenshots("## A\n\nx\n\n## B\n\ny\n", [{ heading: "Nope", url: "https://a.b/p", alt: "Alt text here" }]);
    expect(out).toContain("x\n\n![Alt text here](screenshot:https://a.b/p)\n\n## B");
  });
});

describe("a title the brief gives exactly is protected on a new article", () => {
  const T = "Best Peec AI Alternatives in 2026 (Including an All-in-One Option) · AgenticSEO";
  const brief = `Keep the title '${T}' exactly.`;
  it("keepsTitleFor is true for new content", () => expect(keepsTitleFor({ type: "new_content", brief }, false, null)).toBe(true));
  it("auto-fix does not shorten it when protected", () => {
    const rules = { maxReadingGrade: 12, banEmDash: false, bannedPhrases: [], ctaUrls: [], minWords: 10, minImages: 0, siteUrl: "https://www.agenticseo.tools" } as never;
    const out = autoFixDraft({ title: T, metaTitle: T, metaDescription: "d", bodyMarkdown: "## A\n\nHello there.\n", keyword: "peec ai alternatives", isRefresh: false, protectTitle: true }, rules);
    expect(out.input.title).toBe(T);
  });
});

describe("locked title is never a sentence fragment", () => {
  const T = "Best Profound Alternatives in 2026 (Including an All-in-One Option) · AgenticSEO";
  const bad = "Draft metadata Title field: the value is a broken note fragment ('s Title field and the Article headline read ...') rather than the locked title. Replace it with exactly '" + T + "'. Keep the H1.";
  it("skips the possessive apostrophe and the fragment, and finds the real title", () => expect(lockedTitleFrom([bad])).toBe(T));
  it("returns null for a writer's-notes sentence with no title", () =>
    expect(lockedTitleFrom(["Restore the locked title. The writer's Title field and the Article headline read 'kept as is' in the notes."])).toBeNull());
});

describe("screenshot fix without an address", () => {
  const fix = "Profound vs AgenticSEO section: the brief requires one pricing-page screenshot here, and the draft has no image. Insert the screenshot using the writer's image asset syntax, with alt text 'AgenticSEO pricing plans showing Free, Starter and Pro.'";
  it("takes the address from the brief and the heading from the section name", () =>
    expect(screenshotFixesFrom([fix], "Add one screenshot of https://www.agenticseo.tools/pricing in the comparison.")).toEqual([
      { heading: "Profound vs AgenticSEO", url: "https://www.agenticseo.tools/pricing", alt: "AgenticSEO pricing plans showing Free, Starter and Pro." },
    ]));
});

describe("locked title when the QA text also quotes the wrong title", () => {
  const T = "7 Best GEO Tools That Write Content and Measure AI Visibility · AgenticSEO";
  const WRONG = "Listed as tracking plus enterprise agents. Check the vendor for what each plan includes.";
  const fix = `Restore the locked title: the Title field reads '${WRONG}' instead of '${T}'. Make the Article headline match it.`;
  const critical = `Title changed from the locked string: the frontmatter Title field reads '${WRONG}' instead of '${T}'.`;
  it("picks the title with the site suffix, not the wrong one quoted first", () => {
    expect(lockedTitleFrom([fix], "", { brand: "AgenticSEO" })).toBe(T);
    expect(lockedTitleFrom([critical], "", { brand: "AgenticSEO" })).toBe(T);
  });
  it("without a suffix it still rejects the draft's current title and sentences", () => {
    expect(lockedTitleFrom([`Restore the locked title: the Title field reads '${WRONG}' instead of 'Seven Best GEO Tools for Writers and Trackers'.`], "", { reject: [WRONG] })).toBe("Seven Best GEO Tools for Writers and Trackers");
  });
  it("reads the brief first", () => expect(lockedTitleFrom([fix], `Keep the title '${T}' exactly.`, { brand: "AgenticSEO" })).toBe(T));
});
