"use client";

import React from "react";
import { SocialVideoDownloader } from "@/components/integrations/SocialVideoDownloader";

export function IntegrationsHub() {
  return (
    <div className="space-y-8">
      <div className="pb-5 border-b-2 border-[var(--border-color)] space-y-1.5">
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
          Media Hub
        </h1>
        <p className="text-sm sm:text-base text-[var(--ink-secondary)]">
          Download videos from Twitter/X, Facebook, Pinterest, Reddit, and Instagram in 480p, 720p, or 1080p.
        </p>
      </div>

      {/* Reusable Social Video Downloader */}
      <SocialVideoDownloader />
    </div>
  );
}
