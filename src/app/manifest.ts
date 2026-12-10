import type { MetadataRoute } from "next";

/** Lets a coach add Huvoxa Coach to a phone or desktop home screen. The coachee's own app has its own manifest. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Huvoxa Coach", short_name: "Huvoxa Coach", description: "Your voice, your coaching.",
    start_url: "/dashboard", scope: "/", display: "standalone", background_color: "#ffffff", theme_color: "#ffffff",
    icons: [{ src: "/icons/coachee-192.png", sizes: "192x192", type: "image/png" }, { src: "/icons/coachee-512.png", sizes: "512x512", type: "image/png" }],
  };
}
