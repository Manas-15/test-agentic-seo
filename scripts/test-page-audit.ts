// Unit tests for the on-page SEO audit. Run: npm run test:page-audit
import assert from "node:assert/strict";
import { applyDuplicateIssues, auditPage } from "../src/lib/seo/page-audit";

const good = `<!doctype html><html lang="en"><head>
<title>How to Fix Slow Pages: A Practical Guide</title>
<meta name="description" content="Learn how to find and fix slow pages on your site with simple steps, tools and examples that anyone can follow today.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta property="og:title" content="x"><meta property="og:image" content="/a.png">
<link rel="canonical" href="https://a.com/blog/slow">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Article"}]}</script>
</head><body><nav><a href="/x">nav</a></nav><main><h1>Fix slow pages</h1>
<p>${"word ".repeat(400)}</p>
<a href="/blog/a">a</a><a href="/blog/b">b</a><a href="https://www.a.com/blog/c">c</a><a href="https://other.com">o</a>
<img src="/p.png" alt="A chart of load time"></main></body></html>`;
const a = auditPage("https://a.com/blog/slow", good, { pageType: "blog" });
assert.deepEqual(a.issues.map((i) => i.code), [], JSON.stringify(a.issues));
assert.equal(a.score, 100);
assert.equal(a.internalLinks, 3);
assert.equal(a.externalLinks, 1);
assert.deepEqual(a.schemaTypes, ["Article"]);

const bad = auditPage("https://a.com/blog/x", `<html><head><meta name="robots" content="noindex,follow"></head><body><h1>A</h1><h1>B</h1><img src="/a.png"><p>short</p></body></html>`, { pageType: "blog" });
const codes = bad.issues.map((i) => i.code);
for (const c of ["noindex", "title_missing", "meta_missing", "h1_multiple", "thin_content", "img_alt", "few_links", "no_schema", "viewport_missing", "lang_missing", "og_missing", "canonical_missing"]) assert.ok(codes.includes(c), `missing ${c}`);
assert.ok(bad.score < 20, String(bad.score));

// Canonical to another page, attributes in any order, single quotes.
const c = auditPage("https://a.com/a", `<html lang=en><head><link href='https://a.com/b' rel='canonical'><title>${"t".repeat(40)}</title></head><body><h1>x</h1></body></html>`);
assert.ok(c.issues.some((i) => i.code === "canonical_other"));
assert.equal(c.lang, "en");

// A logo without alt text is not counted.
assert.equal(auditPage("https://a.com/", `<main><img src="/logo.svg"></main>`).imagesNoAlt, 0);

// Errors.
assert.ok(auditPage("https://a.com/gone", "", { status: 404 }).issues.some((i) => i.code === "http_error"));

// Duplicates: set, then removed when the pages differ.
const rows = [
  { title: "Same", metaDescription: "m1", issues: [], score: 100 },
  { title: "same", metaDescription: "m2", issues: [], score: 100 },
  { title: "Other", metaDescription: "m3", issues: [], score: 100 },
] as { title: string; metaDescription: string; issues: { code: string; severity: "high" | "medium" | "low"; message: string; fix: string }[]; score: number }[];
applyDuplicateIssues(rows);
assert.equal(rows[0].score, 90);
assert.equal(rows[2].score, 100);
rows[1].title = "Different";
applyDuplicateIssues(rows);
assert.equal(rows[0].score, 100);
console.log("PAGE AUDIT PASS");
