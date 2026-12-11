import Link from "next/link";
import Shell from "@/components/Shell";
import ReportExplorer from "@/components/ReportExplorer";
import { requireCoach } from "@/lib/auth/session";
import { MAPPABLE } from "@/lib/assessments/model-map";
import { catalogueItem } from "@/lib/assessments/catalogue";
import { COACHING_MODELS } from "@/lib/model/coaching-models";

export const metadata = { title: "Report template" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const { name } = await requireCoach();
  return (
    <Shell name={name}>
      <p className="note"><Link href="/assessments">Assessments</Link></p>
      <h1>Coaching report template</h1>
      <p className="lead">The same six sections for every assessment and every model: {MAPPABLE.length} assessments, {COACHING_MODELS.length} models. Change the model to see how the same results land differently, move the scores to see the report respond, and download any version as a PDF. This preview uses sample scores.</p>
      <ReportExplorer assessments={MAPPABLE.map((x) => ({ id: x.id, name: catalogueItem(x.id)!.name }))} />
    </Shell>
  );
}
