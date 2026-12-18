// The current title and meta description of an existing page, read for refresh tickets. The page is faked with fetch.
process.env.APP_SECRET = "test-secret-page-meta";

const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
});

const pageWith = (html: string) => {
  global.fetch = jest.fn(async () => new Response(html, { status: 200, headers: { "content-type": "text/html" } })) as unknown as typeof fetch;
};

describe("existing page title and meta description", () => {
  it("reads the title tag and the meta description", async () => {
    const { fetchPageText } = await import("@/lib/integrations/sitemap");
    pageWith(`<html><head><title>Payroll Software Guide | Acme</title><meta name="description" content="Compare payroll tools &amp; pricing for small teams."></head><body><main><p>Body text.</p></main></body></html>`);
    const page = await fetchPageText("https://acme.test/payroll");
    expect(page?.title).toBe("Payroll Software Guide | Acme");
    expect(page?.metaDescription).toBe("Compare payroll tools & pricing for small teams.");
    expect(page?.text).toContain("Body text.");
  });

  it("reads a meta description written with content first, and gives an empty one when the page has none", async () => {
    const { fetchPageText } = await import("@/lib/integrations/sitemap");
    pageWith(`<html><head><meta content="Short description." name="description"><title>T</title></head><body>x</body></html>`);
    expect((await fetchPageText("https://acme.test/a"))?.metaDescription).toBe("Short description.");
    pageWith(`<html><head><title>No description</title></head><body>x</body></html>`);
    expect((await fetchPageText("https://acme.test/b"))?.metaDescription).toBe("");
  });

  it("returns null when the page cannot be fetched", async () => {
    const { fetchPageText } = await import("@/lib/integrations/sitemap");
    global.fetch = jest.fn(async () => new Response("nope", { status: 500 })) as unknown as typeof fetch;
    expect(await fetchPageText("https://acme.test/missing")).toBeNull();
  });
});
