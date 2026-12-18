// Unit tests for reading model answers. Run: npm run test:parsers
import assert from "node:assert/strict";
import { extractJson } from "../src/lib/llm";
import { parseWriterOutput } from "../src/lib/agents/writer";

const meta = (notes: string) =>
  JSON.stringify({ title: "A title here", slug: "a-title", metaTitle: "t", metaDescription: "d", excerpt: "e", faq: [], schemaType: "Article", notes }, null, 1);

// 1. A code fence inside a string value used to break the reader.
assert.deepEqual((extractJson(meta("Check this:\n```js\nx()\n```")) as { notes: string }).notes.includes("```js"), true);
// 2. Plain fenced JSON still works.
assert.deepEqual(extractJson('```json\n{"a": 1}\n```'), { a: 1 });
// 3. Text around JSON still works.
assert.deepEqual(extractJson('Here you go:\n{"a": [1, 2]}\nThanks'), { a: [1, 2] });
// 4. "</meta>" inside the notes no longer cuts the meta block.
const out = parseWriterOutput(`<meta>\n${meta("Do not add </meta> tags by hand.")}\n</meta>\n<article>\n## TL;DR\nHello.\n</article>`);
assert.equal(out.meta.notes, "Do not add </meta> tags by hand.");
assert.equal(out.body, "## TL;DR\nHello.");
// 5. "</article>" inside the article text: the last one wins.
assert.equal(parseWriterOutput(`<meta>${meta("")}</meta><article>Use the </article> tag.\n</article>`).body, "Use the </article> tag.");
// 6. A truly cut-off JSON still gives a clear error.
assert.throws(() => parseWriterOutput(`<meta>{"title": "abc", "notes": "cut off</meta><article>x</article>`), /meta> JSON from the writer is not valid/);
console.log("PARSERS PASS: 6 cases");
