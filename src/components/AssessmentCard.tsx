import ExampleOutcome from "./ExampleOutcome";
import type { CatalogueItem } from "@/lib/assessments/catalogue";

const KIND: Record<CatalogueItem["kind"], string> = { questionnaire: "Coachee answers in app", assessment: "Upload the report", "360": "Raters answer" };

/** One tool as an expandable card. Closed: what it is. Open: what you get, an example result, how to use it, and the action. */
export default function AssessmentCard({ item, children, defaultOpen }: { item: CatalogueItem; children?: React.ReactNode; defaultOpen?: boolean }) {
  return (
    <details className="acard" style={{ ["--tint" as string]: item.tint }} open={defaultOpen}>
      <summary>
        <span className="aband" aria-hidden="true"><span className="aglyph">{item.name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase()}</span></span>
        <span className="abody">
          <span className="eyebrow" style={{ margin: 0 }}>{item.category}</span>
          <strong>{item.name}</strong>
          <span className="note">{item.blurb}</span>
          <span className="achips"><span className="chip">{KIND[item.kind]}</span><span className="chip">{item.by}</span></span>
        </span>
        <span className="achev" aria-hidden="true">⌄</span>
      </summary>
      <div className="adetail">
        <dl className="adl">
          <div><dt className="eyebrow">What it measures</dt><dd>{item.measures}</dd></div>
          <div><dt className="eyebrow">How it works</dt><dd>{item.format}</dd></div>
          <div><dt className="eyebrow">When to use it</dt><dd>{item.use}</dd></div>
        </dl>
        <ExampleOutcome ex={item.example} />
        {children ? <div className="aaction">{children}</div> : null}
      </div>
    </details>
  );
}
