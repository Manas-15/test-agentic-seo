import { evaluateReadiness, visibleText, type ReadinessInput } from "@/lib/seo/agent-readiness";

const ORIGIN = "https://docs.example.com";
const rich = `<html><body><main><h1>Guide</h1>${"<p>Real documentation text for agents. </p>".repeat(20)}</main></body></html>`;
const shell = `<html><body><div id="__next"></div><script>${"x".repeat(5000)}</script></body></html>`;

function base(over: Partial<ReadinessInput> = {}): ReadinessInput {
  const llms = `# Docs\n\n> Summary\n\n## Guides\n- [Intro](${ORIGIN}/a): intro\n- [Setup](${ORIGIN}/b): setup\n`;
  return {
    origin: ORIGIN,
    inventoryPaths: [`${ORIGIN}/a`, `${ORIGIN}/b`],
    pages: [
      { url: `${ORIGIN}/a`, status: 200, html: rich, md: { status: 200, type: "text/markdown", body: "# Intro" }, negotiated: { status: 200, type: "text/markdown", body: "# Intro" } },
      { url: `${ORIGIN}/b`, status: 200, html: rich, md: { status: 404, type: "text/html", body: "" }, negotiated: { status: 200, type: "text/html", body: "" } },
    ],
    llmsTxt: { status: 200, type: "text/plain", body: llms },
    badUrlStatus: 404,
    llmsLinks: [{ url: `${ORIGIN}/a`, status: 200 }, { url: `${ORIGIN}/b`, status: 200 }],
    gated: [false, false],
    ...over,
  };
}

const get = (r: ReturnType<typeof evaluateReadiness>, id: string) => r.checks.find((c) => c.id === id)!;

describe("agent readiness", () => {
  it("covers all seven AFDocs categories", () => {
    const r = evaluateReadiness(base());
    expect(new Set(r.checks.map((c) => c.category)).size).toBe(7);
    expect(r.categories).toHaveLength(7);
  });

  it("passes a site with llms.txt, markdown and real 404s", () => {
    const r = evaluateReadiness(base());
    expect(get(r, "llms-txt-exists").result).toBe("pass");
    expect(get(r, "llms-txt-coverage").result).toBe("pass");
    expect(get(r, "http-status-codes").result).toBe("pass");
    expect(get(r, "rendering-strategy").result).toBe("pass");
    expect(r.score).toBeGreaterThanOrEqual(90);
  });

  it("fails a site without llms.txt and skips its dependent checks", () => {
    const r = evaluateReadiness(base({ llmsTxt: { status: 404, type: "text/html", body: "" }, llmsLinks: [] }));
    expect(get(r, "llms-txt-exists").result).toBe("fail");
    expect(get(r, "llms-txt-valid").result).toBe("skip");
    expect(get(r, "llms-txt-coverage").result).toBe("skip");
    expect(r.score).toBeLessThan(90);
  });

  it("flags a soft 404 and an empty app shell", () => {
    const r = evaluateReadiness(base({ badUrlStatus: 200, pages: [{ url: `${ORIGIN}/a`, status: 200, html: shell }] }));
    expect(get(r, "http-status-codes").result).toBe("fail");
    expect(get(r, "rendering-strategy").result).toBe("fail");
  });

  it("warns on partial llms.txt coverage and partial authentication gating", () => {
    const r = evaluateReadiness(base({ inventoryPaths: [`${ORIGIN}/a`, `${ORIGIN}/b`, `${ORIGIN}/c`, `${ORIGIN}/d`, `${ORIGIN}/e`], gated: [false, true] }));
    expect(get(r, "llms-txt-coverage").result).toBe("fail");
    expect(get(r, "auth-gate-detection").result).toBe("warn");
  });

  it("strips scripts and styles from visible text", () => {
    expect(visibleText("<style>p{}</style><p>Hi</p><script>var a=1</script>")).toBe("Hi");
  });
});
