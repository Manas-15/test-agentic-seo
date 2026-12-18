// Tests the section-level rewrite helpers. Run: npm run test:sections
import assert from "node:assert/strict";
import { applySections, findSectionsFor, joinSections, parseSectionAnswer, splitSections } from "../src/lib/agents/sections";

const body = [
  "Intro paragraph with the answer.",
  "",
  "## Pricing",
  "Plans start at $0.",
  "",
  "## Setup steps",
  "1. Connect Search Console.",
  "",
  "## FAQ-free closing",
  "Thanks for reading.",
  "",
].join("\n");

// 1. Splitting keeps the intro and every H2 section, and joining gives back the same text.
const sections = splitSections(body);
assert.equal(sections.length, 4);
assert.equal(sections[0].heading, "");
assert.equal(sections[1].heading, "## Pricing");
assert.equal(joinSections(sections).replace(/\s+/g, " ").trim(), body.replace(/\s+/g, " ").trim());

// 2. QA fixes that name one section map to that section only.
assert.deepEqual(findSectionsFor(sections, ["Pricing: the plan names are unclear."]), [1]);
assert.deepEqual(findSectionsFor(sections, ["Setup steps are too long.", "Pricing needs a clearer answer."]), [1, 2]);
// Article-wide or meta fixes cannot be tied to one section: full rewrite.
assert.equal(findSectionsFor(sections, ["Update the meta description."]), null);
assert.equal(findSectionsFor(sections, ["Pricing and the title need work."]), null);
// A fix that names no section: full rewrite.
assert.equal(findSectionsFor(sections, ["The reading level is too high."]), null);
assert.equal(findSectionsFor(sections, []), null);

// 3. The writer's answer replaces exactly the targeted sections.
const answer = [
  "<section>",
  "## Pricing",
  "Plans start at $0 with a free plan of 10 prompts.",
  "</section>",
].join("\n");
const parsed = parseSectionAnswer(answer);
assert.equal(parsed.length, 1);
const next = applySections(sections, [1], parsed);
assert.ok(next);
assert.match(joinSections(next), /free plan of 10 prompts/);
assert.match(joinSections(next), /Connect Search Console/, "untouched sections are kept");

// 4. A mismatched answer is rejected, so the caller falls back to the full rewrite.
assert.equal(applySections(sections, [1], parseSectionAnswer("<section>\n## Other heading\nText\n</section>")), null);
assert.equal(applySections(sections, [1, 2], parsed), null, "a missing section is rejected");

console.log("SECTIONS PASS: split, map QA fixes to sections, replace, reject mismatches");
