import { quotedFindings, removeUnsupportedSentences } from "@/lib/qa/unsupported";

// The last automatic rewrite deletes claims the approved facts do not support. Facts here: one price, no percentages.
const FACTS = "Per site plan: $69 per site per month. Free plan: $0.";

describe("unsupported claims are deleted", () => {
  it("takes the text QA quoted in its findings", () => {
    const quotes = quotedFindings([
      "Invented product capability: the answer block says 'QA blocks unsupported claims'. The approved facts only confirm a QA gate.",
    ]);
    expect(quotes).toContain("QA blocks unsupported claims");
  });

  it("removes a sentence QA quoted, and keeps the rest of the paragraph", () => {
    const body = "Pick a tool that fits. QA blocks unsupported claims in every draft. Judge it over a month.";
    const out = removeUnsupportedSentences(body, FACTS, ["QA blocks unsupported claims"]);
    expect(out.text).toBe("Pick a tool that fits. Judge it over a month.");
    expect(out.removed).toEqual(["QA blocks unsupported claims in every draft."]);
  });

  it("removes a product rule that AgenticSEO states with a percentage the facts do not have", () => {
    const body = "AgenticSEO counts a prompt as visible at 50% or more. Read the rate as a trend.";
    const out = removeUnsupportedSentences(body, FACTS, []);
    expect(out.text).toBe("Read the rate as a trend.");
  });

  it("removes a price the facts do not state", () => {
    const body = "The per site plan starts at $49 a month. The free plan costs $0.";
    const out = removeUnsupportedSentences(body, FACTS, []);
    expect(out.text).toBe("The free plan costs $0.");
  });

  it("keeps worked examples, headings, tables and sentences with approved numbers", () => {
    const body = [
      "## Tracker or publisher?",
      "| Tool | Price |",
      "If the AI names you in 3 of 5 runs, the rate is 60%.",
      "The per site plan is $69 per site per month.",
    ].join("\n");
    const out = removeUnsupportedSentences(body, FACTS, []);
    expect(out.text).toBe(body);
    expect(out.removed).toEqual([]);
  });
});
