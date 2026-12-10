"use server";
import { redirect } from "next/navigation";
import { requireCoach } from "@/lib/auth/session";
import { getCipher } from "@/lib/security/crypto";
import { removeConnection, saveConnection } from "@/lib/pipeline/byo-storage";
import { db, fail, str } from "./common";

export async function saveStorageAction(f: FormData) {
  const { actor } = await requireCoach();
  try {
    await saveConnection(db(), getCipher(), actor.userId, { endpoint: str(f, "endpoint"), region: str(f, "region"), bucket: str(f, "bucket"), accessKey: str(f, "accessKey"), secret: String(f.get("secret") ?? ""), orgId: str(f, "org") || null });
  } catch (e) { return fail("/settings", e); }
  redirect("/settings?saved=1");
}

export async function removeStorageAction(id: string) {
  const { actor } = await requireCoach();
  try { await removeConnection(db(), actor.userId, id); } catch (e) { return fail("/settings", e); }
  redirect("/settings?saved=1");
}
