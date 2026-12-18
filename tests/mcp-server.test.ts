import { and, eq } from "drizzle-orm";

// Personal API tokens and the MCP endpoint, end to end on an in-memory database.
process.env.PGLITE_DIR = "memory://";
process.env.APP_SECRET = "test-secret-for-mcp";
process.env.APP_URL = "http://localhost:3000";

const ENDPOINT = "http://localhost:3000/api/mcp";

async function loadMods() {
  const { getDb, schema } = await import("@/db");
  const { encryptSecrets, sha256 } = await import("@/lib/crypto");
  const { withDefaults } = await import("@/lib/site-config");
  return {
    db: await getDb(),
    schema,
    sha256,
    encryptSecrets,
    withDefaults,
    tokens: await import("@/lib/api-tokens"),
    route: await import("@/app/api/mcp/route"),
  };
}

type Mods = Awaited<ReturnType<typeof loadMods>>;

async function rpc(m: Mods, token: string | null, body: unknown) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await m.route.POST(new Request(ENDPOINT, { method: "POST", headers, body: JSON.stringify(body) }));
  const text = await res.text();
  return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
}

const toolText = (res: { json: { result?: { content: { text: string }[]; isError?: boolean } } }) =>
  res.json.result!.content[0].text;

describe("API tokens", () => {
  let m: Mods;
  let aliceId: string;
  let bobId: string;
  let aliceSite: string;
  let bobSite: string;

  beforeAll(async () => {
    m = await loadMods();
    const [alice] = await m.db
      .insert(m.schema.users)
      .values({ email: `alice-mcp-${Date.now()}@agenticseo.test`, name: "Alice", passwordHash: "x" })
      .returning({ id: m.schema.users.id });
    const [bob] = await m.db
      .insert(m.schema.users)
      .values({ email: `bob-mcp-${Date.now()}@agenticseo.test`, name: "Bob", passwordHash: "x" })
      .returning({ id: m.schema.users.id });
    aliceId = alice.id;
    bobId = bob.id;
    const site = (ownerId: string, name: string) =>
      m.db
        .insert(m.schema.sites)
        .values({ ownerId, name, siteUrl: `https://${name}.test`, cmsType: "manual", config: m.withDefaults({}), secrets: m.encryptSecrets({}) })
        .returning({ id: m.schema.sites.id })
        .then((r) => r[0].id);
    aliceSite = await site(aliceId, "alice-site");
    bobSite = await site(bobId, "bob-site");
  });

  it("reads the bearer token only when it has the token prefix", () => {
    expect(m.tokens.parseBearer("Bearer aseo_pat_abc")).toBe("aseo_pat_abc");
    expect(m.tokens.parseBearer("bearer aseo_pat_abc")).toBe("aseo_pat_abc");
    expect(m.tokens.parseBearer("Bearer something_else")).toBeNull();
    expect(m.tokens.parseBearer("Basic aseo_pat_abc")).toBeNull();
    expect(m.tokens.parseBearer(null)).toBeNull();
  });

  it("stores only a hash, authenticates, and stops working once revoked", async () => {
    const { token, id, prefix } = await m.tokens.createApiToken(aliceId, "laptop");
    expect(token.startsWith("aseo_pat_")).toBe(true);
    expect(prefix).toBe(token.slice(0, prefix.length));

    const [row] = await m.db.select().from(m.schema.apiTokens).where(eq(m.schema.apiTokens.id, id));
    expect(row.tokenHash).toBe(m.sha256(token));
    expect(JSON.stringify(row)).not.toContain(token);

    expect(await m.tokens.authenticateApiToken(token)).toEqual({ id: aliceId, email: expect.any(String), name: "Alice", scope: "read" });
    expect(await m.tokens.authenticateApiToken("aseo_pat_wrong")).toBeNull();

    expect(await m.tokens.revokeApiToken(bobId, id)).toBe(false);
    expect(await m.tokens.revokeApiToken(aliceId, id)).toBe(true);
    expect(await m.tokens.authenticateApiToken(token)).toBeNull();
    expect(await m.tokens.revokeApiToken(aliceId, id)).toBe(false);
  });

  it("refuses tokens of disabled accounts", async () => {
    const { token } = await m.tokens.createApiToken(bobId, "bob laptop");
    expect(await m.tokens.authenticateApiToken(token)).not.toBeNull();
    await m.db.update(m.schema.users).set({ disabled: true }).where(eq(m.schema.users.id, bobId));
    expect(await m.tokens.authenticateApiToken(token)).toBeNull();
    await m.db.update(m.schema.users).set({ disabled: false }).where(eq(m.schema.users.id, bobId));
  });

  it("answers 401 without a valid token", async () => {
    const none = await rpc(m, null, { jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(none.status).toBe(401);
    expect(none.headers.get("www-authenticate")).toContain("Bearer");

    const bad = await rpc(m, "aseo_pat_not_real", { jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(bad.status).toBe(401);
  });

  it("lists the read-only tools over MCP", async () => {
    const { token } = await m.tokens.createApiToken(aliceId, "tools check");
    const res = await rpc(m, token, { jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(res.status).toBe(200);
    const names = res.json.result.tools.map((t: { name: string }) => t.name).sort();
    expect(names).toEqual(["get_article", "get_search_performance", "list_articles", "list_sites", "list_tickets"]);
    for (const t of res.json.result.tools) expect(t.annotations.readOnlyHint).toBe(true);
  });

  it("only returns the caller's own sites, and treats others' sites as missing", async () => {
    const { token } = await m.tokens.createApiToken(aliceId, "scope check");

    const list = await rpc(m, token, { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "list_sites", arguments: {} } });
    const sites = JSON.parse(toolText(list)).sites.map((s: { id: string }) => s.id);
    expect(sites).toEqual([aliceSite]);

    const foreign = await rpc(m, token, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "list_tickets", arguments: { siteId: bobSite } },
    });
    expect(foreign.json.result.isError).toBe(true);
    expect(toolText(foreign)).toBe("Site not found.");
  });

  it("tells the caller when there is no Search Console data yet", async () => {
    const { token } = await m.tokens.createApiToken(aliceId, "gsc check");
    const res = await rpc(m, token, {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "get_search_performance", arguments: { siteId: aliceSite } },
    });
    expect(JSON.parse(toolText(res)).message).toContain("No Search Console data yet");
  });

  it("keeps the last-used time up to date", async () => {
    const { token, id } = await m.tokens.createApiToken(aliceId, "last used");
    await m.tokens.authenticateApiToken(token);
    const [row] = await m.db
      .select({ lastUsedAt: m.schema.apiTokens.lastUsedAt })
      .from(m.schema.apiTokens)
      .where(and(eq(m.schema.apiTokens.id, id)));
    expect(row.lastUsedAt).not.toBeNull();
  });
});
