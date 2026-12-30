"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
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

type QuickToolKey = "image" | "video" | "audio" | "inspect";

const TOOL_TABS: {
  key: QuickToolKey;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}[] = [
  { key: "image", label: "Image Convert", icon: ImageIcon },
  { key: "video", label: "Video Trim & Frame", icon: FilmIcon },
  { key: "audio", label: "Audio Extract & WAV", icon: WaveformIcon },
  { key: "inspect", label: "Media Inspector", icon: InfoIcon },
];

export function QuickToolsWorkbench() {
  const [activeTool, setActiveTool] = useState<QuickToolKey>("image");

  return (
    <div className="space-y-6">
      {/* Header Bar — No kicker/eyebrow above heading (Impeccable rule) */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b-2 border-[var(--border-color)]">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
            Quick Tools Workbench
          </h1>
          <p className="text-sm sm:text-base text-[var(--ink-secondary)]">
            Zero-friction media processing running directly in your browser, synced with your Supabase job ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/ai-clipper"
            className="brutal-btn bg-[var(--bg-surface)] text-[var(--ink-primary)] no-underline text-xs sm:text-sm"
          >
            <ScissorsIcon size={16} />
            <span>AI Clipping Lab</span>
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

      {/* High-Frequency Tool Switcher — Instant switch (Emil Kowalski frequency gate) */}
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
        {activeTool === "image" && <ImageTool />}
        {activeTool === "video" && <VideoTool />}
        {activeTool === "audio" && <AudioTool />}
        {activeTool === "inspect" && <InspectorTool />}
      </div>
    </div>
  );
}
