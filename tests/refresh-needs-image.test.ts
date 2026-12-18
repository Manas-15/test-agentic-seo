import { ticketNeedsImage } from "@/lib/agents/content-context";

const page = (body: string) => `<html><head><title>t</title></head><body><nav><img src="/logo.png"></nav><main>${body}</main></body></html>`;
const serve = (html: string | null) => {
  global.fetch = jest.fn(async () => (html === null ? new Response("", { status: 500 }) : new Response(html, { status: 200, headers: { "content-type": "text/html" } }))) as never;
};

describe("ticketNeedsImage", () => {
  afterEach(() => jest.restoreAllMocks());

  it("a refresh of a page with no pictures in its body needs no image", async () => {
    serve(page("<h1>Best Otterly alternatives</h1><p>text</p><img src='/icon-check.svg'>"));
    expect(await ticketNeedsImage({ type: "refresh", targetUrl: "https://www.example.com/alternatives/otterly" })).toBe(false);
  });
  it("a refresh of a page that already shows a picture needs one", async () => {
    serve(page("<h1>Guide</h1><img src='/shots/dashboard.png' alt='Dashboard'>"));
    expect(await ticketNeedsImage({ type: "refresh", targetUrl: "https://www.example.com/blog/with-picture" })).toBe(true);
  });
  it("a new article always needs one, without opening anything", async () => {
    serve(page("<p>x</p>"));
    expect(await ticketNeedsImage({ type: "new_content", targetUrl: null })).toBe(true);
  });
  it("falls back to the page address when the page cannot be opened", async () => {
    serve(null);
    expect(await ticketNeedsImage({ type: "refresh", targetUrl: "https://www.example.com/blog/unreachable" })).toBe(true);
  });
});
