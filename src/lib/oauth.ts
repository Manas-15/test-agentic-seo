import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, isNull, lt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { randomToken, sha256 } from "./crypto";
import { appUrl } from "./publishers/render";
import type { TokenScope } from "./api-tokens";

// OAuth 2.1 authorization server for the MCP endpoint (authorization code + PKCE, refresh tokens, dynamic client registration).
// Follows the MCP authorization spec: the MCP server is a protected resource, and this app is its authorization server.

export const OAUTH_SCOPES = ["mcp:read", "mcp:write"] as const;
export const ACCESS_TOKEN_SECONDS = 3600;
const REFRESH_TOKEN_DAYS = 30;
const CODE_SECONDS = 60;
const ACCESS_PREFIX = "aseo_oat_";
const REFRESH_PREFIX = "aseo_ort_";
const MAX_REDIRECT_URIS = 5;

/** The protected resource: the MCP endpoint. Tokens are only valid for it. */
export const mcpResource = () => `${appUrl()}/api/mcp`;

export class OAuthError extends Error {
  constructor(
    public code: "invalid_request" | "invalid_client" | "invalid_grant" | "invalid_scope" | "unsupported_grant_type" | "access_denied",
    description: string,
  ) {
    super(description);
  }
  toJSON() {
    return { error: this.code, error_description: this.message };
  }
}

/** Turns a requested scope string into the tokens' scope. Empty means read only. */
export function normalizeScope(requested: string | null | undefined): { scope: string; access: TokenScope } {
  const parts = (requested ?? "").split(/\s+/).filter(Boolean);
  const wanted = parts.length ? parts : ["mcp:read"];
  for (const s of wanted) if (!(OAUTH_SCOPES as readonly string[]).includes(s)) throw new OAuthError("invalid_scope", `Unknown scope: ${s}`);
  const write = wanted.includes("mcp:write");
  return { scope: write ? "mcp:read mcp:write" : "mcp:read", access: write ? "write" : "read" };
}

/** Redirect URIs must be https, or http on localhost (for agents that listen on a local port). No fragments. */
function checkRedirectUri(uri: string): string {
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    throw new OAuthError("invalid_request", `Not a valid redirect URI: ${uri}`);
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]";
  if (!(url.protocol === "https:" || (url.protocol === "http:" && local)) || url.hash) {
    throw new OAuthError("invalid_request", `Redirect URI must be https, or http on localhost: ${uri}`);
  }
  return uri;
}

/** RFC 7591 dynamic client registration. Public clients only (PKCE, no secret). */
export async function registerClient(body: { client_name?: unknown; redirect_uris?: unknown }) {
  const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
  if (uris.length === 0 || uris.length > MAX_REDIRECT_URIS) throw new OAuthError("invalid_request", `Give 1 to ${MAX_REDIRECT_URIS} redirect URIs.`);
  const redirectUris = uris.map((u) => checkRedirectUri(String(u)));
  const name = typeof body.client_name === "string" && body.client_name.trim() ? body.client_name.trim().slice(0, 80) : "MCP client";
  const id = randomToken(16);
  const db = await getDb();
  await db.insert(schema.oauthClients).values({ id, name, redirectUris });
  return {
    client_id: id,
    client_id_issued_at: Math.floor(Date.now() / 1000),
    client_name: name,
    redirect_uris: redirectUris,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  };
}

async function findClient(clientId: string) {
  const db = await getDb();
  const [client] = await db.select().from(schema.oauthClients).where(eq(schema.oauthClients.id, clientId)).limit(1);
  return client ?? null;
}

/** Checks an authorization request. Throws for anything that must not be sent back to the client's redirect URI. */
export async function validateAuthorizeRequest(params: Record<string, string | undefined>) {
  const clientId = params.client_id ?? "";
  const client = clientId ? await findClient(clientId) : null;
  if (!client) throw new OAuthError("invalid_client", "Unknown client. Register the client again from your agent.");
  const redirectUri = params.redirect_uri ?? "";
  if (!client.redirectUris.includes(redirectUri)) throw new OAuthError("invalid_request", "The redirect URI does not match the one registered for this client.");

  // Errors from here on can go back to the redirect URI.
  if (params.response_type !== "code") throw new OAuthError("invalid_request", "response_type must be code.");
  const challenge = params.code_challenge ?? "";
  if (params.code_challenge_method !== "S256" || challenge.length < 43 || challenge.length > 128) {
    throw new OAuthError("invalid_request", "PKCE is required: code_challenge with code_challenge_method S256.");
  }
  if (params.resource && params.resource !== mcpResource()) throw new OAuthError("invalid_request", "This token is only for the agenticseo MCP endpoint.");
  const { scope, access } = normalizeScope(params.scope);
  return { client, redirectUri, codeChallenge: challenge, scope, access, state: params.state ?? "" };
}

/** Issues a one-time authorization code after the person clicked Allow. */
export async function createAuthCode(input: { clientId: string; userId: string; redirectUri: string; codeChallenge: string; scope: string }) {
  const db = await getDb();
  await db.delete(schema.oauthCodes).where(lt(schema.oauthCodes.expiresAt, new Date()));
  const code = randomToken(32);
  await db.insert(schema.oauthCodes).values({
    id: sha256(code),
    clientId: input.clientId,
    userId: input.userId,
    redirectUri: input.redirectUri,
    codeChallenge: input.codeChallenge,
    scope: input.scope,
    expiresAt: new Date(Date.now() + CODE_SECONDS * 1000),
  });
  return code;
}

/** PKCE: base64url(SHA-256(verifier)) must equal the challenge sent at authorization. */
export function pkceMatches(verifier: string, challenge: string): boolean {
  if (verifier.length < 43 || verifier.length > 128) return false;
  const computed = sha256Base64Url(verifier);
  return computed.length === challenge.length && timingSafeEqualStr(computed, challenge);
}

function sha256Base64Url(value: string) {
  return createHash("sha256").update(value).digest("base64url");
}

function timingSafeEqualStr(a: string, b: string) {
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

async function issueTokens(clientId: string, userId: string, scope: string) {
  const db = await getDb();
  const access = ACCESS_PREFIX + randomToken(32);
  const refresh = REFRESH_PREFIX + randomToken(32);
  const now = Date.now();
  await db.insert(schema.oauthTokens).values([
    { id: sha256(access), kind: "access", clientId, userId, scope, expiresAt: new Date(now + ACCESS_TOKEN_SECONDS * 1000) },
    { id: sha256(refresh), kind: "refresh", clientId, userId, scope, expiresAt: new Date(now + REFRESH_TOKEN_DAYS * 86_400_000) },
  ]);
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TOKEN_SECONDS, refresh_token: refresh, scope };
}

/** authorization_code grant. The code is spent even when the check fails, so a leaked code works at most once. */
export async function exchangeAuthCode(input: { code: string; clientId: string; redirectUri: string; codeVerifier: string }) {
  const db = await getDb();
  const [row] = await db
    .update(schema.oauthCodes)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(schema.oauthCodes.id, sha256(input.code)),
        isNull(schema.oauthCodes.usedAt),
        gt(schema.oauthCodes.expiresAt, new Date()),
        eq(schema.oauthCodes.clientId, input.clientId),
      ),
    )
    .returning();
  if (!row) throw new OAuthError("invalid_grant", "The code is invalid, expired, or already used.");
  if (row.redirectUri !== input.redirectUri) throw new OAuthError("invalid_grant", "redirect_uri does not match the authorization request.");
  if (!pkceMatches(input.codeVerifier, row.codeChallenge)) throw new OAuthError("invalid_grant", "PKCE verification failed.");
  return issueTokens(row.clientId, row.userId, row.scope);
}

/** refresh_token grant with rotation. Reusing an old refresh token revokes every token this client holds for the user. */
export async function refreshTokens(input: { refreshToken: string; clientId: string }) {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(schema.oauthTokens)
    .where(and(eq(schema.oauthTokens.id, sha256(input.refreshToken)), eq(schema.oauthTokens.kind, "refresh"), eq(schema.oauthTokens.clientId, input.clientId)))
    .limit(1);
  if (!row) throw new OAuthError("invalid_grant", "Unknown refresh token.");
  if (row.revokedAt) {
    await revokeAllForClientUser(row.clientId, row.userId);
    throw new OAuthError("invalid_grant", "Refresh token reused. All sessions for this client were revoked.");
  }
  if (row.expiresAt.getTime() <= Date.now()) throw new OAuthError("invalid_grant", "The refresh token has expired.");

  const [spent] = await db
    .update(schema.oauthTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(schema.oauthTokens.id, row.id), isNull(schema.oauthTokens.revokedAt)))
    .returning({ id: schema.oauthTokens.id });
  if (!spent) {
    await revokeAllForClientUser(row.clientId, row.userId);
    throw new OAuthError("invalid_grant", "Refresh token reused. All sessions for this client were revoked.");
  }
  return issueTokens(row.clientId, row.userId, row.scope);
}

async function revokeAllForClientUser(clientId: string, userId: string) {
  const db = await getDb();
  await db
    .update(schema.oauthTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(schema.oauthTokens.clientId, clientId), eq(schema.oauthTokens.userId, userId), isNull(schema.oauthTokens.revokedAt)));
}

/** The user behind a valid OAuth access token. Null when unknown, expired, revoked, or the account is disabled. */
export async function authenticateAccessToken(token: string): Promise<{ id: string; email: string; name: string; scope: TokenScope } | null> {
  if (!token.startsWith(ACCESS_PREFIX)) return null;
  const db = await getDb();
  const [row] = await db
    .select({ scope: schema.oauthTokens.scope, userId: schema.users.id, email: schema.users.email, name: schema.users.name })
    .from(schema.oauthTokens)
    .innerJoin(schema.users, eq(schema.users.id, schema.oauthTokens.userId))
    .where(
      and(
        eq(schema.oauthTokens.id, sha256(token)),
        eq(schema.oauthTokens.kind, "access"),
        isNull(schema.oauthTokens.revokedAt),
        gt(schema.oauthTokens.expiresAt, new Date()),
        eq(schema.users.disabled, false),
      ),
    )
    .limit(1);
  if (!row) return null;
  return { id: row.userId, email: row.email, name: row.name, scope: row.scope.includes("mcp:write") ? "write" : "read" };
}

/** Apps the person has connected and that still hold a refresh token. */
export async function listConnections(userId: string) {
  const db = await getDb();
  const rows = await db
    .select({ clientId: schema.oauthClients.id, name: schema.oauthClients.name, scope: schema.oauthTokens.scope, createdAt: schema.oauthTokens.createdAt })
    .from(schema.oauthTokens)
    .innerJoin(schema.oauthClients, eq(schema.oauthClients.id, schema.oauthTokens.clientId))
    .where(
      and(
        eq(schema.oauthTokens.userId, userId),
        eq(schema.oauthTokens.kind, "refresh"),
        isNull(schema.oauthTokens.revokedAt),
        gt(schema.oauthTokens.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(schema.oauthTokens.createdAt));
  const seen = new Set<string>();
  return rows.filter((r) => (seen.has(r.clientId) ? false : (seen.add(r.clientId), true)));
}

/** Disconnects an app: its access and refresh tokens stop working at once. */
export async function disconnectClient(userId: string, clientId: string) {
  await revokeAllForClientUser(clientId, userId);
}
