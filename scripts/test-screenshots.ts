// Takes test screenshots with the built-in browser and Microlink. Run: npm run test:screenshots [outDir]
import fs from "node:fs";
import path from "node:path";
import { builtinScreenshot, microlinkScreenshot } from "../src/lib/integrations/screenshots";

async function main() {
  const out = process.argv[2] || ".data/screenshot-test";
  fs.mkdirSync(out, { recursive: true });
  const cases: [string, () => Promise<{ mime: string; data: Buffer }>][] = [
    ["builtin-example", () => builtinScreenshot("https://example.com")],
    ["builtin-dashboardgpt", () => builtinScreenshot("https://dashboardgpt.org")],
    ["builtin-bbc-cookie-banner", () => builtinScreenshot("https://www.bbc.co.uk")],
    ["microlink-example", () => microlinkScreenshot("https://example.com")],
  ];
  for (const [name, run] of cases) {
    const t = Date.now();
    try {
      const shot = await run();
      const file = path.join(out, `${name}.${shot.mime.includes("png") ? "png" : "jpg"}`);
      fs.writeFileSync(file, shot.data);
      console.log("OK  ", name.padEnd(28), `${((Date.now() - t) / 1000).toFixed(1)}s`, `${Math.round(shot.data.length / 1024)} KB`, file);
    } catch (e) {
      console.log("FAIL", name.padEnd(28), (e as Error).message);
    }
  }
  process.exit(0);
}
main();
