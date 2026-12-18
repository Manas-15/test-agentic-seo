// Unit tests for website platform detection. Run: npm run test:platform
import assert from "node:assert/strict";
import { detectPlatform, mergePlatform, type PlatformInfo } from "../src/lib/platform";

const wp = detectPlatform(`<html><head><meta name="generator" content="WordPress 6.5"><link rel="stylesheet" href="/wp-content/themes/x/style.css"></head></html>`);
assert.equal(wp.id, "wordpress");
assert.equal(wp.confidence, "high");

// Hidden generator tag, but the REST API link and assets give it away.
assert.equal(detectPlatform(`<link rel='https://api.w.org/' href='https://a.com/wp-json/'><script src="/wp-includes/js/x.js">`).id, "wordpress");

assert.equal(detectPlatform(`<script src="https://cdn.shopify.com/s/files/1/x.js"></script><script>Shopify.theme = {}</script>`).id, "shopify");
assert.equal(detectPlatform("<html></html>", { "x-shopid": "123" }).id, "shopify");

assert.equal(detectPlatform(`<meta name="generator" content="Astro v4.5"><script src="/_astro/a.js">`).id, "astro");
assert.equal(detectPlatform(`<astro-island uid="1"></astro-island><link href="/_astro/x.css">`).id, "astro");

assert.equal(detectPlatform(`<script id="__NEXT_DATA__" type="application/json">{}</script><script src="/_next/static/a.js">`).id, "nextjs");
assert.equal(detectPlatform("<html></html>", { "x-powered-by": "Next.js" }).id, "nextjs");

// One weak clue is not enough, and plain pages match nothing.
assert.equal(detectPlatform("<html></html>", { "x-pingback": "https://a.com/xmlrpc.php" }).id, "");
assert.equal(detectPlatform("<html><body>Hello</body></html>").id, "");

// A headless Shopify store on Next.js: a tie is reported as "not sure", not a wrong guess.
assert.equal(detectPlatform(`<script src="/_next/static/a.js"></script><script src="https://cdn.shopify.com/a.js">`).id, "");

// A manual choice is never overwritten by detection.
const manual: PlatformInfo = { id: "astro", source: "manual", confidence: "", signals: [] };
assert.deepEqual(mergePlatform(manual, { id: "wordpress", confidence: "high", signals: ["x"] }), manual);
assert.equal(mergePlatform(undefined, { id: "wordpress", confidence: "high", signals: ["x"] }).source, "detected");
console.log("PLATFORM PASS: 12 cases");
