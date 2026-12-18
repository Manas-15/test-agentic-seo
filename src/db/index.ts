import "server-only";
import fs from "node:fs";
import path from "node:path";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import { migrate as migratePostgres } from "drizzle-orm/postgres-js/migrator";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

type Holder = { db?: Db; ready?: Promise<Db>; migrate?: () => Promise<void>; migrations?: number; pending?: Promise<void> };
const g = globalThis as unknown as { __agenticSeoDb?: Holder };
const holder: Holder = (g.__agenticSeoDb ??= {});

async function init(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url && url.startsWith("postgres")) {
    const postgres = (await import("postgres")).default;
    const client = postgres(url, { max: 10 });
    const db = drizzlePostgres(client, { schema });
    holder.migrate = () => migratePostgres(db, { migrationsFolder: MIGRATIONS });
    await holder.migrate();
    holder.migrations = migrationCount();
    return db as unknown as Db;
  }
  // Local development: embedded Postgres (PGlite) stored on disk.
  const { PGlite } = await import("@electric-sql/pglite");
  const dataDir = process.env.PGLITE_DIR || path.join(process.cwd(), ".data", "pglite");
  if (!dataDir.startsWith("memory://")) (await import("node:fs")).mkdirSync(path.dirname(dataDir), { recursive: true });
  const client = new PGlite(dataDir);
  const db = drizzlePglite(client, { schema });
  holder.migrate = () => migratePglite(db, { migrationsFolder: MIGRATIONS });
  await holder.migrate();
  holder.migrations = migrationCount();
  return db as unknown as Db;
}

/** Number of migrations in the journal. */
function migrationCount(): number {
  try {
    return (JSON.parse(fs.readFileSync(path.join(MIGRATIONS, "meta", "_journal.json"), "utf8")) as { entries: unknown[] }).entries.length;
  } catch {
    return 0;
  }
}

/**
 * Returns the shared database, creating and migrating it on first use.
 * In development the server keeps the database open across code reloads, so a migration added meanwhile is applied here
 * instead of needing a restart.
 */
export async function getDb(): Promise<Db> {
  if (holder.db) {
    if (process.env.NODE_ENV !== "production" && holder.migrate && migrationCount() !== holder.migrations) {
      holder.pending ??= holder.migrate().then(() => {
        holder.migrations = migrationCount();
      }).finally(() => {
        holder.pending = undefined;
      });
      await holder.pending;
    }
    return holder.db;
  }
  holder.ready ??= init().then((db) => (holder.db = db));
  return holder.ready;
}

export { schema };
