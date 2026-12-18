import { BRIEF_SYSTEM, QA_SYSTEM } from "@/lib/agents/prompts";

describe("a narrow refresh brief does not cap the page length", () => {
  it("tells the brief writer that scope limits existing copy, not the finished size", () => {
    expect(BRIEF_SYSTEM).toMatch(/limits what happens to the existing copy, not the size of the finished page/);
    expect(BRIEF_SYSTEM).toMatch(/minimum length/);
  });
  it("tells QA that added on-topic material is not a scope violation", () => {
    expect(QA_SYSTEM).toMatch(/not a scope violation/);
  });
});

describe("QA does not escalate a brief that forbids competitor links", () => {
  it("lets the brief win over the featured-tool link rule", () => {
    expect(QA_SYSTEM).toMatch(/The brief wins over the rule that featured tools/);
    expect(QA_SYSTEM).toMatch(/never list it as an owner decision/);
  });
});
