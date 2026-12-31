import type { MetadataRoute } from "next";

/**
 * Web App Manifest for OMOGRAB PWA installation on mobile and desktop browsers.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OMOGRAB — All-in-One Media Utility Platform",
    short_name: "OMOGRAB",
    description:
      "Fetch social videos, convert images, trim media, extract audio, and design graphics.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#F7F5EE",
    theme_color: "#F7F5EE",
    categories: ["utilities", "multimedia", "productivity"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
