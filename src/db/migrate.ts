import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";

const url = (process.env.SG_DATABASE_URL || process.env.DATABASE_URL);
if (!url?.startsWith("postgres")) {
  console.log("DATABASE_URL is not a postgres URL; PGlite migrates itself on first use.");
} else {
  const pool = new Pool({ connectionString: url });
  await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
  await pool.end();
  console.log("migrated");
}
