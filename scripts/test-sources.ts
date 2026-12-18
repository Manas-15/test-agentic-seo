// Live checks of the free keyword and SERP sources. Run: npm run test:sources
// Autocomplete needs no key. The others are called with a fake key to check that the service answers as expected.
import { autocompleteIdeas, bingRelatedKeywords } from "../src/lib/integrations/keywords-free";
import { fetchSerp } from "../src/lib/integrations/serp";
import { defaultSiteConfig } from "../src/lib/site-config";

async function main() {
  const t = Date.now();
  const ideas = await autocompleteIdeas(["payroll software", "salary slip format"], "en", "in");
  console.log(`Autocomplete: ${ideas.length} ideas in ${((Date.now() - t) / 1000).toFixed(1)}s. Sample: ${ideas.slice(0, 8).map((i) => i.keyword).join(" | ")}`);

  const config = defaultSiteConfig();
  for (const [provider, secrets] of [
    ["serpapi", { serpapiKey: "fake-key" }],
    ["serper", { serperKey: "fake-key" }],
    ["brave", { braveKey: "fake-key" }],
  ] as const) {
    try {
      await fetchSerp({ ...config, serp: { provider } }, secrets, "payroll software");
      console.log(`${provider}: unexpected success with a fake key`);
    } catch (e) {
      console.log(`${provider} (fake key): ${(e as Error).message}`);
    }
  }
  try {
    await bingRelatedKeywords("fake-key", ["payroll software"], "en", "us");
  } catch (e) {
    console.log(`bing (fake key): ${(e as Error).message.slice(0, 160)}`);
  }
  process.exit(0);
}
main();
