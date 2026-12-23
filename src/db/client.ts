import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

let instance: Promise<Db> | null = null;

/** Production uses the Singapore database (SG_DATABASE_URL, close to users in India) when it is set. */
async function connect(): Promise<Db> {
  const url = (process.env.SG_DATABASE_URL || process.env.DATABASE_URL) ?? "";
  if (url.startsWith("postgres")) {
    // neon-serverless (WebSocket pool) supports transactions, which place_order needs.
    const { Pool } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-serverless");
    return drizzle(new Pool({ connectionString: url }), { schema }) as unknown as Db;
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const db = drizzle(new PGlite(url || "./.pglite"), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  return db as unknown as Db;
}

/** Tests inject an in-memory database. */
export function setDb(db: Db): void {
  instance = Promise.resolve(db);
}

export function getDb(): Promise<Db> {
  instance ??= connect();
  return instance;
}
