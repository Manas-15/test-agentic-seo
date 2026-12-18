import http from "node:http";
import type { AddressInfo } from "node:net";
import { preflightWrite } from "@/lib/agents/preflight";

const long = `<html><head><title>Old page title</title></head><body><main><h1>Old</h1>${"<p>" + "word ".repeat(2000) + "</p>"}</main></body></html>`;
let server: http.Server;
let base = "";

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === "/long") res.end(long);
    else {
      res.statusCode = 404;
      res.end("no");
    }
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

const ctx = (over: { facts?: string; ctas?: { label: string; url: string }[] } = {}) =>
  ({
    config: { qa: { minWords: 900, minImages: 1, maxReadingGrade: 7, banEmDash: true }, ctas: over.ctas ?? [], conversionUrls: [], business: { productFacts: over.facts ?? "", docPages: "" } },
    site: { siteUrl: base },
    log: () => {},
  }) as never;
const ticket = (type: string, targetUrl: string | null) => ({ type, targetUrl, keyword: "k", number: 1 }) as never;

describe("preflightWrite", () => {
  it("tells the writer to condense a page that is over the length limit, and says a cover is made", async () => {
    const p = await preflightWrite(ctx(), ticket("refresh", `${base}/long`));
    expect(p.prompt).toMatch(/longer than the 1800-word limit/);
    // Refreshes get a cover too (the page's own, or one made from the title). The fake page has no pictures, so no screenshot is needed.
    expect(p.prompt).toMatch(/cover of the page to improve when that page has one/);
    expect(p.prompt).toMatch(/needs no product screenshot/);
    expect(p.targetWords).toBeLessThan(1800);
    expect(p.log.join(" ")).toMatch(/Old page title/);
  });
  it("reports an address that cannot be opened", async () => {
    const p = await preflightWrite(ctx(), ticket("refresh", `${base}/missing`));
    expect(p.prompt).toMatch(/could not be opened/);
  });
  it("gives link-only tickets a cover too, from the page to improve", async () => {
    const p = await preflightWrite(ctx(), ticket("internal_links", `${base}/long`));
    expect(p.prompt).toMatch(/cover of the page to improve when that page has one/);
    expect(p.prompt).toMatch(/needs no product screenshot/);
  });
  it("tells the writer to write around empty settings, and not when they are set", async () => {
    const gaps = await preflightWrite(ctx(), ticket("new_content", null));
    expect(gaps.prompt).toMatch(/approved product facts are empty/);
    expect(gaps.prompt).toMatch(/No call-to-action URL/);
    const set = await preflightWrite(ctx({ facts: "Free plan for 5 users.", ctas: [{ label: "Start", url: `${base}/signup` }] }), ticket("new_content", null));
    expect(set.prompt).not.toMatch(/approved product facts are empty/);
    expect(set.prompt).not.toMatch(/No call-to-action URL/);
  });
});
