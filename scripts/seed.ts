import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { and, eq } from "drizzle-orm";
import { questions } from "../src/lib/db/schema";
import { SEED_QUESTIONS } from "../src/lib/model/seed-questions";

async function main() {
  const url = process.env.APP_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool);
  let added = 0;
  for (const q of SEED_QUESTIONS) {
    const [exists] = await db.select({ id: questions.id }).from(questions).where(and(eq(questions.seed, true), eq(questions.text, q.text))).limit(1);
    if (exists) continue;
    await db.insert(questions).values({ ...q, seed: true });
    added++;
  }
  await pool.end();
  console.log(`Seeded ${added} questions.`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
