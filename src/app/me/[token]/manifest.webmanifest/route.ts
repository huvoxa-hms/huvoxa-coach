import { getDb } from "@/lib/db";
import { openAccess } from "@/lib/phase2/coachee-app";

export const dynamic = "force-dynamic";

/** Makes the coachee's page installable from the browser. The start page is this person's own link, so the installed app opens straight to it. */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!(await openAccess(getDb(), token))) return new Response("Not found", { status: 404 });
  return Response.json({
    name: "My coaching",
    short_name: "My coaching",
    description: "Your goal, experiments and notes between sessions.",
    start_url: `/me/${token}`,
    scope: `/me/${token}`,
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/coachee-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/coachee-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  }, { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-store" } });
}
