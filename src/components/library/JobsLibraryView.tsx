"use client";

import React, { useEffect, useState } from "react";
import { QueueIcon } from "@/components/icons/Icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { JobType, ProcessingJob } from "@/lib/types";
import { fetchJobs } from "@/services/api";

const TYPE_LABELS: Record<JobType, string> = {
  image_convert: "Image",
  video_trim: "Video Trim",
  frame_extract: "Frame Capture",
  audio_extract: "Audio WAV",
  ai_clip_analyze: "Auto Clipper",
  studio_render: "Studio Export",
  media_import: "Media Hub",
};

export function JobsLibraryView() {
  const [jobs, setJobs] = useState<ProcessingJob[]>([]);
  const [filterType, setFilterType] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const res = await fetchJobs();
    setJobs(res.jobs);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const filtered =
    filterType === "all"
      ? jobs
      : jobs.filter((job) => job.jobType === filterType);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b-2 border-[var(--border-color)]">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
            Activity History
          </h1>
          <p className="text-sm sm:text-base text-[var(--ink-secondary)]">
            Recent image conversions, video trims, audio exports, clips, and studio renders.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={load}>
          Refresh
        </Button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: "all", label: "All" },
          { key: "image_convert", label: "Images" },
          { key: "video_trim", label: "Videos" },
          { key: "frame_extract", label: "Frames" },
          { key: "audio_extract", label: "Audio" },
          { key: "ai_clip_analyze", label: "Clips" },
          { key: "studio_render", label: "Studio" },
        ].map((item) => (
          <Button
            key={item.key}
            size="sm"
            variant={filterType === item.key ? "primary" : "secondary"}
            onClick={() => setFilterType(item.key)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      <div className="brutal-panel p-4 sm:p-6">
        {loading ? (
          <div className="py-10 text-center text-sm font-bold text-[var(--ink-secondary)]">
            Loading history...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <div className="inline-flex w-12 h-12 items-center justify-center brutal-well">
              <QueueIcon size={22} />
            </div>
            <h2 className="text-lg font-bold">No recent activity yet</h2>
            <p className="text-sm text-[var(--ink-secondary)] mx-auto">
              Exports from Quick Tools, Auto Clipper, and Creative Studio will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border-2 border-[var(--border-color)] rounded-[4px]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--bg-subtle)] border-b-2 border-[var(--border-color)]">
                  <th className="p-3 font-bold">Item</th>
                  <th className="p-3 font-bold">Tool</th>
                  <th className="p-3 font-bold">Status</th>
                  <th className="p-3 font-bold">Date</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((job) => (
                  <tr
                    key={job.id}
                    className="border-b border-[var(--border-color)] last:border-b-0 bg-[var(--bg-surface)]"
                  >
                    <td className="p-3 font-bold">{job.title}</td>
                    <td className="p-3 text-xs font-semibold">
                      {TYPE_LABELS[job.jobType] || job.jobType}
                    </td>
                    <td className="p-3">
                      <Badge
                        tone={
                          job.status === "completed"
                            ? "mint"
                            : job.status === "failed"
                              ? "vermilion"
                              : "cobalt"
                        }
                      >
                        {job.status === "completed" ? "Done" : job.status}
                      </Badge>
                    </td>
                    <td className="p-3 tabular-nums-mono text-xs whitespace-nowrap text-[var(--ink-secondary)]">
                      {new Date(job.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
