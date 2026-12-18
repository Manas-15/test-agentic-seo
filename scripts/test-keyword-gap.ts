// Unit tests for competitor keyword gaps. Run: npm run test:keyword-gap
import assert from "node:assert/strict";
import { computeGaps, isBranded, normalizeKw, type RankedKeyword } from "../src/lib/seo/keyword-gap";

const kw = (keyword: string, position: number, volume: number | null = 500, difficulty: number | null = 30): RankedKeyword => ({ keyword, volume, difficulty, cpc: 1, intent: "informational", position, url: `https://rival.com/${keyword.replace(/ /g, "-")}` });

const own = new Map([
  ["seo audit tool", { position: 4, url: "https://us.com/audit" }], // we are ahead: no gap
  ["keyword research", { position: 35, url: "https://us.com/kw" }], // weak
  ["content brief", { position: 12, url: "https://us.com/brief" }], // behind a competitor at 3
  ["link building", { position: 8, url: "https://us.com/links" }], // close to a competitor at 6: not behind enough
]);

const rival = {
  domain: "rival.com",
  rows: [
    kw("seo audit tool", 2),
    kw("keyword research", 5),
    kw("content brief", 3),
    kw("link building", 6),
    kw("ai writing assistant", 7, 4000, 60), // missing, big
    kw("rare thing", 9, 10), // too little volume
    kw("far away", 40), // competitor not in the top 20
    kw("rival pricing", 1, 900), // a brand search
  ],
};
const other = { domain: "other.io", rows: [kw("ai writing assistant", 15, 4000, 60), kw("seo checklist", 4, 300, 20)] };

const gaps = computeGaps(own, [rival, other], { competitorBrands: [{ name: "Rival", domain: "rival.com" }, { name: "Other", domain: "other.io" }] });
const byKey = Object.fromEntries(gaps.map((g) => [g.keyword, g]));

assert.deepEqual(Object.keys(byKey).sort(), ["ai writing assistant", "content brief", "keyword research", "seo checklist"]);
assert.equal(byKey["keyword research"].kind, "weak");
assert.equal(byKey["keyword research"].ourPosition, 35);
assert.equal(byKey["content brief"].kind, "behind");
assert.equal(byKey["content brief"].ourUrl, "https://us.com/brief");
assert.equal(byKey["ai writing assistant"].kind, "missing");
assert.equal(byKey["ai writing assistant"].ourPosition, null);
assert.equal(byKey["ai writing assistant"].competitors.length, 2, "two competitors rank for it");
assert.equal(byKey["ai writing assistant"].competitors[0].domain, "rival.com", "best position first");
assert.equal(gaps[0].keyword, "ai writing assistant", "biggest opportunity first");
assert.ok(gaps.every((g, i) => i === 0 || gaps[i - 1].opportunity >= g.opportunity));

// Branded searches and our own brand are never gaps.
assert.equal(isBranded("Rival pricing 2026", [{ name: "Rival", domain: "rival.com" }]), true);
assert.equal(isBranded("arrival time", [{ name: "Rival", domain: "rival.com" }]), false, "a word that only contains the name");
assert.equal(computeGaps(new Map(), [{ domain: "r.com", rows: [kw("acme crm", 3)] }], { ownBrands: [{ name: "Acme", domain: "acme.com" }] }).length, 0);

// Unknown volume is kept.
assert.equal(computeGaps(new Map(), [{ domain: "r.com", rows: [kw("mystery term", 5, null, null)] }]).length, 1);
assert.equal(normalizeKw("  Hello,   World! "), "hello world");
console.log("KEYWORD GAP PASS");
