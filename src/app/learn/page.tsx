import { existsSync } from "node:fs";
import { join } from "node:path";
import Shell from "@/components/Shell";
import LearnHub from "@/components/LearnHub";
import { requireCoach } from "@/lib/auth/session";
import { COACH_MODULES, COACH_FAQ, COACH_SCRIPT } from "@/lib/learn/content";

export const metadata = { title: "Learn the app" };

/** Coach training: overview video (shown once the file is uploaded), search, and short interactive topics. */
export default async function Page() {
  const { name } = await requireCoach();
  const video = existsSync(join(process.cwd(), "public/learn/coach-overview.mp4")) ? "/learn/coach-overview.mp4" : null;
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow">Learn</span><h1>Learn the app</h1></div>
      <p className="lead">Two minutes to see it all, then explore at your own pace.</p>
      <LearnHub audience="coach" modules={COACH_MODULES} faq={COACH_FAQ} script={COACH_SCRIPT} base="" videoSrc={video} />
    </Shell>
  );
}
