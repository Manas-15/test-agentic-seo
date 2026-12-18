// Tests publishing a ticket's article to WordPress end to end: claim, images, history, ticket status, failures. Run: npm run test:publishing
import http from "node:http";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";

(globalThis as { crypto?: unknown }).crypto ??= crypto.webcrypto;
process.env.PGLITE_DIR = "memory://";
const PORT = 4571;
const base = `http://localhost:${PORT}`;
const AUTH = `Basic ${Buffer.from("editor:secretpass").toString("base64")}`;

let nextId = 500;
let down = false;
const created: { status: string; slug: string }[] = [];

const server = http.createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const send = (status: number, data: unknown) => {
      res.statusCode = status;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(data));
    };
    if (req.headers.authorization !== AUTH) return send(401, { code: "incorrect_password", message: "no" });
    if (down) return send(500, { code: "internal", message: "Database error" });
    const path = new URL(req.url ?? "", base).pathname;
    if (path === "/wp-json/wp/v2/users/me") return send(200, { name: "Ed", capabilities: { edit_posts: true, publish_posts: true, unfiltered_html: true } });
    if (path === "/wp-json/wp/v2/media" && req.method === "POST") return send(201, { id: ++nextId, source_url: `${base}/uploads/${nextId}.png` });
    if (path.startsWith("/wp-json/wp/v2/media/")) return send(200, {});
    if (path === "/wp-json/wp/v2/posts" && req.method === "POST") {
      const b = JSON.parse(Buffer.concat(chunks).toString());
      created.push({ status: b.status, slug: b.slug });
      const id = ++nextId;
      return send(201, { id, slug: b.slug, status: b.status, link: b.status === "publish" ? `${base}/${b.slug}/` : `${base}/?p=${id}` });
    }
    send(404, { code: "rest_no_route", message: "x" });
  });
});

async function main() {
  await new Promise<void>((r) => server.listen(PORT, r));
  const { getDb, schema } = await import("../src/db");
  const { encryptSecrets } = await import("../src/lib/crypto");
  const { defaultSiteConfig } = await import("../src/lib/site-config");
  const { publishTicket, publisherFor } = await import("../src/lib/publishers");

  const db = await getDb();
  const [user] = await db.insert(schema.users).values({ email: `pub-${Date.now()}@agenticseo.test`, passwordHash: "x" }).returning();
  const config = defaultSiteConfig();
  config.cms = { url: base, user: "editor" };
  const [site] = await db
    .insert(schema.sites)
    .values({ ownerId: user.id, name: "Acme", siteUrl: "https://acme.test", cmsType: "wordpress", config, secrets: encryptSecrets({ cms: { appPassword: "secret pass" } }) })
    .returning();
  assert.ok(publisherFor(site), "credentials are read from the site");
  assert.equal(publisherFor({ ...site, cmsType: "manual" }), null);
  assert.equal(publisherFor({ ...site, secrets: encryptSecrets({}) }), null, "no password: not connected");

  const [other] = await db.insert(schema.sites).values({ ownerId: user.id, name: "Other", siteUrl: "https://other.test", cmsType: "manual", config: defaultSiteConfig(), secrets: encryptSecrets({}) }).returning();
  const png = Buffer.from([137, 80, 78, 71]).toString("base64");
  const [img] = await db.insert(schema.assets).values({ siteId: site.id, mime: "image/png", dataBase64: png, alt: "A chart" }).returning();
  const [foreign] = await db.insert(schema.assets).values({ siteId: other.id, mime: "image/png", dataBase64: png, alt: "Not ours" }).returning();

  const newTicket = async (status: "ready" | "todo" = "ready") => {
    const [t] = await db.insert(schema.tickets).values({ siteId: site.id, number: Math.floor(Math.random() * 1e6), type: "new_content", source: "manual", status, title: "T", keyword: "k" }).returning();
    const [a] = await db
      .insert(schema.articles)
      .values({ siteId: site.id, ticketId: t.id, version: 2, title: "Guide", slug: `guide-${t.number}`, bodyMarkdown: `## TL;DR\nHi\n\n![a](asset:${img.id})\n![b](asset:${foreign.id})`, images: [{ assetId: img.id, sourceUrl: "cover", alt: "cover" }] })
      .returning();
    await db.update(schema.tickets).set({ currentArticleId: a.id }).where(eq(schema.tickets.id, t.id));
    return { t: { ...t, currentArticleId: a.id }, a };
  };
  const status = async (id: string) => (await db.select().from(schema.tickets).where(eq(schema.tickets.id, id)))[0];

  // ---- 1. Draft: saved, history kept, ticket stays Ready ----
  const one = await newTicket();
  const d = await publishTicket(db, { site, ticket: one.t, article: one.a, mode: "draft" });
  assert.equal(d.status, "success");
  assert.equal(d.mode, "draft");
  assert.equal(d.action, "created");
  assert.equal(d.articleVersion, 2);
  assert.match(d.editUrl ?? "", /post\.php\?post=\d+/);
  assert.equal((await status(one.t.id)).status, "ready");
  assert.ok(d.notes.some((n) => /image/.test(n)), "uploaded images are noted");
  assert.ok(d.notes.some((n) => /not found and was left out/.test(n)), "another site's image is never sent");
  assert.equal(created.at(-1)?.status, "draft");

  // ---- 2. Publish: ticket becomes Published with the live address ----
  const p = await publishTicket(db, { site, ticket: (await status(one.t.id)), article: one.a, mode: "publish" });
  assert.equal(p.status, "success");
  const done = await status(one.t.id);
  assert.equal(done.status, "published");
  assert.equal(done.publishedUrl, p.remoteUrl);
  assert.ok(done.completedAt);
  assert.equal((await db.select().from(schema.publications).where(eq(schema.publications.ticketId, one.t.id))).length, 2, "both tries are in the history");

  // ---- 3. A ticket that is not Ready is refused, and a second try at once is refused ----
  await assert.rejects(() => publishTicket(db, { site, ticket: done, article: one.a, mode: "publish" }), /not ready to publish/);
  const two = await newTicket();
  const results = await Promise.allSettled([
    publishTicket(db, { site, ticket: two.t, article: two.a, mode: "draft" }),
    publishTicket(db, { site, ticket: two.t, article: two.a, mode: "draft" }),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1, "a double click sends one post");
  assert.equal((await db.select().from(schema.publications).where(eq(schema.publications.ticketId, two.t.id))).length, 1);

  // ---- 4. WordPress fails: the try is recorded, the ticket goes back to Ready ----
  const three = await newTicket();
  down = true;
  const f = await publishTicket(db, { site, ticket: three.t, article: three.a, mode: "publish" });
  down = false;
  assert.equal(f.status, "failed");
  assert.match(f.error ?? "", /WordPress had an error \(500\)/);
  assert.equal((await status(three.t.id)).status, "ready", "nothing is lost, the person can try again");
  const retry = await publishTicket(db, { site, ticket: await status(three.t.id), article: three.a, mode: "publish" });
  assert.equal(retry.status, "success");

  // ---- 5. Wrong password: a clear message ----
  const bad = { ...site, secrets: encryptSecrets({ cms: { appPassword: "wrong" } }) };
  const four = await newTicket();
  const w = await publishTicket(db, { site: bad, ticket: four.t, article: four.a, mode: "draft" });
  assert.equal(w.status, "failed");
  assert.match(w.error ?? "", /did not accept the username or application password/);

  // ---- 6. Not connected ----
  const five = await newTicket();
  await assert.rejects(() => publishTicket(db, { site: { ...site, cmsType: "manual" }, ticket: five.t, article: five.a, mode: "draft" }), /not connected/);
  assert.equal((await status(five.t.id)).status, "ready", "a refused try does not change the ticket");

  server.close();
  console.log("PUBLISHING PASS");
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
