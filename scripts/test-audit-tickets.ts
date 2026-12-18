// Tests for turning audit issues into tickets, and the article score. Run: npm run test:audit-tickets
import assert from "node:assert/strict";
import { classifyAuditFixes } from "../src/lib/seo/audit-tickets";

const i = (code: string, severity: "high" | "medium" | "low" = "medium") => ({ code, severity, message: `${code} problem.`, fix: `Fix ${code}.` });

assert.equal(classifyAuditFixes([]), null);
assert.equal(classifyAuditFixes([i("lang_missing", "low"), i("canonical_missing", "low")]), null);

const tech = classifyAuditFixes([i("noindex", "high"), i("meta_missing", "high")]);
assert.equal(tech?.type, "technical");
assert.equal(tech?.priority, 1);
assert.match(tech!.brief, /noindex problem/);

assert.equal(classifyAuditFixes([i("title_missing", "high"), i("meta_short", "low")])?.type, "snippet");
assert.equal(classifyAuditFixes([i("few_links", "medium")])?.type, "internal_links");
const refresh = classifyAuditFixes([i("thin_content"), i("meta_missing", "high")]);
assert.equal(refresh?.type, "refresh");
assert.equal(refresh?.brief, "");
assert.equal(classifyAuditFixes([i("thin_content")])?.priority, 2);
console.log("AUDIT TICKETS PASS");
