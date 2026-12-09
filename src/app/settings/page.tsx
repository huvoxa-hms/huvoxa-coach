import { eq } from "drizzle-orm";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachProfiles } from "@/lib/db/schema";
import { DEFAULT_MODEL, SUPPORTED_MODELS } from "@/lib/ai/models";
import { PROVIDER_CHECKLIST, providerStatus } from "@/lib/ai/provider-terms";
import { isAdminEmail } from "@/lib/admin/admin";
import { hasLicence } from "@/lib/assessments/import";
import { listAssessments } from "@/lib/assessments/registry";
import { confirmLicenceAction, saveAiSettings } from "@/app/actions/settings";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const { actor, name, email } = await requireCoach();
  const { error, saved } = await searchParams;
  const db = getDb();
  const [p] = await db.select().from(coachProfiles).where(eq(coachProfiles.userId, actor.userId)).limit(1);
  const licences = await Promise.all(listAssessments().map(async (a) => ({ a, ok: await hasLicence(db, actor.userId, a.id) })));
  const status = p ? providerStatus(p) : { ok: true, warnings: [] as string[] };
  return (
    <Shell name={name}>
      <h1>Settings</h1>
      {isAdminEmail(email) ? <p className="note"><a href="/admin">Administration</a></p> : null}
      {error ? <div className="alert bad" role="alert" style={{ marginTop: 12 }}>{error}</div> : null}
      {saved ? <div className="alert" style={{ marginTop: 12, background: "var(--ok-bg)", color: "var(--ok)" }}>Saved.</div> : null}

      <div className="panel" style={{ marginTop: 16 }}>
        <h2>AI engine</h2>
        <p className="lead">Every request goes through the app&apos;s own protection and instructions, whichever option you choose.</p>
        <form action={saveAiSettings}>
          <label className="f" htmlFor="mode">Option</label>
          <select id="mode" name="mode" defaultValue={p?.aiMode ?? "managed"}>
            <option value="managed">Managed credits (the app uses its own AI connection)</option>
            <option value="byok">Bring your own key (you pay your provider directly)</option>
          </select>
          <label className="f" htmlFor="model">Model</label>
          <select id="model" name="model" defaultValue={p?.aiModel ?? DEFAULT_MODEL}>{SUPPORTED_MODELS.map((m) => <option key={m} value={m}>{m}</option>)}</select>
          <label className="f" htmlFor="apiKey">Your API key {p?.aiKeyLast4 ? <span className="note">(saved, ends in {p.aiKeyLast4})</span> : null}</label>
          <input id="apiKey" name="apiKey" type="password" autoComplete="off" placeholder="Leave empty to keep the saved key" />
          <div className="card" style={{ marginTop: 12 }}>
            <h3>If you use your own key, confirm these</h3>
            <p className="note">The app cannot see your provider account, so you confirm each point. The date is recorded.</p>
            <ul className="clean">{PROVIDER_CHECKLIST.map((c) => <li key={c}>{c}</li>)}</ul>
            <label className="f"><input type="checkbox" name="terms" defaultChecked={!!p?.aiTermsConfirmedAt} /> I confirm all of the above{p?.aiTermsConfirmedAt ? <span className="note"> (confirmed {p.aiTermsConfirmedAt.toLocaleDateString("en-GB")})</span> : null}</label>
          </div>
          {!status.ok ? <div className="alert" role="alert" style={{ marginTop: 12 }}>{status.warnings.join(" ")}</div> : null}
          <p className="note">This must be a developer API key. A normal chat login cannot be used. The key is stored encrypted and never shown in full again.</p>
          <div className="row" style={{ marginTop: 12 }}><button className="btn">Save</button><span className="note">Credits: {p?.creditsBalance ?? 0} <a href="/billing">Buy credits</a></span></div>
        </form>
      </div>

      <div className="panel">
        <h2>Assessment licences</h2>
        <p className="lead">The app never supplies assessments. Confirm each one you are licensed or certified to use. Without it you have no access to that assessment&apos;s data.</p>
        <table className="t"><tbody>
          {licences.map(({ a, ok }) => (
            <tr key={a.id}><td>{a.name}</td><td>{ok ? <span className="pill ok">Confirmed</span> : (
              <form action={confirmLicenceAction} className="row">
                <input type="hidden" name="assessment" value={a.id} />
                <label><input type="checkbox" name="licence" /> I hold the licence</label>
                <button className="btn ghost">Confirm</button>
              </form>
            )}</td></tr>
          ))}
        </tbody></table>
      </div>

      <div className="panel">
        <h2>Standards you follow</h2>
        <p style={{ margin: 0 }}>{(p?.standards ?? ["ICF"]).join(", ")}{p?.hpcsaRegistered ? " (HPCSA registered)" : ""}</p>
      </div>
    </Shell>
  );
}
