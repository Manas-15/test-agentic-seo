import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BRIEF_SYSTEM, WRITER_SYSTEM } from "@/lib/agents/prompts";
import { CODE_RULES, REVIEW_RULES, qaRulesText } from "@/lib/qa/rules";

// Every QA check has a rule the brief and the writer are given, so the writer can comply with what QA checks.

const checksSource = readFileSync(join(__dirname, "..", "src", "lib", "qa", "checks.ts"), "utf8");
const checkIds = [...new Set([...checksSource.matchAll(/add\(\s*"([a-z0-9_]+)"/g)].map((m) => m[1]))];

describe("QA rules", () => {
  it("has one rule for every code check in checks.ts, and no extra ids", () => {
    const ruleIds = CODE_RULES.map((r) => r.id);
    expect(new Set(ruleIds).size).toBe(ruleIds.length);
    expect(checkIds.length).toBeGreaterThan(20);
    for (const id of checkIds) expect(ruleIds).toContain(id);
    for (const id of ruleIds) expect(checkIds).toContain(id);
  });

  it("the brief and the writer are both given every code rule and every reviewer rule", () => {
    for (const r of CODE_RULES) {
      expect(BRIEF_SYSTEM).toContain(r.rule);
      expect(WRITER_SYSTEM).toContain(r.rule);
    }
    for (const r of REVIEW_RULES) {
      expect(BRIEF_SYSTEM).toContain(r);
      expect(WRITER_SYSTEM).toContain(r);
    }
    expect(qaRulesText()).toContain("Reviewer rules");
  });

  it("tells the brief to state each rule that applies to the ticket", () => {
    expect(BRIEF_SYSTEM).toMatch(/Every QA rule/);
    expect(BRIEF_SYSTEM).toMatch(/For each rule that applies to this ticket, add it to the QA acceptance criteria/);
  });

  it("tells the writer to leave out a figure or claim that is not in the approved facts", () => {
    expect(WRITER_SYSTEM).toMatch(/Missing facts: if the article needs a price, limit, number, date, statistic or product claim that is not in the approved facts or the brief, leave that claim out/);
  });
});
