import Link from "next/link";
import Shell from "@/components/Shell";
import ReportStory from "@/components/ReportStory";
import { requireCoach } from "@/lib/auth/session";
import { MAPPABLE } from "@/lib/assessments/model-map";
import { catalogueItem } from "@/lib/assessments/catalogue";

export const metadata = { title: "Results walkthrough" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const { name } = await requireCoach();
  return (
    <Shell name={name}>
      <div className="sub-nav" role="tablist" aria-label="Assessments"><Link href="/assessments" className="sub-t">Assessments</Link><Link href="/assessments/template" className="sub-t on">Report templates</Link></div>
      <h1>Walk through the results</h1>
      <p className="lead">A guided story for the coach and coachee: see the picture, notice what stands out, explore one scale and what moving it could change, then choose what to try. Sample scores for now: open the arrows to see the subscales, and pick an example job level.</p>
      <ReportStory assessments={MAPPABLE.map((x) => ({ id: x.id, name: catalogueItem(x.id)!.name }))} />
    </Shell>
  );
}
