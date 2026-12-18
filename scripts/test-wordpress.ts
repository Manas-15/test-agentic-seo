// Tests the WordPress publisher against a fake WordPress REST API. Run: npm run test:wordpress
import http from "node:http";
import assert from "node:assert/strict";
import { articleHtml, assetIdsIn, faqJsonLd, slugFromUrl } from "../src/lib/publishers/content";
import { WpError, assertPublicAddress, wpBase, wpPublish, wpTest, type WpCreds } from "../src/lib/publishers/wordpress";

const PORT = 4570;
const base = `http://localhost:${PORT}`;
const GOOD_AUTH = `Basic ${Buffer.from("editor:abcdefghijklmnop").toString("base64")}`;

type Req = { method: string; url: string; body: string; headers: http.IncomingHttpHeaders };
const log: Req[] = [];
let caps: Record<string, boolean> = { edit_posts: true, publish_posts: true, unfiltered_html: true };
let nextId = 100;
let curNonce = "nonce12345";
const posts: Record<number, { id: number; slug: string; status: string; link: string; type: string }> = {
  7: { id: 7, slug: "live-guide", status: "publish", link: `${base}/blog/live-guide/`, type: "posts" },
  8: { id: 8, slug: "old-draft", status: "draft", link: `${base}/?p=8`, type: "posts" },
  9: { id: 9, slug: "pricing", status: "publish", link: `${base}/pricing/`, type: "pages" },
};

const server = http.createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const raw = Buffer.concat(chunks);
    const isBinary = (req.headers["content-type"] ?? "").startsWith("image/");
    log.push({ method: req.method ?? "", url: req.url ?? "", body: isBinary ? `<${raw.length} bytes>` : raw.toString(), headers: req.headers });
    const send = (status: number, data: unknown) => {
      res.statusCode = status;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(data));
    };
    let cookieOk = false;
    const path0 = new URL(req.url ?? "", base).pathname;
    if (path0 === "/wp-login.php" && req.method === "POST") {
      const f = new URLSearchParams(raw.toString());
      if (f.get("log") === "editor" && f.get("pwd") === "login pass 1") {
        res.statusCode = 302;
        res.setHeader("set-cookie", ["wordpress_test_cookie=WP%20Cookie%20check; path=/", "wordpress_logged_in_abc=tok123; path=/; HttpOnly"]);
        res.setHeader("location", "/wp-admin/");
        return res.end();
      }
      if (f.get("log") === "twofa") {
        res.statusCode = 302;
        res.setHeader("location", "/wp-login.php?action=otp");
        return res.end();
      }
      res.statusCode = 200;
      return res.end('<div id="login_error">The password you entered is incorrect.</div>');
    }
    if (path0 === "/wp-admin/admin-ajax.php") {
      if (!String(req.headers.cookie).includes("wordpress_logged_in_abc=tok123")) {
        res.statusCode = 400;
        return res.end("0");
      }
      return res.end(curNonce);
    }
    if (String(req.headers.cookie).includes("wordpress_logged_in_abc=tok123") && !req.headers.authorization) {
      const n = req.headers["x-wp-nonce"];
      if (n !== curNonce) return send(403, { code: "rest_cookie_invalid_nonce", message: "Cookie check failed" });
      cookieOk = true;
    }
    if (req.headers.authorization === "Basic c3RyaXBwZWQ6c3RyaXBwZWQ=") return send(401, { code: "rest_not_logged_in", message: "You are not currently logged in." });
    if (!cookieOk && req.headers.authorization !== GOOD_AUTH) return send(401, { code: "incorrect_password", message: "Invalid." });
    const url = new URL(req.url ?? "", base);
    if (url.pathname === "/wp-json/wp/v2/users/me") return send(200, { name: "Edith Editor", capabilities: caps });
    if (url.pathname === "/wp-json/wp/v2/media" && req.method === "POST") return send(201, { id: ++nextId, source_url: `${base}/wp-content/uploads/img-${nextId}.png` });
    if (/^\/wp-json\/wp\/v2\/media\/\d+$/.test(url.pathname)) return send(200, {});
    const list = url.pathname.match(/^\/wp-json\/wp\/v2\/(posts|pages)$/);
    if (list && req.method === "GET") {
      const slug = url.searchParams.get("slug");
      return send(200, Object.values(posts).filter((p) => p.type === list[1] && p.slug === slug));
    }
    if (list && req.method === "POST") {
      const b = JSON.parse(raw.toString());
      const id = ++nextId;
      posts[id] = { id, slug: b.slug, status: b.status, link: b.status === "publish" ? `${base}/${b.slug}/` : `${base}/?p=${id}`, type: "posts" };
      return send(201, posts[id]);
    }
    const one = url.pathname.match(/^\/wp-json\/wp\/v2\/(posts|pages)\/(\d+)$/);
    if (one && req.method === "POST") {
      const p = posts[Number(one[2])];
      const b = JSON.parse(raw.toString());
      p.status = b.status ?? p.status;
      return send(200, p);
    }
    send(404, { code: "rest_no_route", message: "No route" });
  });
});

const png = new Uint8Array([137, 80, 78, 71]);
const input = (over: Partial<Parameters<typeof wpPublish>[1]> = {}): Parameters<typeof wpPublish>[1] => ({
  article: { title: "A Practical Guide", slug: "a-practical-guide", excerpt: "short", metaDescription: "A clear description.", bodyMarkdown: "# A Practical Guide\n\n## TL;DR\nHello.\n\n![Chart](asset:11111111-1111-1111-1111-111111111111)\n", faq: [{ question: "Why?", answer: "Because." }], coverAssetId: "22222222-2222-2222-2222-222222222222" },
  mode: "draft",
  existingUrl: null,
  loadAsset: async () => ({ mime: "image/png", data: png, alt: "A chart" }),
  ...over,
});
const creds: WpCreds = { url: base, user: "editor", appPassword: "abcd efgh ijkl mnop" };

async function main() {
  // ---- pure helpers ----
  assert.deepEqual(assetIdsIn("![a](asset:abc-1) text ![b](asset:abc-2) ![c](asset:abc-1)"), ["abc-1", "abc-2"]);
  assert.equal(slugFromUrl("https://x.com/blog/Live-Guide/"), "live-guide");
  assert.equal(slugFromUrl("https://x.com/"), "");
  assert.equal(wpBase("example.com/blog/wp-admin/"), "https://example.com/blog");
  assert.equal(wpBase("https://example.com/wp-json/wp/v2"), "https://example.com");
  const html = articleHtml("# A Practical Guide\n\nText ![x](asset:aa-1) ![y](asset:missing)", "A practical guide", new Map([["aa-1", "https://cdn/x.png"]]));
  assert.ok(!/<h1/.test(html), "the repeated title is removed");
  assert.ok(html.includes('src="https://cdn/x.png"'));
  assert.ok(!html.includes("asset:"), "images with no upload are dropped");
  assert.ok(articleHtml("# Other title\n\nText", "A practical guide", new Map()).includes("<h1"), "a different H1 stays");
  assert.ok(faqJsonLd([{ question: "Why <b>?", answer: "x" }]).includes("\\u003cb>"));
  assert.equal(faqJsonLd([]), "");
  assert.throws(() => assertPublicAddress("http://192.168.1.5", true), /private network/);
  assert.throws(() => assertPublicAddress("http://localhost:3000", true), /private network/);
  assertPublicAddress("http://localhost:3000", false);
  assertPublicAddress("https://example.com", true);

  await new Promise<void>((r) => server.listen(PORT, r));

  // ---- connection test ----
  const t = await wpTest(creds);
  assert.match(t.message, /Connected as Edith Editor/);
  assert.match(t.message, /not HTTPS/, "plain http is warned about");
  assert.equal(t.canPublish, true);
  await assert.rejects(() => wpTest({ ...creds, appPassword: "wrong" }), /did not accept the username or application password/);
  await assert.rejects(() => wpTest({ ...creds, user: "stripped", appPassword: "stripped" }), /did not receive the sign-in[\s\S]*HTTP_AUTHORIZATION/, "a stripped header is told apart from a wrong password");
  caps = { edit_posts: false };
  await assert.rejects(() => wpTest(creds), /cannot create posts/);
  caps = { edit_posts: true, publish_posts: false };
  assert.equal((await wpTest(creds)).canPublish, false);
  caps = { edit_posts: true, publish_posts: true, unfiltered_html: true };
  await assert.rejects(() => wpTest({ ...creds, url: "http://localhost:1" }), /could not reach/);

  // ---- new post as a draft ----
  log.length = 0;
  const d = await wpPublish(creds, input());
  assert.equal(d.action, "created");
  assert.equal(d.status, "draft");
  assert.match(d.editUrl, /wp-admin\/post\.php\?post=\d+&action=edit/);
  const media = log.filter((r) => r.method === "POST" && r.url === "/wp-json/wp/v2/media");
  assert.equal(media.length, 2, "the body image and the cover are uploaded");
  assert.equal(media[0].headers["content-type"], "image/png");
  assert.match(String(media[0].headers["content-disposition"]), /filename="a-practical-guide-1\.png"/);
  const create = JSON.parse(log.find((r) => r.method === "POST" && r.url === "/wp-json/wp/v2/posts")!.body);
  assert.equal(create.status, "draft");
  assert.equal(create.slug, "a-practical-guide");
  assert.ok(create.featured_media > 100, "the cover is the featured image");
  assert.ok(create.content.includes("/wp-content/uploads/img-"), "images point at the media library");
  assert.ok(!create.content.includes("<h1"));
  assert.ok(create.content.includes("FAQPage"), "FAQ structured data is added for a user who may add scripts");
  assert.equal(create.excerpt, "A clear description.");

  // ---- no script rights: schema skipped, with a note ----
  caps = { edit_posts: true, publish_posts: true, unfiltered_html: false };
  log.length = 0;
  const ns = await wpPublish(creds, input());
  assert.ok(!JSON.parse(log.find((r) => r.url === "/wp-json/wp/v2/posts" && r.method === "POST")!.body).content.includes("FAQPage"));
  assert.ok(ns.notes.some((n) => /structured data was not added/.test(n)));
  caps = { edit_posts: true, publish_posts: true, unfiltered_html: true };

  // ---- publish live ----
  const live = await wpPublish(creds, input({ mode: "publish" }));
  assert.equal(live.status, "published");
  caps = { edit_posts: true, publish_posts: false };
  await assert.rejects(() => wpPublish(creds, input({ mode: "publish" })), /cannot publish/);
  caps = { edit_posts: true, publish_posts: true, unfiltered_html: true };

  // ---- update a live page: keeps the address, no new post ----
  log.length = 0;
  const up = await wpPublish(creds, input({ mode: "publish", existingUrl: `${base}/blog/live-guide/` }));
  assert.equal(up.action, "updated");
  assert.equal(up.remoteId, "7");
  assert.ok(!log.some((r) => r.method === "POST" && r.url === "/wp-json/wp/v2/posts"), "no new post is created");
  const patch = JSON.parse(log.find((r) => r.url === "/wp-json/wp/v2/posts/7")!.body);
  assert.equal(patch.slug, undefined, "the slug is not changed");
  assert.equal(patch.featured_media, undefined, "the featured image is not changed");
  // A live post cannot be saved as a draft, and nothing is uploaded before that is known.
  log.length = 0;
  await assert.rejects(() => wpPublish(creds, input({ mode: "draft", existingUrl: `${base}/blog/live-guide/` })), /cannot keep a separate draft/);
  assert.ok(!log.some((r) => r.url.includes("/media")), "no images are uploaded for a refused update");
  // A page (not a post) is found too.
  assert.equal((await wpPublish(creds, input({ mode: "publish", existingUrl: `${base}/pricing/` }))).remoteId, "9");
  // An address WordPress does not know stops the update instead of making a duplicate.
  await assert.rejects(() => wpPublish(creds, input({ mode: "publish", existingUrl: `${base}/nowhere/` })), /could not find the page/);
  // A missing image is left out, with a note.
  const missing = await wpPublish(creds, input({ loadAsset: async () => null }));
  assert.ok(missing.notes.some((n) => /image of the article was not found/.test(n)));

  // ---- login-password sign-in (for servers that remove the Authorization header) ----
  const lc: WpCreds = { url: base, user: "editor", appPassword: "login pass 1", mode: "login" };
  log.length = 0;
  assert.match((await wpTest(lc)).message, /Signed in with the login password. Connected as Edith Editor/);
  assert.ok(log.filter((r) => r.url.startsWith("/wp-json")).every((r) => !r.headers.authorization), "no Authorization header is sent");
  await assert.rejects(() => wpTest({ ...lc, appPassword: "nope" }), /did not accept the username or login password/);
  await assert.rejects(() => wpTest({ ...lc, user: "twofa" }), /extra step/);
  const lp = await wpPublish(lc, input({ mode: "publish" }));
  assert.equal(lp.status, "published", "publishing, with image upload, works with the cookie sign-in");
  // A nonce that went stale: sign in again once and repeat the call.
  curNonce = "nonce99999";
  assert.equal((await wpPublish(lc, input({ mode: "publish" }))).status, "published");

  server.close();
  console.log("WORDPRESS PASS");
  process.exit(0);
}
main().catch((e) => {
  console.error(e instanceof WpError ? `WpError: ${e.message}` : e);
  process.exit(1);
});
