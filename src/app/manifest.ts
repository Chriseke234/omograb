import type { MetadataRoute } from "next";

/**
 * Web App Manifest for OMOGRAB PWA installation on newer Android/Chrome,
 * desktop Chrome/Edge, and Apple iOS/iPadOS/macOS Safari devices.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "OMOGRAB — All-in-One Media Utility Platform",
    short_name: "OMOGRAB",
    description:
      "Fetch social videos, convert images, trim media, extract audio, and design graphics.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone", "minimal-ui"],
    orientation: "any",
    background_color: "#F7F5EE",
    theme_color: "#F7F5EE",
    prefer_related_applications: false,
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
    shortcuts: [
      {
        name: "Media Hub",
        short_name: "Media",
        description: "Fetch and download social videos",
        url: "/?source=shortcut",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Quick Tools",
        short_name: "Tools",
        description: "Convert images, trim video, and extract audio",
        url: "/tools?source=shortcut",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Creative Studio",
        short_name: "Studio",
        description: "Design thumbnails, reels, and cards",
        url: "/studio?source=shortcut",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
    screenshots: [
      {
        src: "/icons/screenshot-wide.png",
        sizes: "1280x720",
        type: "image/png",
        form_factor: "wide",
        label: "OMOGRAB Media Hub on Desktop",
      },
      {
        src: "/icons/screenshot-mobile.png",
        sizes: "720x1280",
        type: "image/png",
        form_factor: "narrow",
        label: "OMOGRAB Media Hub on Mobile",
      },
    ],
  };
}
