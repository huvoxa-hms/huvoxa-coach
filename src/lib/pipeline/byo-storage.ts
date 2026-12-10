import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { storageConnections, user } from "@/lib/db/schema";
import type { Cipher } from "@/lib/security/crypto";
import { orgIdsForEmail, orgsForEmail } from "@/lib/team/service";
import { audit } from "@/lib/security/audit";
import { R2Storage, type AudioStorage } from "./storage";

/**
 * Bring-your-own audio storage. Routing works through the object key: a key that starts with "c-<connectionId>/" lives in
 * that connection's bucket, any other key lives in the platform bucket. Because the route is part of the key, a recording
 * is always deleted from the bucket it was written to, even if the coach later changes or removes their connection.
 */
const KEY_ROUTE = /^c-([A-Za-z0-9-]+)\//;

const PRIVATE_V4 = [/^10\./, /^127\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./, /^0\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./];
const isPrivateIp = (ip: string) => ip.includes(":") ? /^(::1|fc|fd|fe80|::ffff:(10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01]))\.)/i.test(ip) || ip === "::" : PRIVATE_V4.some((r) => r.test(ip));

/** The server will connect to this address, so only public https endpoints are accepted. */
export async function checkEndpoint(endpoint: string): Promise<string> {
  let u: URL;
  try { u = new URL(endpoint.trim()); } catch { throw new Error("The endpoint must be a web address such as https://abc123.r2.cloudflarestorage.com"); }
  if (u.protocol !== "https:") throw new Error("The endpoint must start with https://");
  if (u.username || u.password) throw new Error("Do not put a username or password in the endpoint");
  const host = u.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("That address is not a public storage service");
  const addrs = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => { throw new Error("That address could not be found"); })).map((a) => a.address);
  if (!addrs.length || addrs.some(isPrivateIp)) throw new Error("That address is not a public storage service");
  return `${u.protocol}//${u.host}`;
}

type Conn = typeof storageConnections.$inferSelect;

function clientFor(c: Conn, cipher: Cipher) {
  return new R2Storage(c.bucket, "", cipher.decrypt(c.accessKeyEnc), cipher.decrypt(c.secretEnc), { endpoint: c.endpoint, region: c.region });
}

/** Puts, reads and deletes a one-byte file, so a bad key or a missing permission shows up now and not during a session. */
export async function verifyConnection(storage: AudioStorage) {
  const key = `healthcheck/${Date.now()}`;
  await storage.put(key, new Uint8Array([1]), "application/octet-stream");
  if (!(await storage.exists(key))) throw new Error("The test file was written but could not be read back");
  await storage.delete(key);
  if (await storage.exists(key)) throw new Error("The test file could not be deleted. The key needs permission to delete objects");
}

export async function saveConnection(db: Db, cipher: Cipher, coachId: string, input: { endpoint: string; region: string; bucket: string; accessKey: string; secret: string; orgId: string | null }) {
  const endpoint = await checkEndpoint(input.endpoint);
  const bucket = input.bucket.trim();
  if (!/^[a-z0-9][a-z0-9.\-]{1,61}[a-z0-9]$/.test(bucket)) throw new Error("Enter the bucket name exactly as it appears in your storage account");
  if (!input.accessKey.trim() || !input.secret.trim()) throw new Error("Enter both the access key and the secret");
  if (input.orgId) {
    const [me] = await db.select({ email: user.email }).from(user).where(eq(user.id, coachId));
    if (!me || !(await orgsForEmail(db, me.email)).some((o) => o.id === input.orgId && o.isOwner)) throw new Error("Only the team owner can set the team's storage");
  }
  const draft = { endpoint, region: input.region.trim() || "auto", bucket, accessKeyEnc: cipher.encrypt(input.accessKey.trim()), secretEnc: cipher.encrypt(input.secret.trim()) } as Conn;
  try { await verifyConnection(clientFor(draft, cipher)); }
  catch (e) { throw new Error(`The connection test failed: ${(e as Error).message}`); }
  // One active connection per owner (coach or team): the new one replaces the old for new recordings. Old recordings still delete from where they were written.
  await db.update(storageConnections).set({ removedAt: new Date() }).where(and(isNull(storageConnections.removedAt), input.orgId ? eq(storageConnections.orgId, input.orgId) : and(eq(storageConnections.coachId, coachId), isNull(storageConnections.orgId))));
  const [row] = await db.insert(storageConnections).values({ ...draft, coachId, orgId: input.orgId, verifiedAt: new Date() }).returning();
  await audit(db, { actorId: coachId, action: "storage.connected", entity: "storage_connection", entityId: row!.id, meta: { team: !!input.orgId } });
  return row!.id;
}

export async function removeConnection(db: Db, coachId: string, id: string) {
  const [c] = await db.select().from(storageConnections).where(eq(storageConnections.id, id));
  if (!c || c.removedAt) return;
  if (c.orgId) {
    const [me] = await db.select({ email: user.email }).from(user).where(eq(user.id, coachId));
    if (!me || !(await orgsForEmail(db, me.email)).some((o) => o.id === c.orgId && o.isOwner)) throw new Error("Only the team owner can remove the team's storage");
  } else if (c.coachId !== coachId) throw new Error("Not your connection");
  await db.update(storageConnections).set({ removedAt: new Date() }).where(eq(storageConnections.id, id));
  await audit(db, { actorId: coachId, action: "storage.removed", entity: "storage_connection", entityId: id });
}

/** What the coach sees: their own connection and their team's. Never the keys. */
export async function connectionsFor(db: Db, coachId: string) {
  const [u] = await db.select({ email: user.email }).from(user).where(eq(user.id, coachId));
  const orgIds = u ? await orgIdsForEmail(db, u.email) : [];
  const rows = await db.select().from(storageConnections).where(isNull(storageConnections.removedAt)).orderBy(desc(storageConnections.createdAt));
  const strip = (c: Conn) => ({ id: c.id, endpoint: c.endpoint, bucket: c.bucket, region: c.region, verifiedAt: c.verifiedAt, orgId: c.orgId });
  return {
    own: rows.filter((c) => !c.orgId && c.coachId === coachId).map(strip)[0] ?? null,
    team: rows.filter((c) => c.orgId && orgIds.includes(c.orgId)).map(strip)[0] ?? null,
  };
}

async function activeFor(db: Db, coachId: string): Promise<Conn | null> {
  const [u] = await db.select({ email: user.email }).from(user).where(eq(user.id, coachId));
  const orgIds = u ? await orgIdsForEmail(db, u.email) : [];
  const rows = await db.select().from(storageConnections).where(isNull(storageConnections.removedAt)).orderBy(desc(storageConnections.createdAt));
  return rows.find((c) => !c.orgId && c.coachId === coachId) ?? rows.find((c) => c.orgId && orgIds.includes(c.orgId)) ?? null;
}

export const getStorage = (db: Db, cipher: Cipher): AudioStorage => new RoutedStorage(db, cipher, () => R2Storage.fromEnv());

/** Sends each object to the bucket its key names. Falls back to the platform bucket when no connection is used. */
export class RoutedStorage implements AudioStorage {
  constructor(private db: Db, private cipher: Cipher, private fallback: () => AudioStorage) {}
  async prefixFor(coachId: string) {
    const c = await activeFor(this.db, coachId);
    return c ? `c-${c.id}/` : "";
  }
  private async route(key: string): Promise<{ s: AudioStorage; k: string }> {
    const m = KEY_ROUTE.exec(key);
    if (!m) return { s: this.fallback(), k: key };
    const [c] = await this.db.select().from(storageConnections).where(eq(storageConnections.id, m[1]!));
    if (!c) throw new Error("The storage connection for this recording no longer exists");
    return { s: clientFor(c, this.cipher), k: key.slice(m[0].length) };
  }
  async presignUpload(key: string, ct: string, exp?: number) { const r = await this.route(key); return r.s.presignUpload(r.k, ct, exp); }
  async presignDownload(key: string, exp?: number) { const r = await this.route(key); return r.s.presignDownload(r.k, exp); }
  async put(key: string, bytes: Uint8Array, ct: string) { const r = await this.route(key); return r.s.put(r.k, bytes, ct); }
  async delete(key: string) { const r = await this.route(key); return r.s.delete(r.k); }
  async exists(key: string) { const r = await this.route(key); return r.s.exists(r.k); }
}

