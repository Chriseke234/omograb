"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  DownloadIcon,
  FilmIcon,
  ImageIcon,
  InfoIcon,
  LayersIcon,
  ScissorsIcon,
  WaveformIcon,
} from "@/components/icons/Icons";
import { ImageTool } from "@/components/quick-tools/ImageTool";
import { VideoTool } from "@/components/quick-tools/VideoTool";
import { AudioTool } from "@/components/quick-tools/AudioTool";
import { InspectorTool } from "@/components/quick-tools/InspectorTool";
import { SocialVideoDownloader } from "@/components/integrations/SocialVideoDownloader";

type QuickToolKey = "download" | "image" | "video" | "audio" | "inspect";

const TOOL_TABS: {
  key: QuickToolKey;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}[] = [
  { key: "download", label: "Video Download", icon: DownloadIcon },
  { key: "image", label: "Image Convert", icon: ImageIcon },
  { key: "video", label: "Video Trim & Frame", icon: FilmIcon },
  { key: "audio", label: "Audio Extract & WAV", icon: WaveformIcon },
  { key: "inspect", label: "Media Inspector", icon: InfoIcon },
];

export function QuickToolsWorkbench() {
  const [activeTool, setActiveTool] = useState<QuickToolKey>("download");

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b-2 border-[var(--border-color)]">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
            Quick Tools
          </h1>
          <p className="text-sm sm:text-base text-[var(--ink-secondary)]">
            Download videos from Twitter/X, Facebook, and Pinterest, convert images, trim clips, and extract audio in seconds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/ai-clipper"
            className="brutal-btn bg-[var(--bg-surface)] text-[var(--ink-primary)] no-underline text-xs sm:text-sm"
          >
            <ScissorsIcon size={16} />
            <span>Auto Clipper</span>
          </Link>
          <Link
            href="/studio"
            className="brutal-btn bg-[var(--ink-primary)] text-[var(--ink-inverse)] no-underline text-xs sm:text-sm"
          >
            <LayersIcon size={16} />
            <span>Creative Studio</span>
          </Link>
        </div>
      </div>

      {/* High-Frequency Tool Switcher — Instant switch */}
      <div
        role="tablist"
        aria-label="Quick Media Tools"
        className="flex flex-wrap gap-2"
      >
        {TOOL_TABS.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTool === tab.key;
          return (
            <button
              key={tab.key}
              role="tab"
              type="button"
              aria-selected={selected}
              onClick={() => setActiveTool(tab.key)}
              className={[
                "brutal-btn text-xs sm:text-sm",
                selected
                  ? "bg-[var(--accent-lime)] text-[var(--ink-primary)]"
                  : "bg-[var(--bg-surface)] text-[var(--ink-primary)]",
              ].join(" ")}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tool Surface */}
      <div>
        {activeTool === "download" && <SocialVideoDownloader />}
        {activeTool === "image" && <ImageTool />}
        {activeTool === "video" && <VideoTool />}
        {activeTool === "audio" && <AudioTool />}
        {activeTool === "inspect" && <InspectorTool />}
      </div>
    </div>
  );
}
