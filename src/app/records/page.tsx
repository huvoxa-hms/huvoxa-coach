import Link from "next/link";
import { and, eq, isNull, ne } from "drizzle-orm";
import Avatar from "@/components/Avatar";
import Shell from "@/components/Shell";
import { photoOf } from "@/lib/photo/service";
import { getCipher } from "@/lib/security/crypto";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachees } from "@/lib/db/schema";

export const metadata = { title: "Coachee records" };
export const dynamic = "force-dynamic";

/** Pick a coachee to open their full record (timeline of sessions, results, notes). Rarely needed, so it lives under Account. */
export default async function Page() {
  const { actor, name } = await requireCoach();
  const rows = await getDb().select().from(coachees).where(and(eq(coachees.coachId, actor.userId), isNull(coachees.deletedAt), ne(coachees.status, "example")));
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow">Account</span><h1>Coachee records</h1>
        <p className="lead">The full history of one coachee: sessions, results, notes and commitments. Pick a name.</p></div>
      {rows.length === 0 ? <div className="panel"><p>No coachees yet.</p></div> : (
        <div className="stack">{rows.map((c) => (
          <Link key={c.id} href={`/coachees/${c.id}?tab=record`} className="panel recpick" style={{ textDecoration: "none", color: "inherit" }}>
            <Avatar photo={photoOf(getCipher(), c)} label={c.label} size={44} /><span>{c.label}</span><span aria-hidden="true">›</span>
          </Link>))}</div>
      )}
    </Shell>
  );
}
