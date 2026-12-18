/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports -- test harness: mocks and fake GitHub responses are untyped */
import { eq } from "drizzle-orm";
// End to end for page changes: set the repo file on a page ticket, then open the pull request.
// Uses an in-memory database and a fake GitHub API (global fetch is replaced), so nothing leaves the machine.
process.env.PGLITE_DIR = "memory://";
// Jest's node environment has no global crypto, and the schema uses crypto.randomUUID().
(globalThis as any).crypto ??= require("node:crypto").webcrypto;
process.env.APP_SECRET = process.env.APP_SECRET || "test-app-secret-for-page-pr-flow";
process.env.GITHUB_APP_ID = "1";
process.env.GITHUB_APP_SLUG = "agenticseo-test";
process.env.GITHUB_APP_PRIVATE_KEY = require("node:crypto").generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs1", format: "pem" }).toString();

const mockSite: { current: any } = { current: null };
jest.mock("@/lib/auth", () => ({
  // Read the site from the database on every call, as the real requireSite does, so saved changes are seen.
  requireSite: async () => {
    const { getDb, schema } = require("@/db");
    const [site] = await (await getDb()).select().from(schema.sites).limit(1);
    return { site, user: { id: "u1" } };
  },
  requireUser: async () => ({ id: "u1" }),
}));
jest.mock("next/cache", () => ({ revalidatePath: () => undefined }));

type Repo = { files: Record<string, { text: string; sha: string }>; writes: { path: string; body: any }[]; pulls: any[]; refs: any[]; prState: "open" | "merged" | "closed" };
const repo: Repo = { files: {}, writes: [], pulls: [], refs: [], prState: "open" };
const originalFetch = global.fetch;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function installFakeGithub() {
  global.fetch = (async (input: any, init?: any) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    if (url.hostname !== "api.github.com") return originalFetch(input, init);
    const method = (init?.method ?? "GET").toUpperCase();
    const p = url.pathname;
    if (method === "POST" && p.endsWith("/access_tokens")) return json({ token: "fake-installation-token" });
    if (p === "/installation/repositories") return json({ total_count: 1, repositories: [{ full_name: "acme/site" }] });
    if (p === "/repos/acme/site" && method === "GET") return json({ default_branch: "main" });
    if (p === "/repos/acme/site/git/trees/main") {
      return json({ tree: Object.keys(repo.files).map((path) => ({ path, type: "blob" })) });
    }
    if (p === "/repos/acme/site/pulls/7" && method === "GET") {
      return json({ state: repo.prState === "open" ? "open" : "closed", merged_at: repo.prState === "merged" ? "2026-12-12T00:00:00Z" : null });
    }
    if (p === "/repos/acme/site/git/ref/heads/main") return json({ object: { sha: "base-sha" } });
    if (p === "/repos/acme/site/git/refs" && method === "POST") {
      repo.refs.push(JSON.parse(init.body));
      return json({}, 201);
    }
    if (p.startsWith("/repos/acme/site/contents/")) {
      const path = decodeURIComponent(p.replace("/repos/acme/site/contents/", ""));
      if (method === "GET") {
        const f = repo.files[path];
        if (!f) return json({ message: "Not Found" }, 404);
        return json({ content: Buffer.from(f.text).toString("base64"), sha: f.sha });
      }
      if (method === "PUT") {
        const body = JSON.parse(init.body);
        repo.writes.push({ path, body });
        return json({}, 201);
      }
    }
    if (p === "/repos/acme/site/pulls" && method === "POST") {
      const body = JSON.parse(init.body);
      repo.pulls.push(body);
      return json({ html_url: "https://github.com/acme/site/pull/7" }, 201);
    }
    return json({ message: `fake GitHub has no route for ${method} ${p}` }, 500);
  }) as typeof fetch;
}

describe("page change: repo file mapping and pull request", () => {
  let actions: typeof import("@/app/actions");
  let schema: any;
  let db: any;
  let articleId: string;
  let blogArticleId: string;
  let pageTicketId: string;
  const PAGE = "https://wakeupsales.com/pricing";

  beforeAll(async () => {
    installFakeGithub();
    const dbMod = await import("@/db");
    schema = dbMod.schema;
    db = await dbMod.getDb();
    const { encryptSecrets } = await import("@/lib/crypto");
    const { defaultSiteConfig } = await import("@/lib/site-config");
    actions = await import("@/app/actions");
    const [user] = await db.insert(schema.users).values({ email: "owner@example.test", name: "Owner", passwordHash: "x" } as any).returning();
    const [site] = await db
      .insert(schema.sites)
      .values({
        ownerId: user.id,
        name: "Wakeup",
        siteUrl: "https://wakeupsales.com",
        cmsType: "manual",
        config: defaultSiteConfig(),
        secrets: encryptSecrets({ githubApp: { installationId: "42", login: "acme", accountType: "Organization" } }),
      } as any)
      .returning();
    mockSite.current = site;
    const [pageTicket] = await db
      .insert(schema.tickets)
      .values({ siteId: site.id, number: 1, type: "landing_page", source: "manual", status: "ready", title: "Pricing copy", keyword: "payroll pricing", targetUrl: PAGE } as any)
      .returning();
    const [blogTicket] = await db
      .insert(schema.tickets)
      .values({ siteId: site.id, number: 2, type: "new_content", source: "manual", status: "ready", title: "A post", keyword: "payroll", targetUrl: "https://wakeupsales.com/blog/payroll" } as any)
      .returning();
    const [pageArticle] = await db
      .insert(schema.articles)
      .values({
        siteId: site.id,
        ticketId: pageTicket.id,
        version: 1,
        title: "Payroll pricing",
        slug: "payroll-pricing",
        metaTitle: "Payroll pricing | Wakeup",
        metaDescription: "Plans for teams. Start free.",
        bodyMarkdown: "## Plans\n\nPick the plan for your team.",
        images: [],
      } as any)
      .returning();
    const [blogArticle] = await db
      .insert(schema.articles)
      .values({ siteId: site.id, ticketId: blogTicket.id, version: 1, title: "A post", slug: "a-post", metaTitle: "A post", metaDescription: "d", bodyMarkdown: "Body", images: [] } as any)
      .returning();
    articleId = pageArticle.id;
    pageTicketId = pageTicket.id;
    blogArticleId = blogArticle.id;
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  beforeEach(() => {
    repo.writes = [];
    repo.pulls = [];
    repo.refs = [];
    repo.prState = "open";
  });

  it("refuses a file outside the page folders, and a blog address", async () => {
    await expect(actions.saveGithubPageFileAction(mockSite.current.id, PAGE, "app/pricing/page.tsx")).rejects.toThrow(/content\/pages/);
    await expect(actions.saveGithubPageFileAction(mockSite.current.id, "https://wakeupsales.com/blog/x", "content/pages/x.md")).rejects.toThrow(/blog/);
  });

  it("refuses a pull request when no file is mapped yet", async () => {
    await expect(actions.createPagePullRequestAction(mockSite.current.id, articleId)).rejects.toThrow(/Set the repo file/);
    expect(repo.pulls).toHaveLength(0);
  });

  it("saves the mapping to the site config", async () => {
    await actions.saveGithubPageFileAction(mockSite.current.id, PAGE, "content/pages/pricing.md");
    const [site] = await db.select().from(schema.sites);
    expect(site.config.githubPageFiles).toEqual({ "/pricing": "content/pages/pricing.md" });
  });

  it("adds the page file when the repo does not have it yet, and opens a pull request", async () => {
    const url = await actions.createPagePullRequestAction(mockSite.current.id, articleId);
    expect(url).toBe("https://github.com/acme/site/pull/7");
    expect(repo.refs).toHaveLength(1);
    expect(repo.writes).toHaveLength(1);
    expect(repo.writes[0].path).toBe("content/pages/pricing.md");
    expect(repo.writes[0].body.sha).toBeUndefined();
    expect(repo.writes[0].body.branch).toBe(repo.refs[0].ref.replace("refs/heads/", ""));
    const written = Buffer.from(repo.writes[0].body.content, "base64").toString("utf8");
    const { parsePageContentMarkdown } = await import("@/lib/integrations/page-files");
    expect(parsePageContentMarkdown(written)).toEqual({
      title: "Payroll pricing",
      metaTitle: "Payroll pricing | Wakeup",
      description: "Plans for teams. Start free.",
      body: "## Plans\n\nPick the plan for your team.",
    });
    expect(repo.pulls).toHaveLength(1);
    expect(repo.pulls[0].base).toBe("main");
    expect(repo.pulls[0].title).toBe("Add page copy: Payroll pricing");
  });

  it("records the pull request on the ticket", async () => {
    const [ticket] = await db.select().from(schema.tickets).where(eq(schema.tickets.id, pageTicketId));
    expect(ticket.githubPr).toMatchObject({ repo: "acme/site", number: 7, url: "https://github.com/acme/site/pull/7", state: "open" });
  });

  it("a second click adds a commit to the open pull request instead of opening another", async () => {
    const before = await db.select().from(schema.tickets).where(eq(schema.tickets.id, pageTicketId));
    const branch = before[0].githubPr.branch;
    const url = await actions.createPagePullRequestAction(mockSite.current.id, articleId);
    expect(url).toBe("https://github.com/acme/site/pull/7");
    expect(repo.pulls).toHaveLength(0);
    expect(repo.refs).toHaveLength(0);
    expect(repo.writes).toHaveLength(1);
    expect(repo.writes[0].body.branch).toBe(branch);
    expect(repo.writes[0].body.message).toMatch(/Update page copy/);
  });

  it("when the pull request was closed on GitHub, the next click records that and opens a new one", async () => {
    repo.prState = "closed";
    await actions.createPagePullRequestAction(mockSite.current.id, articleId);
    expect(repo.pulls).toHaveLength(1);
    const [ticket] = await db.select().from(schema.tickets).where(eq(schema.tickets.id, pageTicketId));
    expect(ticket.githubPr.number).toBe(7); // the new PR's number comes from the fake's URL, still 7 here
    expect(ticket.githubPr.state).toBe("open");
    repo.prState = "open";
  });

  it("replaces an existing page file and sends its blob sha, so GitHub refuses a stale write", async () => {
    await db.update(schema.tickets).set({ githubPr: null }).where(eq(schema.tickets.id, pageTicketId));
    repo.files["content/pages/pricing.md"] = { text: "old", sha: "blob-sha-1" };
    await actions.createPagePullRequestAction(mockSite.current.id, articleId);
    expect(repo.writes[0].body.sha).toBe("blob-sha-1");
    expect(repo.pulls[0].title).toBe("Update page copy: Payroll pricing");
  });

  it("does not open a page pull request for a blog article", async () => {
    await expect(actions.createPagePullRequestAction(mockSite.current.id, blogArticleId)).rejects.toThrow(/not a page/);
    expect(repo.pulls).toHaveLength(0);
  });

  it("marks the ticket Published when GitHub reports the pull request merged", async () => {
    await db.update(schema.tickets).set({ githubPr: { repo: "acme/site", number: 7, url: "https://github.com/acme/site/pull/7", branch: "agenticseo/page-x", state: "open", checkedAt: "2026-12-11T00:00:00Z" } }).where(eq(schema.tickets.id, pageTicketId));
    repo.prState = "merged";
    const { checkOpenPullRequests } = await import("@/lib/integrations/pr-status");
    const counts = await checkOpenPullRequests(db, new Date("2026-12-12T10:00:00Z"));
    expect(counts).toEqual({ checked: 1, merged: 1, closed: 0 });
    const [ticket] = await db.select().from(schema.tickets).where(eq(schema.tickets.id, pageTicketId));
    expect(ticket.status).toBe("published");
    expect(ticket.publishedUrl).toBe("https://wakeupsales.com/pricing");
    expect(ticket.githubPr.state).toBe("merged");
    expect(ticket.completedAt).toBeTruthy();
    repo.prState = "open";
  });

  it("keeps an open pull request open and only updates its check time", async () => {
    await db.update(schema.tickets).set({ status: "ready", completedAt: null, githubPr: { repo: "acme/site", number: 7, url: "https://github.com/acme/site/pull/7", branch: "agenticseo/page-x", state: "open", checkedAt: "2026-12-11T00:00:00Z" } }).where(eq(schema.tickets.id, pageTicketId));
    const { checkOpenPullRequests } = await import("@/lib/integrations/pr-status");
    await checkOpenPullRequests(db, new Date("2026-12-12T10:00:00Z"));
    const [ticket] = await db.select().from(schema.tickets).where(eq(schema.tickets.id, pageTicketId));
    expect(ticket.status).toBe("ready");
    expect(ticket.githubPr.state).toBe("open");
    expect(ticket.githubPr.checkedAt).toBe("2026-12-12T10:00:00.000Z");
  });

  it("records a closed-without-merge pull request and leaves the ticket Ready", async () => {
    await db.update(schema.tickets).set({ githubPr: { repo: "acme/site", number: 7, url: "https://github.com/acme/site/pull/7", branch: "agenticseo/page-x", state: "open", checkedAt: "2026-12-11T00:00:00Z" } }).where(eq(schema.tickets.id, pageTicketId));
    repo.prState = "closed";
    const { checkOpenPullRequests } = await import("@/lib/integrations/pr-status");
    const counts = await checkOpenPullRequests(db, new Date("2026-12-12T10:00:00Z"));
    expect(counts).toEqual({ checked: 1, merged: 0, closed: 1 });
    const [ticket] = await db.select().from(schema.tickets).where(eq(schema.tickets.id, pageTicketId));
    expect(ticket.status).toBe("ready");
    expect(ticket.githubPr.state).toBe("closed");
    repo.prState = "open";
  });

  describe("pages with images", () => {
    const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
    let imageId: string;

    beforeAll(async () => {
      const [site] = await db.select().from(schema.sites).limit(1);
      const [asset] = await db.insert(schema.assets).values({ siteId: site.id, mime: "image/png", dataBase64: PNG, alt: "Plans" } as any).returning();
      imageId = asset.id;
      await db.update(schema.articles).set({ bodyMarkdown: `## Plans\n\n![Plan chart](asset:${imageId})\n\nPick one.` }).where(eq(schema.articles.id, articleId));
    });

    it("opens a pull request that adds the image under public/pages and links to it from the copy", async () => {
      await db.update(schema.tickets).set({ githubPr: null }).where(eq(schema.tickets.id, pageTicketId));
      await actions.createPagePullRequestAction(mockSite.current.id, articleId);
      const imagePut = repo.writes.find((w) => w.path === "public/pages/payroll-pricing/image-1.png");
      expect(imagePut).toBeDefined();
      expect(Buffer.from(imagePut!.body.content, "base64").equals(Buffer.from(PNG, "base64"))).toBe(true);
      const pagePut = repo.writes.find((w) => w.path === "content/pages/pricing.md");
      const copy = (await import("@/lib/integrations/page-files")).parsePageContentMarkdown(Buffer.from(pagePut!.body.content, "base64").toString("utf8"));
      expect(copy!.body).toBe("## Plans\n\n![Plan chart](/pages/payroll-pricing/image-1.png)\n\nPick one.");
      expect(repo.pulls).toHaveLength(1);
    });

    it("a second click commits the image and the copy to the open pull request", async () => {
      const [ticket] = await db.select().from(schema.tickets).where(eq(schema.tickets.id, pageTicketId));
      expect(ticket.githubPr.state).toBe("open");
      repo.writes = [];
      repo.pulls = [];
      await actions.createPagePullRequestAction(mockSite.current.id, articleId);
      expect(repo.pulls).toHaveLength(0);
      expect(repo.writes.map((w) => w.path)).toEqual(["public/pages/payroll-pricing/image-1.png", "content/pages/pricing.md"]);
      expect(repo.writes.every((w) => w.body.branch === ticket.githubPr.branch)).toBe(true);
    });

    it("refuses to open the pull request when an image is missing from the library", async () => {
      await db.update(schema.articles).set({ bodyMarkdown: "![gone](asset:does-not-exist)" }).where(eq(schema.articles.id, articleId));
      await db.update(schema.tickets).set({ githubPr: null }).where(eq(schema.tickets.id, pageTicketId));
      const before = repo.pulls.length;
      await expect(actions.createPagePullRequestAction(mockSite.current.id, articleId)).rejects.toThrow(/missing from the library/);
      expect(repo.pulls.length).toBe(before);
    });
  });

  it("clears the mapping when the path is empty", async () => {
    await actions.saveGithubPageFileAction(mockSite.current.id, PAGE, "");
    const [site] = await db.select().from(schema.sites);
    expect(site.config.githubPageFiles).toEqual({});
  });
});
