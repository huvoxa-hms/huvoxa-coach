import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

/** Every data function takes a Db so it runs the same on Neon (production) and PGlite (tests). */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

let cached: Db | undefined;

export function getDb(): Db {
  if (cached) return cached;
  const url = process.env.APP_DATABASE_URL ?? process.env.DATABASE_URL; // APP_DATABASE_URL wins: the Neon integration can rewrite DATABASE_URL
  if (!url) throw new Error("DATABASE_URL is not set");
  if (typeof WebSocket === "undefined") {
    // Node 22 has a global WebSocket; keep this guard for older runtimes.
    neonConfig.webSocketConstructor = undefined as never;
  }
  const pool = new Pool({ connectionString: url });
  cached = drizzle(pool, { schema }) as unknown as Db;
  return cached;
}

export { schema };
