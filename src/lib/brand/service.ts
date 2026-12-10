import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coachProfiles } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import type { Actor } from "@/lib/security/access";

/** A fixed set of colours that read well with white text. Free hex codes are not accepted, so a brand can never make the app unreadable. */
export const BRAND_COLOURS = [
  { hex: "#00858f", name: "Teal" }, { hex: "#3b5bdb", name: "Indigo" }, { hex: "#7048e8", name: "Violet" }, { hex: "#c2255c", name: "Raspberry" },
  { hex: "#d9480f", name: "Burnt orange" }, { hex: "#2b8a3e", name: "Green" }, { hex: "#0b7285", name: "Deep cyan" }, { hex: "#495057", name: "Slate" },
] as const;

export type Brand = { name: string | null; colour: string | null; welcome: string | null };

/** The coach's own name for their practice, one colour and a short welcome line. Shown to coachees in their app only. */
export async function saveBrand(db: Db, actor: Actor, input: { name?: string; colour?: string; welcome?: string }) {
  const name = (input.name ?? "").trim().slice(0, 60) || null;
  const welcome = (input.welcome ?? "").trim().slice(0, 240) || null;
  const colour = BRAND_COLOURS.find((c) => c.hex === input.colour)?.hex ?? null;
  if (input.colour && !colour) throw new Error("Choose one of the listed colours");
  if (/<|>|https?:\/\//i.test(`${name ?? ""} ${welcome ?? ""}`)) throw new Error("Use plain text only, without links or markup");
  await db.update(coachProfiles).set({ brandName: name, brandColour: colour, brandWelcome: welcome }).where(eq(coachProfiles.userId, actor.userId));
  await audit(db, { actorId: actor.userId, action: "settings.brand", entity: "coach_profile", entityId: actor.userId });
}

export async function brandOf(db: Db, coachId: string): Promise<Brand> {
  const [p] = await db.select({ n: coachProfiles.brandName, c: coachProfiles.brandColour, w: coachProfiles.brandWelcome }).from(coachProfiles).where(eq(coachProfiles.userId, coachId)).limit(1);
  return { name: p?.n ?? null, colour: p?.c ?? null, welcome: p?.w ?? null };
}
