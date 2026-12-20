import type { MetadataRoute } from "next"

// Makes the app installable. What it names must open without logging in (see
// PUBLIC_PATHS in proxy.ts): browsers ask for it without the session cookie.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "JobFinder",
    short_name: "JobFinder",
    description: "Job search and application tracker",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#10161e",
    theme_color: "#10161e",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Jobs", url: "/jobs" },
      { name: "Searches", url: "/searches" },
      { name: "Applications", url: "/applications" },
    ],
  }
}
