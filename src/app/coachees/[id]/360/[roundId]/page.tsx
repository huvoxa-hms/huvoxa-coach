import Link from "next/link";
import Shell from "@/components/Shell";
import PrintButton from "@/components/PrintButton";
import { RiskMatrix } from "@/components/charts";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getCipher } from "@/lib/security/crypto";
import { requireOwnCoachee } from "@/lib/security/access";
import { DERAILERS, GROUPS } from "@/lib/hds360/items";
import { roundReport } from "@/lib/hds360/service";
import { OTHERS_THRESHOLD, SELF_THRESHOLD, STATUS_LABEL, type Status } from "@/lib/hds360/score";

export const dynamic = "force-dynamic";
export const metadata = { title: "HDS 360 report" };

const PILL: Record<Status, string> = { blind: "bad", acknowledged: "warn", selfCritical: "", none: "ok" };
const ORDER: Status[] = ["blind", "acknowledged", "selfCritical", "none"];

export default async function Page({ params }: { params: Promise<{ id: string; roundId: string }> }) {
  const { id, roundId } = await params;
  const { actor, name } = await requireCoach();
  const db = getDb();
  const c = await requireOwnCoachee(db, actor, id);
  const rep = await roundReport(db, getCipher(), actor, id, roundId);
  const { result, hds, round } = rep;
  const rows = result.derailers;
  const ready = !!hds && result.enough;
  const flagged = rows.filter((r) => r.status && r.status !== "none").sort((a, b) => ORDER.indexOf(a.status!) - ORDER.indexOf(b.status!));
  const pts = rows.filter((r) => r.self != null && r.others != null).map((r) => ({ label: r.label, self: r.self!, others: r.others!, status: r.status! }));
  return (
    <Shell name={name}>
      <p className="note no-print"><Link href={`/coachees/${id}/360`}>HDS 360</Link></p>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div><p className="note" style={{ margin: 0 }}>HDS 360° Derailer Intelligence</p><h1 style={{ margin: 0 }}>{c.label}: {round.title}</h1></div>
        <PrintButton />
      </div>
      <p className="lead">Hogan Development Survey percentiles from the coachee&apos;s own report, set against what raters observe. Prepared for a qualified practitioner to debrief. Confidential.</p>

      {!hds ? <div className="alert bad">No Hogan HDS scores are imported for this coachee yet. Import them on the coachee page, then reopen this report.</div> : null}
      {!result.enough ? <div className="alert">Not enough responses to show any group yet. Submitted: {GROUPS.map((g) => `${result.counts[g.id].submitted} ${g.plural.toLowerCase()}`).join(", ")}.</div> : null}

      {ready ? (
        <>
          <div className="panel"><h2>Summary</h2>
            <div className="grid">
              {ORDER.map((s) => <div key={s} className="card"><span className={`pill ${PILL[s]}`}>{STATUS_LABEL[s]}</span><p style={{ fontSize: 28, margin: "6px 0 0" }}>{result.summary[s]}</p></div>)}
            </div>
            <p className="note">Rater groups shown: {GROUPS.filter((g) => result.counts[g.id].shown).map((g) => `${g.plural} (${result.counts[g.id].submitted})`).join(", ")}. Hidden for privacy: {GROUPS.filter((g) => !result.counts[g.id].shown).map((g) => g.plural).join(", ") || "none"}.</p>
          </div>

          <div className="panel"><h2>Self against observers</h2>
            <p className="note">Elevated is {SELF_THRESHOLD}th percentile or above for the self score, and {OTHERS_THRESHOLD} or above out of 5 for observers. The quadrant sets the classification.</p>
            <RiskMatrix points={pts} />
          </div>

          <div className="panel page-break"><h2>All 11 scales</h2>
            <table className="t"><thead><tr><th>Scale</th><th>Self (percentile)</th><th>Others (of 5)</th>{GROUPS.map((g) => <th key={g.id}>{g.label}</th>)}<th>Classification</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.scale}><td>{r.label}</td><td>{r.self ?? "n/a"}</td><td>{r.others ?? "n/a"}</td>{GROUPS.map((g) => <td key={g.id}>{r.groups[g.id] ?? "hidden"}</td>)}<td>{r.status ? <span className={`pill ${PILL[r.status]}`}>{STATUS_LABEL[r.status]}</span> : "n/a"}</td></tr>)}</tbody></table>
          </div>

          {flagged.map((r) => {
            const d = DERAILERS.find((x) => x.scale === r.scale)!;
            const st = r.status!;
            return (
              <div key={r.scale} className="panel page-break">
                <div className="row" style={{ justifyContent: "space-between" }}><h2 style={{ margin: 0 }}>{r.label}</h2><span className={`pill ${PILL[st]}`}>{STATUS_LABEL[st]}</span></div>
                <p className="note">{d.theme}. Self {r.self}th percentile. Others {r.others} of 5.{GROUPS.filter((g) => r.groups[g.id] != null).map((g) => ` ${g.label} ${r.groups[g.id]}.`).join("")}</p>
                <h3>What this may mean</h3><p>{d.insight[st]}</p>
                {st === "selfCritical" ? <p className="note">Exploratory, not a crisis priority.</p> : null}
                <h3>Development plan</h3><p className="note">{d.timeframe}</p>
                <ol>{d.actions.map((a) => <li key={a} style={{ margin: "4px 0" }}>{a}</li>)}</ol>
                <h3>Signs of progress</h3><ul>{d.indicators.map((a) => <li key={a}>{a}</li>)}</ul>
              </div>
            );
          })}
          <div className="panel"><h2>Method</h2>
            <p>Self layer: the coachee&apos;s Hogan Development Survey percentiles, taken from their own Hogan report. This tool does not reproduce the HDS. Observer layer: five business-language statements for each of the 11 scales, rated Never to Almost always; scale names are never shown to raters. Group means are only shown when a group has enough raters. Classification is by fixed rule, not by AI. Deliver in a structured debrief; individual rater responses are not available and are never attributed.</p>
          </div>
        </>
      ) : null}
    </Shell>
  );
}
