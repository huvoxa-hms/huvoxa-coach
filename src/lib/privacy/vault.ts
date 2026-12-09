import { and, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { vaultEntities } from "@/lib/db/schema";
import type { Cipher } from "@/lib/security/crypto";
import { suggestLabel, type EntityKind, type VaultEntity } from "./deidentify";

/** Decrypts a coachee's vault into memory. Callers must have passed requireOwnCoachee first. */
export async function loadVault(db: Db, cipher: Cipher, coacheeId: string): Promise<VaultEntity[]> {
  const rows = await db.select().from(vaultEntities).where(eq(vaultEntities.coacheeId, coacheeId));
  return rows.map((r) => ({
    kind: r.kind as EntityKind,
    value: cipher.decrypt(r.valueEnc),
    aliases: r.aliasesEnc ? cipher.decryptJson<string[]>(r.aliasesEnc) : [],
    label: r.label,
  }));
}

export async function addVaultEntity(
  db: Db,
  cipher: Cipher,
  coacheeId: string,
  input: { kind: EntityKind; value: string; aliases?: string[]; label?: string },
): Promise<VaultEntity> {
  const existing = await db.select({ label: vaultEntities.label }).from(vaultEntities).where(eq(vaultEntities.coacheeId, coacheeId));
  const label = input.label ?? suggestLabel(input.kind, existing.map((e) => e.label));
  const aliases = input.aliases ?? [];
  await db.insert(vaultEntities).values({
    coacheeId,
    kind: input.kind,
    valueEnc: cipher.encrypt(input.value),
    aliasesEnc: aliases.length ? cipher.encryptJson(aliases) : null,
    label,
  });
  return { kind: input.kind, value: input.value, aliases, label };
}

export async function removeVaultEntity(db: Db, coacheeId: string, label: string): Promise<void> {
  await db.delete(vaultEntities).where(and(eq(vaultEntities.coacheeId, coacheeId), eq(vaultEntities.label, label)));
}
