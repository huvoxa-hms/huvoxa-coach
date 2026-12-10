"use client";
import { useActionState, useState } from "react";
import { readPdfAction, confirmPdfImportAction, type PdfRead } from "@/app/actions/coachee";

const LABELS = ["Before coaching", "Mid-point", "After coaching", "Six-month follow-up"];

/**
 * Add a result for one assessment: upload the report PDF (read in memory, then thrown away) or type the scores.
 * The coach checks every number before anything is saved. Each save is a new round, so a tool can be used again and again.
 */
export function PdfImport({ coacheeId, assessmentId, scales, min = 0, max = 100 }: { coacheeId: string; assessmentId: string; scales: { id: string; name: string }[]; min?: number; max?: number }) {
  const [state, act, pending] = useActionState<PdfRead, FormData>(readPdfAction, {});
  const [manual, setManual] = useState(false);
  const rows = manual ? scales.map((s) => ({ id: s.id, name: s.name, value: null as number | null })) : state.rows;
  return (
    <div>
      <form action={act} encType="multipart/form-data" className="row" style={{ alignItems: "end" }}>
        <input type="hidden" name="assessment" value={assessmentId} />
        <div><label className="f" htmlFor={`pdf-${assessmentId}`}>Report (PDF)</label><input id={`pdf-${assessmentId}`} name="file" type="file" accept="application/pdf,.pdf" required /></div>
        <button className="btn" disabled={pending}>{pending ? "Reading…" : "Read the report"}</button>
        <button className="btn ghost" type="button" onClick={() => setManual(true)}>Type the scores instead</button>
      </form>
      <p className="note">The report is read on the server, the numbers are taken out, and the PDF is thrown away. You check every number before saving.</p>
      {state.error && !manual ? <div className="alert bad" role="alert">{state.error}</div> : null}
      {rows ? (
        <form action={confirmPdfImportAction.bind(null, coacheeId)} style={{ marginTop: 12 }}>
          <input type="hidden" name="assessment" value={assessmentId} />
          {!manual ? <div className="alert" style={{ marginBottom: 8 }}>Found {state.found} of {state.total} scores. Compare with the report, fix anything wrong and fill any blanks.</div> : null}
          <label className="f" htmlFor={`lab-${assessmentId}`}>Which round is this?</label>
          <input id={`lab-${assessmentId}`} name="label" list={`labs-${assessmentId}`} defaultValue="Before coaching" style={{ maxWidth: 320 }} />
          <datalist id={`labs-${assessmentId}`}>{LABELS.map((l) => <option key={l} value={l} />)}</datalist>
          <table className="t"><tbody>
            {rows.map((r) => (
              <tr key={r.id}><td>{r.name}</td><td><input name={`s_${r.id}`} type="number" min={min} max={max} step={1} defaultValue={r.value ?? ""} aria-label={`${r.name} score`} style={{ width: 90 }} />{r.value == null && !manual ? <span className="pill warn"> not found</span> : null}</td></tr>
            ))}
          </tbody></table>
          <div className="row" style={{ marginTop: 12 }}><button className="btn">Save this result</button></div>
        </form>
      ) : null}
    </div>
  );
}
