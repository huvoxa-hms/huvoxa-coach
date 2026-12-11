import Link from "next/link";
import Shell from "@/components/Shell";
import CoachingReportView from "@/components/CoachingReportView";
import { requireCoach } from "@/lib/auth/session";
import { MAPPABLE } from "@/lib/assessments/model-map";
import { catalogueItem } from "@/lib/assessments/catalogue";
import { COACHING_MODELS } from "@/lib/model/coaching-models";
import { buildCoachingReport, exampleScores } from "@/lib/assessments/report-template";

export const metadata = { title: "Report template" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ a?: string; m?: string }> }) {
  const { name } = await requireCoach();
  const sp = await searchParams;
  const a = MAPPABLE.find((x) => x.id === sp.a)?.id ?? MAPPABLE[0]!.id;
  const m = COACHING_MODELS.find((x) => x.id === sp.m)?.id ?? "huvoxa";
  const report = buildCoachingReport({ assessmentId: a, modelId: m, coachee: "Sample coachee", scores: exampleScores(a) });
  return (
    <Shell name={name}>
      <p className="note"><Link href="/assessments">Assessments</Link></p>
      <h1>Coaching report template</h1>
      <p className="lead">The same six sections for every assessment and every model: {MAPPABLE.length} assessments, {COACHING_MODELS.length} models. This preview uses the catalogue&apos;s sample scores.</p>
      <div className="panel">
        <form method="get" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <label>Assessment <select name="a" defaultValue={a}>{MAPPABLE.map((x) => <option key={x.id} value={x.id}>{catalogueItem(x.id)!.name}</option>)}</select></label>
          <label>Model <select name="m" defaultValue={m}>{COACHING_MODELS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <button type="submit">Show</button>
        </form>
      </div>
      <CoachingReportView report={report} />
    </Shell>
  );
}
