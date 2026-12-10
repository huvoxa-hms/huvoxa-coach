"use client";
import { useActionState } from "react";
import { readPdfAction, confirmPdfImportAction, type PdfRead } from "@/app/actions/coachee";

/** Import percentile scores from a report PDF: read it, show the numbers, the coach checks them, then saves. The PDF is not kept. */
export function PdfImport({ coacheeId, assessments, allLicensed }: { coacheeId: string; assessments: { id: string; name: string }[]; allLicensed: boolean }) {
  const [state, act, pending] = useActionState<PdfRead, FormData>(readPdfAction, {});
  return (
    <div style={{ marginTop: 12 }}>
      <form action={act} encType="multipart/form-data">
        <label className="f" htmlFor="pdf-assessment">Assessment</label>
        <select id="pdf-assessment" name="assessment">{assessments.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        <label className="f" htmlFor="pdf-file">Report (PDF)</label>
        <input id="pdf-file" name="file" type="file" accept="application/pdf,.pdf" required />
        <p className="note">The report is read on the server, the numbers are taken out, and the PDF is thrown away. You check every number before anything is saved.</p>
        <div className="row"><button className="btn" disabled={pending}>{pending ? "Reading…" : "Read the PDF"}</button></div>
      </form>
      {state.error ? <div className="alert bad" role="alert" style={{ marginTop: 12 }}>{state.error}</div> : null}
      {state.rows ? (
        <form action={confirmPdfImportAction.bind(null, coacheeId)} style={{ marginTop: 12 }}>
          <input type="hidden" name="assessment" value={state.assessmentId} />
          <div className="alert" style={{ marginBottom: 8 }}>Found {state.found} of {state.total} scores. Compare with the report, fix anything wrong and fill any blanks.</div>
          <table className="t"><tbody>
            {state.rows.map((r) => (
              <tr key={r.id}><td>{r.name}</td><td><input name={`s_${r.id}`} type="number" min={0} max={100} step={1} defaultValue={r.value ?? ""} aria-label={`${r.name} percentile`} style={{ width: 90 }} />{r.value == null ? <span className="pill warn"> not found</span> : null}</td></tr>
            ))}
          </tbody></table>
          <label className="f"><input type="checkbox" name="licence" /> I hold the licence or certification to use this assessment{allLicensed ? " (already confirmed)" : ""}.</label>
          <div className="row" style={{ marginTop: 12 }}><button className="btn">Save these scores</button></div>
        </form>
      ) : null}
    </div>
  );
}
