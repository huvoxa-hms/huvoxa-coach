import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { createCipher } from "@/lib/security/crypto";
import { randomBytes } from "node:crypto";
import { addVaultEntity } from "@/lib/privacy/vault";
import type { Actor } from "@/lib/security/access";

export async function createTestDb(): Promise<Db> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return db as unknown as Db;
}

export const testCipher = () => createCipher(randomBytes(32).toString("base64"));

let n = 0;
export async function makeCoach(db: Db, opts: { role?: "coach" | "supervisor" | "admin"; accepted?: boolean; credits?: number; aiMode?: "managed" | "byok" } = {}) {
  n++;
  const id = `user-${n}-${randomBytes(3).toString("hex")}`;
  await db.insert(schema.user).values({ id, name: `Coach ${n}`, email: `coach${n}-${id}@example.test` });
  await db.insert(schema.coachProfiles).values({
    userId: id,
    role: opts.role ?? "coach",
    aiMode: opts.aiMode ?? "managed",
    creditsBalance: opts.credits ?? 100,
    registrationAcceptedAt: opts.accepted === false ? null : new Date(),
  });
  const actor: Actor = { userId: id, role: opts.role ?? "coach" };
  return { id, actor };
}

/** A coachee with a realistic vault: the person, her sponsor, a team member, a company and a city. */
export async function makeCoachee(db: Db, cipher: ReturnType<typeof testCipher>, coachId: string, label = "Coachee A") {
  const [c] = await db.insert(schema.coachees).values({ coachId, label }).returning();
  const id = c!.id;
  await addVaultEntity(db, cipher, id, { kind: "person", value: "Thandi Nkosi", label: "Coachee A" });
  await addVaultEntity(db, cipher, id, { kind: "person", value: "Anna van Rooyen", label: "Sponsor B" });
  await addVaultEntity(db, cipher, id, { kind: "person", value: "Sipho Dlamini", label: "Team member 1" });
  await addVaultEntity(db, cipher, id, { kind: "organisation", value: "Meridian Foods", label: "Company X" });
  await addVaultEntity(db, cipher, id, { kind: "place", value: "Dubai", label: "Place 1" });
  return id;
}
