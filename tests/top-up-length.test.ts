import { topUpLength } from "@/lib/agents/writer";

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");
const body = `Intro text here.\n\n## First\n${words(50)}\n\n## Second\n${words(50)}\n`;

function ctx(answers: string[], min = 200) {
  const calls: string[] = [];
  return {
    calls,
    ctx: {
      config: { qa: { minWords: min, maxReadingGrade: 7, banEmDash: true } },
      log: () => {},
      llm: () => ({ text: async (r: { prompt: string }) => (calls.push(r.prompt), answers.shift() ?? "") }),
    } as never,
  };
}
const ticket = { number: 1, title: "T", keyword: "k", intent: "i", brief: "brief" } as never;

describe("topUpLength", () => {
  it("does nothing, and makes no call, when the draft is long enough", async () => {
    const c = ctx([], 50);
    expect(await topUpLength(c.ctx, ticket, body, "", [])).toBe(body);
    expect(c.calls).toHaveLength(0);
  });

  it("adds the writer's new sections after the existing text and leaves the existing text alone", async () => {
    const c = ctx([`<add after="END">\n## Extra detail\n${words(150)}\n</add>`]);
    const out = await topUpLength(c.ctx, ticket, body, "", []);
    expect(out).toContain("## First\n" + words(50));
    expect(out).toContain("## Extra detail");
    expect(out.indexOf("## Extra detail")).toBeGreaterThan(out.indexOf("## Second"));
    expect(c.calls).toHaveLength(1);
    expect(c.calls[0]).toMatch(/needs at least 200/);
  });

  it("tries a second time when the first answer is still short, then stops", async () => {
    const c = ctx([`<add after="END">\n## One\n${words(20)}\n</add>`, `<add after="END">\n## Two\n${words(200)}\n</add>`]);
    const out = await topUpLength(c.ctx, ticket, body, "", []);
    expect(out).toContain("## One");
    expect(out).toContain("## Two");
    expect(c.calls).toHaveLength(2);
  });

  it("gives up after two tries and keeps the draft when the writer returns nothing usable", async () => {
    const c = ctx(["no blocks here", "still none"]);
    expect(await topUpLength(c.ctx, ticket, body, "", [])).toBe(body);
    expect(c.calls).toHaveLength(2);
  });
});

import { rewriteWorklist } from "@/lib/agents/writer";
describe("rewriteWorklist", () => {
  it("leaves out items only a person can do", () => {
    const qa = {
      checks: [{ id: "product_image", label: "Uses an approved product screenshot", passed: false, critical: true, detail: "x" }],
      criticalFails: ["Uses an approved product screenshot: x"],
      requiredFixes: ["Uses an approved product screenshot: x", "Reword the closing paragraph."],
      areaScores: {},
      summary: "",
    } as never;
    const w = rewriteWorklist(qa);
    expect(w.fixes).toEqual(["Reword the closing paragraph."]);
  });
});

import { exactNotesFrom } from "@/lib/agents/writer";
describe("rewriteWorklist for a locked title and no screenshots", () => {
  const qa = {
    checks: [],
    criticalFails: [],
    requiredFixes: [
      "Title must contain the keyword. Edit the title.",
      "Metadata: reconcile the Title field with the existing title.",
      "Target page: add the approved pricing screenshot after the paragraph.",
      "Metadata: set the Writer notes field to exactly 'No title or meta changes. Links only.' Keep it out of the body.",
      "Reword the closing paragraph.",
    ],
    areaScores: {},
    summary: "",
  } as never;
  it("drops asks the writer cannot meet", () => {
    const w = rewriteWorklist(qa, { titleLocked: true, screenshots: false });
    expect(w.fixes).toEqual([
      "Metadata: set the Writer notes field to exactly 'No title or meta changes. Links only.' Keep it out of the body.",
      "Reword the closing paragraph.",
    ]);
  });
  it("keeps them when they can be met", () => {
    expect(rewriteWorklist(qa, { titleLocked: false, screenshots: true }).fixes).toHaveLength(5);
  });
  it("reads the exact notes text", () => {
    expect(exactNotesFrom((qa as { requiredFixes: string[] }).requiredFixes)).toEqual(["No title or meta changes. Links only."]);
  });
});
