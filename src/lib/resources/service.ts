import { and, desc, eq, inArray, isNull, notInArray, or } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/lib/db";
import { coachees, coachInsights, goals, resourceAudience, resources } from "@/lib/db/schema";
import { makeStructured, runAi } from "@/lib/ai/gateway";
import type { AiProvider } from "@/lib/ai/provider";
import { audit } from "@/lib/security/audit";
import type { Cipher } from "@/lib/security/crypto";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";
import { openAccess } from "@/lib/phase2/coachee-app";
import { cleanerFor } from "@/lib/watch/advice";

/**
 * Resource center. A coach saves links; the AI also searches the web for TED/TEDx talks, articles and videos that
 * match each coachee's growth themes. Nothing the AI finds reaches a coachee until the coach approves it.
 * The AI is given themes only (goal text with names removed, labels). It never receives a name or a transcript.
 */
type Deps = { db: Db; cipher: Cipher; providerOverride?: AiProvider };
export const KINDS = ["video", "article", "podcast", "tool", "other"] as const;
const SOCIAL = /(^|\.)(facebook|instagram|tiktok|x|twitter)\.com$/i;

export function cleanUrl(raw: string): string {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw new Error("That does not look like a web address. Paste the full link, starting with https://"); }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Only web links (https://) can be added");
  if (u.username || u.password) throw new Error("Remove the login details from that link");
  const host = u.hostname;
  if (host === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(host) || !host.includes(".")) throw new Error("That link points to a private address");
  u.hash = "";
  return u.toString();
}
const sameUrl = (a: string, b: string) => { try { const x = new URL(a), y = new URL(b); return x.hostname.replace(/^www\./, "") === y.hostname.replace(/^www\./, "") && x.pathname.replace(/\/$/, "") === y.pathname.replace(/\/$/, "") && x.searchParams.get("v") === y.searchParams.get("v"); } catch { return false; } };

export async function addResource(db: Db, actor: Actor, input: { title: string; url: string; kind: string; note?: string; topic?: string; source?: string }) {
  const title = input.title.trim();
  if (title.length < 2 || title.length > 160) throw new Error("Give the resource a short title");
  const url = cleanUrl(input.url);
  const kind = (KINDS as readonly string[]).includes(input.kind) ? input.kind : "article";
  let source = input.source?.trim() || null;
  if (!source) { try { source = new URL(url).hostname.replace(/^www\./, ""); } catch { /* keep null */ } }
  const [r] = await db.insert(resources).values({ coachId: actor.userId, title, url, kind, source, note: input.note?.trim().slice(0, 500) || null, topic: input.topic?.trim().slice(0, 80) || null, origin: "coach", audience: "draft" }).returning({ id: resources.id });
  await audit(db, { actorId: actor.userId, action: "resource.added", entity: "resource", entityId: r!.id });
  return r!.id;
}

async function own(db: Db, actor: Actor, id: string) {
  const [r] = await db.select().from(resources).where(and(eq(resources.id, id), eq(resources.coachId, actor.userId))).limit(1);
  if (!r) throw new Error("Resource not found");
  return r;
}

/** Share with every coachee of this coach (now and later), or with a chosen few. */
export async function shareResource(db: Db, actor: Actor, id: string, to: "all" | string[]) {
  const r = await own(db, actor, id);
  if (to === "all") {
    await db.update(resources).set({ audience: "all", archivedAt: null }).where(eq(resources.id, r.id));
  } else {
    if (!to.length) throw new Error("Choose at least one coachee");
    for (const cid of to) await requireOwnCoachee(db, actor, cid);
    await db.update(resources).set({ audience: "selected", archivedAt: null }).where(eq(resources.id, r.id));
    // Anyone it was shared with before but who is no longer ticked loses access.
    await db.update(resourceAudience).set({ state: "dismissed" }).where(and(eq(resourceAudience.resourceId, r.id), eq(resourceAudience.state, "shared"), notInArray(resourceAudience.coacheeId, to)));
    for (const cid of to) {
      await db.insert(resourceAudience).values({ resourceId: r.id, coacheeId: cid, state: "shared", sharedAt: new Date() })
        .onConflictDoUpdate({ target: [resourceAudience.resourceId, resourceAudience.coacheeId], set: { state: "shared", sharedAt: new Date() } });
    }
  }
  await audit(db, { actorId: actor.userId, action: "resource.shared", entity: "resource", entityId: r.id });
}

export async function archiveResource(db: Db, actor: Actor, id: string) {
  const r = await own(db, actor, id);
  await db.update(resources).set({ archivedAt: new Date() }).where(eq(resources.id, r.id));
}

/** Coach decision on an AI suggestion for one coachee. */
export async function decideSuggestion(db: Db, actor: Actor, audienceId: string, decision: "share" | "dismiss") {
  const [a] = await db.select().from(resourceAudience).where(eq(resourceAudience.id, audienceId)).limit(1);
  if (!a) throw new Error("Not found");
  const r = await own(db, actor, a.resourceId);
  await requireOwnCoachee(db, actor, a.coacheeId);
  if (decision === "share") {
    await db.update(resourceAudience).set({ state: "shared", sharedAt: new Date() }).where(eq(resourceAudience.id, a.id));
    if (r.audience === "suggested" || r.audience === "draft") await db.update(resources).set({ audience: "selected" }).where(eq(resources.id, r.id));
  } else await db.update(resourceAudience).set({ state: "dismissed" }).where(eq(resourceAudience.id, a.id));
  await audit(db, { actorId: actor.userId, action: `resource.suggestion_${decision}`, entity: "resource", entityId: r.id, coacheeId: a.coacheeId });
}

export async function listForCoach(db: Db, coachId: string) {
  const rs = await db.select().from(resources).where(and(eq(resources.coachId, coachId), isNull(resources.archivedAt))).orderBy(desc(resources.createdAt));
  const ids = rs.map((r) => r.id);
  const aud = ids.length ? await db.select().from(resourceAudience).where(inArray(resourceAudience.resourceId, ids)) : [];
  return rs.map((r) => ({ ...r, audienceRows: aud.filter((a) => a.resourceId === r.id) }));
}

/** What a coachee sees: resources for everyone, plus ones shared with them. Opening the list marks them seen. */
export async function resourcesForCoachee(db: Db, token: string) {
  const o = await openAccess(db, token);
  if (!o) return [];
  const mine = await db.select({ rid: resourceAudience.resourceId }).from(resourceAudience).where(and(eq(resourceAudience.coacheeId, o.coachee.id), eq(resourceAudience.state, "shared")));
  const ids = mine.map((m) => m.rid);
  const rows = await db.select().from(resources).where(and(eq(resources.coachId, o.coachee.coachId), isNull(resources.archivedAt),
    ids.length ? or(eq(resources.audience, "all"), inArray(resources.id, ids)) : eq(resources.audience, "all"))).orderBy(desc(resources.createdAt));
  return rows.map((r) => ({ id: r.id, title: r.title, url: r.url, kind: r.kind, source: r.source, note: r.note, topic: r.topic }));
}

const FIND = `You find learning resources for a coach to share with a coachee. <data> holds the coachee's development themes (no names).
Use web search to find up to 4 high-quality, free, publicly viewable resources: prefer TED or TEDx talks, well-known YouTube lectures, respected articles (HBR, McKinsey, university or research sites), and podcasts. Avoid paywalled pages, forums, social media posts and anything promotional.
Each must be a real page that your search returned. Short talks or reads under 30 minutes are best.
Return JSON only: {"items":[{"title":"as on the page","url":"exact page address","kind":"video|article|podcast|tool|other","source":"site name","why":"one sentence on how it helps with the theme (max 200 chars)","theme":"which theme it serves"}]}`;

/**
 * Find resources for one coachee's themes. Only links the search tool actually returned are kept, so the AI cannot
 * invent an address. Results become suggestions the coach must approve.
 */
export async function findForCoachee(deps: Deps, actor: Actor, coacheeId: string): Promise<number> {
  const { db, cipher } = deps;
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const { entities, clean } = await cleanerFor(deps, c.id);
  const [goal] = await db.select().from(goals).where(and(eq(goals.coacheeId, c.id), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  const [ins] = await db.select().from(coachInsights).where(and(eq(coachInsights.coacheeId, c.id), isNull(coachInsights.dismissedAt))).orderBy(desc(coachInsights.createdAt)).limit(1);
  const themes = [...(ins?.content.themes ?? [])];
  const goalText = goal ? clean(goal.text) : null;
  if (!goalText && !themes.length) throw new Error("Set a goal first, so the search has something to look for");
  const payload = makeStructured({ goal: goalText, themes, coachingType: c.coachingType ?? null }, entities);
  const { text, sources } = await runAi({ db, cipher, coachId: actor.userId, purpose: "resource_search", instruction: FIND, providerOverride: deps.providerOverride, maxTokens: 2500, search: true, check: (t) => { const a = t.indexOf("{"), b = t.lastIndexOf("}"); if (a < 0 || b < a) throw new Error("The search returned nothing usable. Try again."); } }, { class: "structured_labels", payload });
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("The search returned nothing usable. Try again.");
  const parsed = z.object({ items: z.array(z.object({ title: z.string().min(2).max(200), url: z.string(), kind: z.string().default("article"), source: z.string().max(80).optional(), why: z.string().max(300).optional(), theme: z.string().max(80).optional() })).max(6) }).safeParse(JSON.parse(text.slice(a, b + 1)));
  if (!parsed.success) throw new Error("The search returned the wrong shape. Try again.");
  const existing = await db.select().from(resources).where(eq(resources.coachId, actor.userId));
  let added = 0;
  for (const it of parsed.data.items) {
    let url: string;
    try { url = cleanUrl(it.url); } catch { continue; }
    if (SOCIAL.test(new URL(url).hostname)) continue;
    if (!sources.some((s) => sameUrl(s.url, url))) continue; // not in the search results: do not trust it
    let rid = existing.find((r) => sameUrl(r.url, url))?.id;
    if (!rid) {
      const kind = (KINDS as readonly string[]).includes(it.kind) ? it.kind : "article";
      const [r] = await db.insert(resources).values({ coachId: actor.userId, title: it.title.slice(0, 160), url, kind, source: it.source ?? new URL(url).hostname.replace(/^www\./, ""), note: it.why ?? null, topic: it.theme ?? themes[0] ?? null, origin: "ai", audience: "suggested" }).returning({ id: resources.id });
      rid = r!.id;
    }
    const ok = await db.insert(resourceAudience).values({ resourceId: rid, coacheeId: c.id, state: "suggested", reason: it.why ?? it.theme ?? null }).onConflictDoNothing().returning({ id: resourceAudience.id });
    if (ok.length) added++;
  }
  await audit(db, { actorId: actor.userId, action: "resource.searched", entity: "coachee", entityId: c.id, coacheeId: c.id });
  return added;
}

/** Weekly or on demand: one search per coachee that has a goal. Capped so a large caseload cannot run up a bill. */
export async function findForAll(deps: Deps, actor: Actor, cap = 5): Promise<{ coachees: number; added: number }> {
  const cs = await deps.db.select().from(coachees).where(and(eq(coachees.coachId, actor.userId), isNull(coachees.deletedAt)));
  let n = 0, added = 0;
  for (const c of cs.filter((x) => x.status !== "example")) {
    if (n >= cap) break;
    try { added += await findForCoachee(deps, actor, c.id); n++; } catch (e) { if (e instanceof Error && /credits|key|configured|suspended/i.test(e.message)) throw e; }
  }
  return { coachees: n, added };
}
