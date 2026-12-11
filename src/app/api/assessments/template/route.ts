import { requireCoach } from "@/lib/auth/session";
import { buildCoachingReport } from "@/lib/assessments/report-template";
import { buildReportPdf } from "@/lib/assessments/report-pdf";

export const dynamic = "force-dynamic";

/** PDF of the report template for one assessment and model. Scores come as ?s=Scale:value,Scale:value (sample scores otherwise). */
export async function GET(req: Request) {
  try {
    await requireCoach();
    const u = new URL(req.url);
    const scores: Record<string, number> = {};
    for (const part of (u.searchParams.get("s") ?? "").split(",")) {
      const i = part.lastIndexOf(":");
      const v = Number(part.slice(i + 1));
      if (i > 0 && Number.isFinite(v)) scores[part.slice(0, i)] = v;
    }
    const report = buildCoachingReport({ assessmentId: u.searchParams.get("a") ?? "", modelId: u.searchParams.get("m"), coachee: u.searchParams.get("c") || "Sample coachee", scores });
    const pdf = await buildReportPdf(report);
    const name = `${report.assessment.id}-${report.model.id}-report.pdf`;
    return new Response(Buffer.from(pdf), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${name}"` } });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 400 });
  }
}
