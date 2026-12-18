import { extractJson } from "@/lib/llm";
import { parseWriterOutput } from "@/lib/agents/writer";

const meta = (notes: string) =>
  JSON.stringify({ title: "A title here", slug: "a-title", metaTitle: "t", metaDescription: "d", excerpt: "e", faq: [], schemaType: "Article", notes }, null, 1);

describe("extractJson", () => {
  it("reads JSON whose string value contains a code fence", () => {
    expect((extractJson(meta("Check this:\n```js\nx()\n```")) as { notes: string }).notes).toContain("```js");
  });
  it("reads plain fenced JSON", () => {
    expect(extractJson('```json\n{"a": 1}\n```')).toEqual({ a: 1 });
  });
  it("reads JSON with text around it", () => {
    expect(extractJson('Here you go:\n{"a": [1, 2]}\nThanks')).toEqual({ a: [1, 2] });
  });
});

describe("parseWriterOutput", () => {
  it("keeps </meta> text inside the notes", () => {
    const out = parseWriterOutput(`<meta>\n${meta("Do not add </meta> tags by hand.")}\n</meta>\n<article>\n## TL;DR\nHello.\n</article>`);
    expect(out.meta.notes).toBe("Do not add </meta> tags by hand.");
    expect(out.body).toBe("## TL;DR\nHello.");
  });
  it("uses the last </article> when the text contains one", () => {
    expect(parseWriterOutput(`<meta>${meta("")}</meta><article>Use the </article> tag.\n</article>`).body).toBe("Use the </article> tag.");
  });
  it("gives a clear error for a cut-off meta block", () => {
    expect(() => parseWriterOutput(`<meta>{"title": "abc", "notes": "cut off</meta><article>x</article>`)).toThrow(/meta> JSON from the writer is not valid/);
  });
});
