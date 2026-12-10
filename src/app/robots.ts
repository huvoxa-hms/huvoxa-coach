import type { MetadataRoute } from "next";
/** Only the public pages are for search engines. The app itself stays private. */
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: ["/$", "/contact", "/for-coaches", "/for-coachees", "/library"], disallow: "/" }] };
}
