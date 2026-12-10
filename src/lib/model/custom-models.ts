import { and, eq, inArray, or } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { customCoachingModels, coachees, user } from "@/lib/db/schema";
import { orgIdsForEmail, orgsForEmail } from "@/lib/team/service";
import { LAYERS, type Layer } from "./layers";
import { COACHING_MODELS, DEFAULT_MODEL, type CoachingModel, type ModelStage } from "./coaching-models";

/** Custom model ids look like "custom:<uuid>" so they can never clash with a built-in id. */
export const CUSTOM_PREFIX = "custom:";

const LAYER_WORDS: Record<string, Layer> = { relationship: "relationship", insight: "insight", change: "change", transfer: "transfer" };

/**
 * One stage per line: Label | layer | purpose | prompt ; prompt
 * Layer is Relationship, Insight, Change or Transfer. Purpose and prompts are optional but a stage needs at least one prompt or a purpose.
 */
export function parseStages(text: string): ModelStage[] {
  const stages: ModelStage[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const [label, layerWord, purpose = "", prompts = ""] = line.split("|").map((p) => p.trim());
    const layer = LAYER_WORDS[(layerWord ?? "").toLowerCase()];
    if (!label || !layer) throw new Error(`Line "${line.slice(0, 40)}": start with a name, then a layer (${LAYERS.join(", ")}), separated by |`);
    const list = prompts.split(";").map((p) => p.trim()).filter(Boolean);
    if (!purpose && !list.length) throw new Error(`Stage "${label}" needs a purpose or at least one prompt`);
    stages.push({ id: label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `stage-${stages.length + 1}`, label, layer, purpose, prompts: list });
  }
  if (stages.length < 2) throw new Error("A model needs at least two stages");
  if (stages.length > 12) throw new Error("Keep a model to 12 stages or fewer");
  return stages;
}

export async function createModel(db: Db, coachId: string, name: string, summary: string, stagesText: string, orgId: string | null) {
  const n = name.trim();
  if (!n || n.length > 60) throw new Error("Give the model a name of up to 60 characters");
  const stages = parseStages(stagesText);
  if (orgId) {
    const [me] = await db.select({ email: user.email }).from(user).where(eq(user.id, coachId));
    if (!me || !(await orgsForEmail(db, me.email)).some((o) => o.id === orgId && o.isOwner)) throw new Error("Only the team owner can share a model with the team");
  }
  const [row] = await db.insert(customCoachingModels).values({ coachId, orgId, name: n, summary: summary.trim().slice(0, 200), stages }).returning();
  return row!;
}

export async function deleteModel(db: Db, coachId: string, id: string) {
  const [used] = await db.select({ id: coachees.id }).from(coachees).where(eq(coachees.coachingModel, CUSTOM_PREFIX + id)).limit(1);
  if (used) throw new Error("A coachee is still using this model. Switch them to another model first");
  await db.delete(customCoachingModels).where(and(eq(customCoachingModels.id, id), eq(customCoachingModels.coachId, coachId)));
}

const asModel = (r: typeof customCoachingModels.$inferSelect): CoachingModel => ({ id: CUSTOM_PREFIX + r.id, name: r.orgId ? `${r.name} (team)` : r.name, summary: r.summary, stages: r.stages.map((s) => ({ ...s, layer: s.layer as Layer })) });

/** Built-in models plus the coach's own and any shared with their team. */
export async function listModels(db: Db, coachId: string): Promise<(CoachingModel & { custom: boolean; mine: boolean })[]> {
  const [u] = await db.select({ email: user.email }).from(user).where(eq(user.id, coachId));
  const orgIds = u ? await orgIdsForEmail(db, u.email) : [];
  const rows = await db.select().from(customCoachingModels).where(orgIds.length ? or(eq(customCoachingModels.coachId, coachId), inArray(customCoachingModels.orgId, orgIds)) : eq(customCoachingModels.coachId, coachId));
  return [...COACHING_MODELS.map((m) => ({ ...m, custom: false, mine: false })), ...rows.map((r) => ({ ...asModel(r), custom: true, mine: r.coachId === coachId }))];
}

/** Resolves any model id, built-in or custom. Falls back to the four layers if it has been removed. */
export async function resolveModel(db: Db, modelId: string | null | undefined): Promise<CoachingModel> {
  if (modelId?.startsWith(CUSTOM_PREFIX)) {
    const [r] = await db.select().from(customCoachingModels).where(eq(customCoachingModels.id, modelId.slice(CUSTOM_PREFIX.length)));
    if (r) return asModel(r);
  }
  return COACHING_MODELS.find((m) => m.id === modelId) ?? COACHING_MODELS[0]!;
}

export async function lensForDb(db: Db, modelId: string | null | undefined, layer: Layer) {
  const m = await resolveModel(db, modelId);
  if (m.id === DEFAULT_MODEL) return null;
  return { model: m.name, stages: m.stages.filter((s) => s.layer === layer).map(({ label, purpose, prompts }) => ({ label, purpose, prompts })) };
}
