import { desc, eq } from "drizzle-orm";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachProfiles, creditLedger } from "@/lib/db/schema";
import { formatMoney, packs } from "@/lib/billing/packs";
import { buyCreditsAction } from "@/app/actions/phase2";

export const metadata = { title: "Credits" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; paid?: string; cancelled?: string }> }) {
  const { actor, name } = await requireCoach();
  const { error, paid, cancelled } = await searchParams;
  const db = getDb();
  const [p] = await db.select().from(coachProfiles).where(eq(coachProfiles.userId, actor.userId)).limit(1);
  const history = await db.select().from(creditLedger).where(eq(creditLedger.coachId, actor.userId)).orderBy(desc(creditLedger.createdAt)).limit(20);
  return (
    <Shell name={name}>
      <h1>Credits</h1>
      <p className="lead">Credits pay for AI analysis when you use the managed option. Balance: <b>{p?.creditsBalance ?? 0}</b>.{p?.aiMode === "byok" ? " You use your own key, so you do not need credits." : ""}</p>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {paid && paid !== "0" ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Payment received. {paid} credits added.</div> : null}
      {paid === "0" ? <div className="alert">That payment was already added.</div> : null}
      {cancelled ? <div className="alert">Payment cancelled. Nothing was charged.</div> : null}
      <div className="grid">
        {packs().map((k) => (
          <div key={k.id} className="panel"><h2>{k.label}</h2><p className="lead">{formatMoney(k.amountMinor)}</p>
            <form action={buyCreditsAction.bind(null, k.id)}><button className="btn">Pay with PayPal</button></form></div>
        ))}
      </div>
      <div className="panel"><h2>History</h2>
        {history.length === 0 ? <p className="note">Nothing yet.</p> : <table className="t"><tbody>{history.map((h) => <tr key={h.id}><td>{h.createdAt.toLocaleDateString("en-GB")}</td><td>{h.reason}</td><td><b>{h.delta > 0 ? "+" : ""}{h.delta}</b></td></tr>)}</tbody></table>}
      </div>
    </Shell>
  );
}
