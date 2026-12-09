import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { requireOwnCoachee } from "@/lib/security/access";
import { qrArtSvg, qrMatrix } from "@/lib/qr/art";
import PairScreen from "@/components/PairScreen";
import { redirect } from "next/navigation";

export const metadata = { title: "Pair coachee", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** In-person pairing. The QR opens the coachee's consent page on their own phone; this screen shows the live result. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ i?: string; t?: string }> }) {
  const { id } = await params;
  const { i, t } = await searchParams;
  const { actor } = await requireCoach();
  await requireOwnCoachee(getDb(), actor, id);
  if (!i || !t) redirect(`/coachees/${id}`);
  const link = `${process.env.APP_URL ?? ""}/consent/${t}`;
  const m = qrMatrix(link);
  return <PairScreen svg={qrArtSvg(link, { id: "pq" })} bits={m.bits} n={m.n} inviteId={i} link={link} back={`/coachees/${id}`} />;
}
