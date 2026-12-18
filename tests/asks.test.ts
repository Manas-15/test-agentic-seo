import { buildAsks, isFactsConflict } from "@/lib/qa/asks";

const check = (id: string, label: string, detail: string, critical: boolean) => ({ id, label, passed: false, critical, detail });

describe("buildAsks", () => {
  const qa = {
    checks: [
      check("word_count", "Enough depth", "743 words (minimum 900).", true),
      check("images", "Images", "0 images (minimum 1).", true),
      check("tldr", "TL;DR near the top", "Add a TL;DR section at the top of the article.", true),
      check("meta_title", "Meta title", "74 characters (aim for 60 or fewer).", false),
      { id: "reading_grade", label: "Reading level", passed: true, critical: true, detail: "ok" },
    ],
    areaScores: { accuracy: 2, voice: 4 },
    criticalFails: ["Unsourced study: the FAQ cites one Ahrefs matched test.", "Enough depth: 743 words (minimum 900)."],
    requiredFixes: ['Raise the "accuracy" area score (now 2/5).', "Remove the Ahrefs sentence from the FAQ answer."],
  };
  const asks = buildAsks(qa);

  it("gives the exact word gap for a short article", () => {
    expect(asks.find((a) => a.id === "word_count")?.ask).toContain("Add about 157 words");
  });
  it("says where each change is made", () => {
    expect(asks.find((a) => a.id === "images")?.where).toBe("image");
    expect(asks.find((a) => a.id === "meta_title")?.where).toBe("metaTitle");
    expect(asks.find((a) => a.id === "tldr")?.where).toBe("body");
  });
  it("marks what only a person can do", () => {
    expect(asks.find((a) => a.id === "images")?.needsYou).toBe(true);
    expect(asks.find((a) => a.id === "tldr")?.needsYou).toBe(false);
    expect(asks.find((a) => a.id === "area-accuracy")?.needsYou).toBe(true);
  });
  it("lists must-fix before optional, and skips passed checks, duplicates and the generic score line", () => {
    expect(asks.map((a) => a.id)).not.toContain("reading_grade");
    expect(asks.filter((a) => a.ask.includes("743 words")).length).toBe(1);
    expect(asks.some((a) => /^Raise the/.test(a.ask))).toBe(false);
    expect(asks[asks.length - 1].must).toBe(false);
    expect(asks.some((a) => a.ask.includes("Remove the Ahrefs sentence"))).toBe(true);
  });
});

describe("facts conflict", () => {
  const text = "Live pricing page conflicts with approved facts. Outdated fact: the Free plan limits. Update the approved facts in Settings before publish.";
  it("is detected, and becomes one ask that points at the approved facts", () => {
    expect(isFactsConflict(text)).toBe(true);
    expect(isFactsConflict("Featured tool without a link: Wellows.")).toBe(false);
    const asks = buildAsks({ checks: [], areaScores: {}, criticalFails: [text], requiredFixes: [] });
    expect(asks[0].id).toBe("facts-conflict");
    expect(asks[0].needsYou).toBe(true);
    expect(asks[0].setting?.section).toBe("business");
  });
});
