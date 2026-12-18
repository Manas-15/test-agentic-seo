import { approvedMetaTitleIn, extraApprovedText } from "@/lib/agents/content-context";
import { explainUnfixed } from "@/lib/agents/unfixed";
import { productNumberViolations } from "@/lib/qa/checks";
import { removeUnsupportedSentences } from "@/lib/qa/unsupported";

const OLD = "Best Free Payroll Software Alternatives In India For 2026 | INDPayroll";
const NEW = "Free Payroll Software India: ₹0 Plan Limits and Upgrade Costs | INDPayroll";
const mustFix = `AI review: The meta title still reads '${OLD}'. It uses the prohibited superlative 'Best' and does not use the approved meta title '${NEW}'.`;
const alsoFix = `Meta title: replace the current meta title with the approved text '${NEW}'. Remove 'Best', 'Alternatives' and 'For 2026'.`;
const example = "Brand B (sample data) has 60 employees on Ultimate billed monthly: 60 × ₹89 = ₹5,340 a month, excluding GST.";
const exampleFix = `'When to move from Free to Essentials': add the required worked example: '${example}'`;

describe("approvedMetaTitleIn", () => {
  it("takes the approved title, not the wrong one quoted first", () => expect(approvedMetaTitleIn([mustFix], { reject: [OLD] })).toBe(NEW));
  it("reads it after 'replace ... with the approved text'", () => expect(approvedMetaTitleIn([alsoFix], { reject: [OLD] })).toBe(NEW));
  it("reads the new text in \"replace 'OLD' with 'NEW'\"", () => expect(approvedMetaTitleIn([`Meta title (new): replace '${OLD}' with '${NEW}'. The keyword must appear in both meta fields.`], { reject: [OLD] })).toBe(NEW));
  it("is null when the fix is not about the meta title", () => expect(approvedMetaTitleIn(["Add a TL;DR."])).toBeNull());
  it("never returns a title that is the draft's current one", () => expect(approvedMetaTitleIn([`Meta title: replace with '${OLD}'`], { reject: [OLD] })).toBeNull());
});

describe("figures a required fix asks for", () => {
  const facts = "Free plan: ₹0 per month, up to 10 employees.";
  const extra = extraApprovedText("", [exampleFix]);
  it("were flagged before", () => expect(productNumberViolations(example, facts).length).toBeGreaterThan(0));
  it("pass once the quoted fix counts as approved", () => expect(productNumberViolations(example, `${facts}\n${extra}`)).toEqual([]));
  it("the last-attempt cut keeps a sentence a fix asked for", () => {
    const body = `## Move\n\nSome intro.\n\n${example} More text here.\n`;
    const cut = removeUnsupportedSentences(body, facts, [], [example]);
    expect(cut.text).toContain("60 × ₹89");
    expect(cut.removed).toEqual([]);
  });
});

describe("explainUnfixed", () => {
  const qa = { requiredFixes: [alsoFix, exampleFix], criticalFails: [], checks: [] };
  it("explains a locked title in plain words", () => {
    const [line] = explainUnfixed(qa, { titleLocked: true, screenshots: true, approvedFacts: "" });
    expect(line).toMatch(/Why it is still open: This page's title is locked/);
    expect(line).toMatch(/What you can do:/);
  });
  it("names a missing approved fact", () => {
    const lines = explainUnfixed({ ...qa, requiredFixes: [exampleFix] }, { titleLocked: false, screenshots: true, approvedFacts: "Free plan: ₹0 per month." });
    expect(lines[0]).toMatch(/not in your approved product facts/);
  });
});

import { applyDeleteFixes, deleteFixesFrom, screenshotFixesFrom, stuckItems } from "@/lib/agents/writer";

describe("fixes the code applies itself", () => {
  const del = "'TDS Deposit & Filing Deadlines': delete 'For details, read our privacy policy' and its link to https://www.indpayroll.com/privacy-policy. The writer notes say this was done, but the draft still has it.";
  const body = "## Deadlines\n\nPay by the 7th. For details, read our [privacy policy](https://www.indpayroll.com/privacy-policy). Late fees apply.\n";
  it("reads the quote and the link from a delete fix", () => expect(deleteFixesFrom([del])).toEqual([{ quote: "For details, read our privacy policy", url: "https://www.indpayroll.com/privacy-policy" }]));
  it("removes the sentence in code", () => {
    const out = applyDeleteFixes(body, deleteFixesFrom([del]), []);
    expect(out.body).not.toMatch(/privacy/);
    expect(out.body).toContain("Pay by the 7th.");
    expect(out.body).toContain("Late fees apply.");
    expect(out.removed).toHaveLength(1);
  });
  it("keeps a link to the business's own documentation and reports it", () => {
    const out = applyDeleteFixes(body, deleteFixesFrom([del]), ["https://www.indpayroll.com/privacy-policy"]);
    expect(out.body).toContain("privacy policy");
    expect(out.skipped).toHaveLength(1);
  });
  it("puts a screenshot in the section the fix names in quotes", () => {
    const fix = "'Enter your income details': add the one product screenshot the brief names, captured from https://www.indpayroll.com/free-tools/tds-calculator, with alt text 'INDPayroll TDS on salary calculator showing annual CTC'.";
    expect(screenshotFixesFrom([fix])).toEqual([{ heading: "Enter your income details", url: "https://www.indpayroll.com/free-tools/tds-calculator", alt: "INDPayroll TDS on salary calculator showing annual CTC" }]);
  });
  it("finds an item asked in two rounds in a row", () => {
    const stuck = stuckItems([["The Title field is 'FY 2026-27', which changes the locked title."], ["The Title field is 'FY 2026-27', which changes the locked title.", "Other"], []]);
    expect(stuck).toEqual(["The Title field is 'FY 2026-27', which changes the locked title."]);
  });
});

import { applyReplaceFixes, replaceFixesFrom } from "@/lib/agents/writer";

describe("ticket #2 fixes as the reviewer worded them", () => {
  const fix5 = "'When to move from Free to Essentials': replace the vague 'Later, Brand B (sample data) grows...' paragraph with the required worked example: 'Brand B (sample data) has 60 employees on Ultimate billed monthly: 60 × ₹89 = ₹5,340 a month, excluding GST.' Make clear that advanced leave and overtime management are Ultimate features. The writer notes say this line was added, but it is not in the draft.";
  const fix4 = "'Download on web, iOS and Android': add the approved INDPayroll product screenshot from https://www.indpayroll.com/ with alt text 'INDPayroll payroll software dashboard on web'. Screenshot capture is working. The only image in the draft is the generated blog cover, which does not satisfy this requirement.";
  const fix2 = "Meta title: replace the current meta title with the approved text 'Free Payroll Software India: ₹0 Plan Limits and Upgrade Costs | INDPayroll'. Remove 'Best', 'Alternatives' and 'For 2026'. The brief's stated count of 72 characters is off; the approved text is 74 characters, so keep the approved wording as written.";
  it("reads the replace fix", () => {
    const [r] = replaceFixesFrom([fix5]);
    expect(r.from).toBe("Later, Brand B (sample data) grows");
    expect(r.to).toBe("Brand B (sample data) has 60 employees on Ultimate billed monthly: 60 × ₹89 = ₹5,340 a month, excluding GST.");
    expect(r.whole).toBe(true);
  });
  it("swaps the vague paragraph for the required example", () => {
    const body = "## When to move from Free to Essentials\n\nUse Free first.\n\nLater, Brand B (sample data) grows and needs more. It pays more.\n\n## FAQ\n";
    const out = applyReplaceFixes(body, replaceFixesFrom([fix5]));
    expect(out.body).toContain("60 × ₹89 = ₹5,340");
    expect(out.body).not.toContain("Later, Brand B");
    expect(out.body).toContain("Use Free first.");
  });
  it("does not replace twice", () => {
    const once = applyReplaceFixes("Later, Brand B (sample data) grows.\n", replaceFixesFrom([fix5])).body;
    expect(applyReplaceFixes(once, replaceFixesFrom([fix5])).replaced).toEqual([]);
  });
  it("places the screenshot under the named heading", () => expect(screenshotFixesFrom([fix4])[0]).toEqual({ heading: "Download on web, iOS and Android", url: "https://www.indpayroll.com/", alt: "INDPayroll payroll software dashboard on web" }));
  it("finds the approved meta title", () => expect(approvedMetaTitleIn([fix2], { reject: ["Best Free Payroll Software Alternatives In India For 2026 | INDPayroll"], maxChars: 80 })).toBe("Free Payroll Software India: ₹0 Plan Limits and Upgrade Costs | INDPayroll"));
});
