import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";

// OAuth for the MCP endpoint, end to end on an in-memory database: registration, PKCE, codes, refresh rotation, and tool scopes.
process.env.PGLITE_DIR = "memory://";
process.env.APP_SECRET = "test-secret-for-oauth";
process.env.APP_URL = "http://localhost:3000";

const BASE = "http://localhost:3000";
const REDIRECT = "http://localhost:53682/callback";
const VERIFIER = "v".repeat(20) + "abcdefghijklmnopqrstuvwxyz0123456789-._~ABCDEFGH";
const CHALLENGE = createHash("sha256").update(VERIFIER).digest("base64url");

async function loadMods() {
  const { getDb, schema } = await import("@/db");
  const { encryptSecrets } = await import("@/lib/crypto");
  const { withDefaults } = await import("@/lib/site-config");
  return {
    db: await getDb(),
    schema,
    encryptSecrets,
    withDefaults,
    oauth: await import("@/lib/oauth"),
    meta: await import("@/lib/oauth-metadata"),
    tokens: await import("@/lib/api-tokens"),
    route: await import("@/app/api/mcp/route"),
    tokenRoute: await import("@/app/oauth/token/route"),
    registerRoute: await import("@/app/oauth/register/route"),
    wellKnownRoute: await import("@/app/.well-known/oauth-authorization-server/route"),
  };
}
type Mods = Awaited<ReturnType<typeof loadMods>>;

const authorizeParams = (clientId: string, extra: Record<string, string> = {}) => ({
  response_type: "code",
  client_id: clientId,
  redirect_uri: REDIRECT,
  code_challenge: CHALLENGE,
  code_challenge_method: "S256",
  scope: "mcp:read mcp:write",
  state: "xyz",
  ...extra,
});

async function mcp(m: Mods, token: string | null, body: unknown) {
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await m.route.POST(new Request(`${BASE}/api/mcp`, { method: "POST", headers, body: JSON.stringify(body) }));
  const text = await res.text();
  return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
}

async function callTool(m: Mods, token: string, name: string, args: Record<string, unknown>) {
  const res = await mcp(m, token, { jsonrpc: "2.0", id: 9, method: "tools/call", params: { name, arguments: args } });
  return { isError: !!res.json.result?.isError || !!res.json.error, text: res.json.result?.content?.[0]?.text ?? res.json.error?.message ?? "" };
}

describe("OAuth for MCP", () => {
  let m: Mods;
  let userId: string;
  let otherUserId: string;
  let siteId: string;
  let otherSiteId: string;

  beforeAll(async () => {
    m = await loadMods();
    const [u] = await m.db.insert(m.schema.users).values({ email: `oauth-${Date.now()}@agenticseo.test`, name: "Owner", passwordHash: "x" }).returning({ id: m.schema.users.id });
    const [o] = await m.db.insert(m.schema.users).values({ email: `oauth-other-${Date.now()}@agenticseo.test`, name: "Other", passwordHash: "x" }).returning({ id: m.schema.users.id });
    userId = u.id;
    otherUserId = o.id;
    const site = (ownerId: string, name: string) =>
      m.db
        .insert(m.schema.sites)
        .values({ ownerId, name, siteUrl: `https://${name}.test`, cmsType: "manual", config: m.withDefaults({}), secrets: m.encryptSecrets({}) })
        .returning({ id: m.schema.sites.id })
        .then((r) => r[0].id);
    siteId = await site(userId, "owner-site");
    otherSiteId = await site(otherUserId, "other-site");
  });

  describe("scopes and redirect URIs", () => {
    it("maps scopes to read or write, and defaults to read", () => {
      expect(m.oauth.normalizeScope("")).toEqual({ scope: "mcp:read", access: "read" });
      expect(m.oauth.normalizeScope("mcp:read")).toEqual({ scope: "mcp:read", access: "read" });
      expect(m.oauth.normalizeScope("mcp:read mcp:write")).toEqual({ scope: "mcp:read mcp:write", access: "write" });
      expect(() => m.oauth.normalizeScope("admin")).toThrow(m.oauth.OAuthError);
    });

    it("accepts https and localhost redirect URIs only", async () => {
      await expect(m.oauth.registerClient({ redirect_uris: ["https://app.example.com/cb"] })).resolves.toMatchObject({ client_id: expect.any(String) });
      await expect(m.oauth.registerClient({ redirect_uris: ["http://localhost:1234/cb"] })).resolves.toBeDefined();
      await expect(m.oauth.registerClient({ redirect_uris: ["http://evil.example.com/cb"] })).rejects.toThrow(/https/);
      await expect(m.oauth.registerClient({ redirect_uris: ["https://app.example.com/cb#frag"] })).rejects.toThrow(/https/);
      await expect(m.oauth.registerClient({ redirect_uris: [] })).rejects.toThrow(/redirect URIs/);
    });

    it("publishes discovery metadata for the MCP resource", () => {
      const pr = m.meta.mcpResourceMetadata(BASE);
      expect(pr.resource).toBe(`${BASE}/api/mcp`);
      expect(pr.authorization_servers).toEqual([BASE]);
      const as = m.meta.authorizationServerMetadata(BASE);
      expect(as.code_challenge_methods_supported).toEqual(["S256"]);
      expect(as.grant_types_supported).toEqual(expect.arrayContaining(["authorization_code", "refresh_token"]));
      expect(as.token_endpoint_auth_methods_supported).toEqual(["none"]);
    });
  });

  describe("authorization code flow", () => {
    let clientId: string;

    beforeAll(async () => {
      const reg = await m.oauth.registerClient({ client_name: "Test agent", redirect_uris: [REDIRECT] });
      clientId = reg.client_id;
    });

    it("validates a PKCE request and refuses bad ones", async () => {
      const ok = await m.oauth.validateAuthorizeRequest(authorizeParams(clientId));
      expect(ok.access).toBe("write");
      await expect(m.oauth.validateAuthorizeRequest(authorizeParams(clientId, { code_challenge_method: "plain" }))).rejects.toThrow(/PKCE/);
      await expect(m.oauth.validateAuthorizeRequest(authorizeParams(clientId, { code_challenge: undefined as unknown as string }))).rejects.toThrow(/PKCE/);
      await expect(m.oauth.validateAuthorizeRequest(authorizeParams(clientId, { redirect_uri: "http://localhost:9/other" }))).rejects.toThrow(/redirect URI/);
      await expect(m.oauth.validateAuthorizeRequest(authorizeParams("nope"))).rejects.toMatchObject({ code: "invalid_client" });
      await expect(m.oauth.validateAuthorizeRequest(authorizeParams(clientId, { resource: "https://elsewhere.test/mcp" }))).rejects.toThrow(/MCP endpoint/);
    });

    it("exchanges a code once, with the right verifier, and then refreshes with rotation", async () => {
      const code = await m.oauth.createAuthCode({ clientId, userId, redirectUri: REDIRECT, codeChallenge: CHALLENGE, scope: "mcp:read mcp:write" });
      const tokens = await m.oauth.exchangeAuthCode({ code, clientId, redirectUri: REDIRECT, codeVerifier: VERIFIER });
      expect(tokens.access_token.startsWith("aseo_oat_")).toBe(true);
      expect(tokens.refresh_token.startsWith("aseo_ort_")).toBe(true);
      expect(tokens.expires_in).toBe(3600);

      // The code is spent.
      await expect(m.oauth.exchangeAuthCode({ code, clientId, redirectUri: REDIRECT, codeVerifier: VERIFIER })).rejects.toMatchObject({ code: "invalid_grant" });

      // The access token works on the MCP endpoint, with write access.
      expect(await m.oauth.authenticateAccessToken(tokens.access_token)).toMatchObject({ id: userId, scope: "write" });

      // The refresh token rotates: new pair, old refresh token is dead.
      const rotated = await m.oauth.refreshTokens({ refreshToken: tokens.refresh_token, clientId });
      expect(rotated.refresh_token).not.toBe(tokens.refresh_token);
      await expect(m.oauth.refreshTokens({ refreshToken: tokens.refresh_token, clientId })).rejects.toThrow(/reused/);

      // Reuse revokes the whole client session, including the new access token.
      expect(await m.oauth.authenticateAccessToken(rotated.access_token)).toBeNull();
      expect(await m.oauth.authenticateAccessToken(tokens.access_token)).toBeNull();
    });

    it("refuses a wrong verifier, a different redirect URI, and a code from another client", async () => {
      const other = await m.oauth.registerClient({ redirect_uris: ["https://other.example.com/cb"] });
      const code = await m.oauth.createAuthCode({ clientId, userId, redirectUri: REDIRECT, codeChallenge: CHALLENGE, scope: "mcp:read" });
      await expect(m.oauth.exchangeAuthCode({ code, clientId, redirectUri: REDIRECT, codeVerifier: "w".repeat(60) })).rejects.toThrow(/PKCE/);

      const code2 = await m.oauth.createAuthCode({ clientId, userId, redirectUri: REDIRECT, codeChallenge: CHALLENGE, scope: "mcp:read" });
      await expect(m.oauth.exchangeAuthCode({ code: code2, clientId, redirectUri: "http://localhost:9/x", codeVerifier: VERIFIER })).rejects.toThrow(/redirect_uri/);

      const code3 = await m.oauth.createAuthCode({ clientId, userId, redirectUri: REDIRECT, codeChallenge: CHALLENGE, scope: "mcp:read" });
      await expect(m.oauth.exchangeAuthCode({ code: code3, clientId: other.client_id, redirectUri: REDIRECT, codeVerifier: VERIFIER })).rejects.toMatchObject({ code: "invalid_grant" });
    });

    it("expires codes after 60 seconds", async () => {
      const code = await m.oauth.createAuthCode({ clientId, userId, redirectUri: REDIRECT, codeChallenge: CHALLENGE, scope: "mcp:read" });
      await m.db.update(m.schema.oauthCodes).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(m.schema.oauthCodes.id, createHash("sha256").update(code).digest("hex")));
      await expect(m.oauth.exchangeAuthCode({ code, clientId, redirectUri: REDIRECT, codeVerifier: VERIFIER })).rejects.toMatchObject({ code: "invalid_grant" });
    });

    it("lists connected apps and disconnects them", async () => {
      const code = await m.oauth.createAuthCode({ clientId, userId, redirectUri: REDIRECT, codeChallenge: CHALLENGE, scope: "mcp:read" });
      const t = await m.oauth.exchangeAuthCode({ code, clientId, redirectUri: REDIRECT, codeVerifier: VERIFIER });
      const connections = await m.oauth.listConnections(userId);
      expect(connections.map((c) => c.clientId)).toContain(clientId);
      await m.oauth.disconnectClient(userId, clientId);
      expect(await m.oauth.authenticateAccessToken(t.access_token)).toBeNull();
      expect((await m.oauth.listConnections(userId)).map((c) => c.clientId)).not.toContain(clientId);
    });
  });

  describe("HTTP endpoints", () => {
    it("registers a client over HTTP and returns the spec fields", async () => {
      const res = await m.registerRoute.POST(
        new Request(`${BASE}/oauth/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_name: "HTTP client", redirect_uris: [REDIRECT] }) }),
      );
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.client_id).toEqual(expect.any(String));
      expect(body.token_endpoint_auth_method).toBe("none");
    });

    it("exchanges a code over the token endpoint with form encoding", async () => {
      const reg = await m.oauth.registerClient({ redirect_uris: [REDIRECT] });
      const code = await m.oauth.createAuthCode({ clientId: reg.client_id, userId, redirectUri: REDIRECT, codeChallenge: CHALLENGE, scope: "mcp:read" });
      const form = new URLSearchParams({ grant_type: "authorization_code", code, client_id: reg.client_id, redirect_uri: REDIRECT, code_verifier: VERIFIER });
      const res = await m.tokenRoute.POST(new Request(`${BASE}/oauth/token`, { method: "POST", body: form }));
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.token_type).toBe("Bearer");

      const bad = await m.tokenRoute.POST(new Request(`${BASE}/oauth/token`, { method: "POST", body: new URLSearchParams({ grant_type: "password" }) }));
      expect(bad.status).toBe(400);
      expect((await bad.json()).error).toBe("unsupported_grant_type");
    });

    it("serves the authorization server metadata", async () => {
      const res = await m.wellKnownRoute.GET();
      const body = await res.json();
      expect(body.token_endpoint).toBe(`${BASE}/oauth/token`);
      expect(res.headers.get("access-control-allow-origin")).toBe("*");
    });

    it("answers 401 with a pointer to the resource metadata", async () => {
      const res = await mcp(m, null, { jsonrpc: "2.0", id: 1, method: "tools/list" });
      expect(res.status).toBe(401);
      expect(res.headers.get("www-authenticate")).toContain("resource_metadata=");
    });
  });

  describe("tool scopes and write tools", () => {
    let readToken: string;
    let writeToken: string;

    beforeAll(async () => {
      readToken = (await m.tokens.createApiToken(userId, "reader", "read")).token;
      writeToken = (await m.tokens.createApiToken(userId, "writer", "write")).token;
    });

    it("offers write tools only to read-write tokens", async () => {
      const readList = await mcp(m, readToken, { jsonrpc: "2.0", id: 1, method: "tools/list" });
      const writeList = await mcp(m, writeToken, { jsonrpc: "2.0", id: 1, method: "tools/list" });
      const readNames = readList.json.result.tools.map((t: { name: string }) => t.name);
      const writeNames = writeList.json.result.tools.map((t: { name: string }) => t.name);
      expect(readNames).not.toContain("create_ticket");
      expect(writeNames).toEqual(expect.arrayContaining(["create_ticket", "update_ticket", "set_ticket_status"]));
    });

    it("refuses write calls from a read-only token", async () => {
      const res = await callTool(m, readToken, "create_ticket", { siteId, keyword: "should not exist" });
      expect(res.isError).toBe(true);
    });

    it("creates, updates and parks a ticket for the owner", async () => {
      const created = await callTool(m, writeToken, "create_ticket", { siteId, keyword: "headless seo tools", priority: 1, brief: "Write about headless SEO tools." });
      expect(created.isError).toBe(false);
      const { ticketNumber, status } = JSON.parse(created.text);
      expect(status).toBe("todo");

      const [row] = await m.db.select().from(m.schema.tickets).where(eq(m.schema.tickets.siteId, siteId));
      expect(row.keyword).toBe("headless seo tools");
      expect(row.source).toBe("manual");
      expect(row.number).toBe(ticketNumber);

      const updated = await callTool(m, writeToken, "update_ticket", { siteId, ticketNumber, title: "Headless SEO tools compared" });
      expect(updated.isError).toBe(false);
      const [after] = await m.db.select().from(m.schema.tickets).where(eq(m.schema.tickets.id, row.id));
      expect(after.title).toBe("Headless SEO tools compared");
      expect(after.keyword).toBe("headless seo tools");

      const parked = await callTool(m, writeToken, "set_ticket_status", { siteId, ticketNumber, status: "backlog" });
      expect(parked.isError).toBe(false);
      const [parkedRow] = await m.db.select().from(m.schema.tickets).where(eq(m.schema.tickets.id, row.id));
      expect(parkedRow.status).toBe("backlog");
    });

    it("will not write to another user's site", async () => {
      const res = await callTool(m, writeToken, "create_ticket", { siteId: otherSiteId, keyword: "intruder" });
      expect(res.isError).toBe(true);
      expect(res.text).toBe("Site not found.");
    });

    it("does not offer publishing or deletion", async () => {
      const list = await mcp(m, writeToken, { jsonrpc: "2.0", id: 1, method: "tools/list" });
      const names: string[] = list.json.result.tools.map((t: { name: string }) => t.name);
      expect(names.some((n) => /publish|delete|cancel/.test(n))).toBe(false);
    });

    it("works with an OAuth access token granted write scope", async () => {
      const reg = await m.oauth.registerClient({ redirect_uris: [REDIRECT] });
      const code = await m.oauth.createAuthCode({ clientId: reg.client_id, userId, redirectUri: REDIRECT, codeChallenge: CHALLENGE, scope: "mcp:read mcp:write" });
      const t = await m.oauth.exchangeAuthCode({ code, clientId: reg.client_id, redirectUri: REDIRECT, codeVerifier: VERIFIER });
      const res = await callTool(m, t.access_token, "list_sites", {});
      expect(res.isError).toBe(false);
      expect(res.text).toContain("owner-site");
    });
  });
});
