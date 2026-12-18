import "server-only";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { randomToken, sha256 } from "./crypto";

/** Every personal API token starts with this, so people and secret scanners can spot one. */
export const API_TOKEN_PREFIX = "aseo_pat_";
export const MAX_TOKENS_PER_USER = 20;
/** lastUsedAt is written at most this often, so a busy client does not write on every request. */
const LAST_USED_WRITE_INTERVAL_MS = 5 * 60_000;

/** Reads the token from an `Authorization: Bearer <token>` header. Returns null for anything else. */
export function parseBearer(header: string | null | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match) return null;
  const token = match[1];
  // Personal API tokens and OAuth access tokens both travel this way. The authenticator for each checks its own prefix.
  return token.startsWith(API_TOKEN_PREFIX) || token.startsWith("aseo_oat_") ? token : null;
}

export type TokenScope = "read" | "write";

/** Creates a token for a user. The raw token is returned once; only its hash is stored. */
export async function createApiToken(userId: string, name: string, scope: TokenScope = "read"): Promise<{ token: string; id: string; prefix: string }> {
  const db = await getDb();
  const [{ total }] = await db
    .select({ total: count() })
    .from(schema.apiTokens)
    .where(and(eq(schema.apiTokens.userId, userId), isNull(schema.apiTokens.revokedAt)));
  if (total >= MAX_TOKENS_PER_USER) throw new Error(`You can have at most ${MAX_TOKENS_PER_USER} active API tokens. Revoke one first.`);

  const token = API_TOKEN_PREFIX + randomToken(32);
  const prefix = token.slice(0, API_TOKEN_PREFIX.length + 6);
  const [row] = await db
    .insert(schema.apiTokens)
    .values({ userId, name: name.slice(0, 80), prefix, tokenHash: sha256(token), scope })
    .returning({ id: schema.apiTokens.id });
  return { token, id: row.id, prefix };
}

/** The user a valid, unrevoked token belongs to. Null when the token is unknown, revoked, or the account is disabled. */
export async function authenticateApiToken(token: string): Promise<{ id: string; email: string; name: string; scope: TokenScope } | null> {
  if (!token.startsWith(API_TOKEN_PREFIX)) return null;
  const db = await getDb();
  const [row] = await db
    .select({
      tokenId: schema.apiTokens.id,
      lastUsedAt: schema.apiTokens.lastUsedAt,
      scope: schema.apiTokens.scope,
      userId: schema.users.id,
      email: schema.users.email,
      name: schema.users.name,
    })
    .from(schema.apiTokens)
    .innerJoin(schema.users, eq(schema.users.id, schema.apiTokens.userId))
    .where(
      and(
        eq(schema.apiTokens.tokenHash, sha256(token)),
        isNull(schema.apiTokens.revokedAt),
        eq(schema.users.disabled, false),
      ),
    )
    .limit(1);
  if (!row) return null;

  const now = Date.now();
  if (!row.lastUsedAt || now - row.lastUsedAt.getTime() > LAST_USED_WRITE_INTERVAL_MS) {
    await db.update(schema.apiTokens).set({ lastUsedAt: new Date(now) }).where(eq(schema.apiTokens.id, row.tokenId));
  }
  return { id: row.userId, email: row.email, name: row.name, scope: row.scope };
}

export async function listApiTokens(userId: string) {
  const db = await getDb();
  return db
    .select({
      id: schema.apiTokens.id,
      name: schema.apiTokens.name,
      prefix: schema.apiTokens.prefix,
      scope: schema.apiTokens.scope,
      lastUsedAt: schema.apiTokens.lastUsedAt,
      revokedAt: schema.apiTokens.revokedAt,
      createdAt: schema.apiTokens.createdAt,
    })
    .from(schema.apiTokens)
    .where(eq(schema.apiTokens.userId, userId))
    .orderBy(desc(schema.apiTokens.createdAt));
}

/** Revokes one of the user's tokens. Returns false when the token is not theirs or is already revoked. */
export async function revokeApiToken(userId: string, tokenId: string): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .update(schema.apiTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(schema.apiTokens.id, tokenId), eq(schema.apiTokens.userId, userId), isNull(schema.apiTokens.revokedAt)))
    .returning({ id: schema.apiTokens.id });
  return rows.length > 0;
}
