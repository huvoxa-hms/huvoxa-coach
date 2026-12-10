import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coachProfiles } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import type { Actor } from "@/lib/security/access";
import type { Cipher } from "@/lib/security/crypto";

/** A fixed set of colours that read well with white text. Free hex codes are not accepted, so a brand can never make the app unreadable. */
export const BRAND_COLOURS = [
  { hex: "#00858f", name: "Teal" }, { hex: "#3b5bdb", name: "Indigo" }, { hex: "#7048e8", name: "Violet" }, { hex: "#c2255c", name: "Raspberry" },
  { hex: "#d9480f", name: "Burnt orange" }, { hex: "#2b8a3e", name: "Green" }, { hex: "#0b7285", name: "Deep cyan" }, { hex: "#495057", name: "Slate" },
] as const;

export type Brand = { name: string | null; colour: string | null; welcome: string | null; logo: string | null };

const LOGO_OK = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;
const LOGO_MAX = 150_000; // characters; the browser shrinks the picture first. SVG is refused on purpose, as it can carry scripts.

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

export async function setLogo(db: Db, cipher: Cipher, actor: Actor, dataUrl: string | null) {
  if (dataUrl !== null && (!LOGO_OK.test(dataUrl) || dataUrl.length > LOGO_MAX)) throw new Error("That logo could not be used. Choose a PNG or JPEG picture.");
  await db.update(coachProfiles).set({ brandLogoEnc: dataUrl ? cipher.encrypt(dataUrl) : null }).where(eq(coachProfiles.userId, actor.userId));
  await audit(db, { actorId: actor.userId, action: dataUrl ? "settings.logo_set" : "settings.logo_removed", entity: "coach_profile", entityId: actor.userId });
}

export async function brandOf(db: Db, coachId: string, cipher?: Cipher): Promise<Brand> {
  const [p] = await db.select({ n: coachProfiles.brandName, c: coachProfiles.brandColour, w: coachProfiles.brandWelcome, l: coachProfiles.brandLogoEnc }).from(coachProfiles).where(eq(coachProfiles.userId, coachId)).limit(1);
  let logo: string | null = null;
  if (p?.l && cipher) { try { logo = cipher.decrypt(p.l); } catch { logo = null; } }
  return { name: p?.n ?? null, colour: p?.c ?? null, welcome: p?.w ?? null, logo };
}
