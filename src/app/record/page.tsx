import { and, eq, isNull, ne } from "drizzle-orm";
import Avatar from "@/components/Avatar";
import Shell from "@/components/Shell";
import { photoOf } from "@/lib/photo/service";
import { getCipher } from "@/lib/security/crypto";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachees } from "@/lib/db/schema";
import { quickRecordAction } from "@/app/actions/session";

export const metadata = { title: "Record a session" };
export const dynamic = "force-dynamic";

/** The red Record button lands here: pick who you are with, and the consent code appears for their phone. */
export default async function Page() {
  const { actor, name } = await requireCoach();
  const rows = await getDb().select().from(coachees).where(and(eq(coachees.coachId, actor.userId), isNull(coachees.deletedAt), ne(coachees.status, "example")));
  const [ex] = rows.length ? [] : await getDb().select({ id: coachees.id }).from(coachees).where(and(eq(coachees.coachId, actor.userId), isNull(coachees.deletedAt), eq(coachees.status, "example"))).limit(1);
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow">Record</span><h1>Who are you with?</h1>
        <p className="lead">Pick your coachee. The consent code appears at once for them to scan with their app. Recording starts only after they agree on their own phone.</p></div>
      {rows.length === 0 ? <div className="panel"><p>{ex ? "The example coachee cannot be recorded. Add a real coachee, then come back." : "Add a coachee first, then come back to record."}</p></div> : (
        <div className="stack">
          {rows.map((c) => (
            <form key={c.id} action={quickRecordAction.bind(null, c.id)}>
              <button className="panel recpick" type="submit"><Avatar photo={photoOf(getCipher(), c)} label={c.label} size={44} /><span>{c.label}</span><span className="recdot" aria-hidden="true" /></button>
            </form>
          ))}
        </div>
      )}
    </Shell>
  );
}
