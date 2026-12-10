"use client";
import { useState } from "react";
import type { CatalogueItem } from "@/lib/assessments/catalogue";
import ExampleChart from "./Charts";

/** Pick an instrument, see what the coach sees. All results are invented sample data. */
export default function LibraryShowcase({ items }: { items: CatalogueItem[] }) {
  const [i, setI] = useState(0);
  const it = items[i]!;
  return (
    <div className="mk-show">
      <div className="mk-show-tabs" role="tablist" aria-label="Questionnaires">
        {items.map((x, k) => <button key={x.id} role="tab" aria-selected={k === i} className={k === i ? "on" : ""} onClick={() => setI(k)} style={k === i ? { borderColor: x.tint, color: "#fff", background: `${x.tint}22` } : undefined}>{x.name}</button>)}
      </div>
      <div className="mk-show-body" key={it.id}>
        <div>
          <span className="mk-eyebrow" style={{ color: it.tint }}>{it.category}</span>
          <h3 style={{ fontSize: 28, margin: "6px 0 8px" }}>{it.blurb}</h3>
          <p style={{ margin: "0 0 12px" }}>{it.measures}</p>
          <div className="mk-read"><b>What the coach reads</b><p>{it.example.reading}</p></div>
          <div className="mk-read"><b>Questions it opens up</b><ul>{it.example.ask.slice(0, 2).map((q) => <li key={q}>{q}</li>)}</ul></div>
          <p style={{ fontSize: 13.5, marginTop: 10 }}>{it.format}</p>
        </div>
        <div className="mk-show-chart"><ExampleChart ex={it.example} tint={it.tint} /><span className="mk-sample">Sample results</span></div>
      </div>
    </div>
  );
}
