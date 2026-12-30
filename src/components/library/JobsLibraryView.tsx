"use client";

import React, { useEffect, useState } from "react";
import { QueueIcon } from "@/components/icons/Icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { ProcessingJob } from "@/lib/types";
import { fetchJobs } from "@/services/api";

export function JobsLibraryView() {
  const [jobs, setJobs] = useState<ProcessingJob[]>([]);
  const [storageMode, setStorageMode] = useState<string>("loading");
  const [filterType, setFilterType] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const res = await fetchJobs();
    setJobs(res.jobs);
    setStorageMode(res.storage);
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
            Processing Jobs & Ledger
          </h1>
          <p className="text-sm sm:text-base text-[var(--ink-secondary)]">
            Audit trail of Quick Tools conversions, AI Clipping runs, and Creative Studio renders.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={storageMode === "supabase" ? "mint" : "amber"}>
            {storageMode === "supabase" ? "Supabase Synced" : "Local Session Ledger"}
          </Badge>
          <Button variant="secondary" size="sm" onClick={load}>
            Refresh
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: "all", label: "All Jobs" },
          { key: "image_convert", label: "Image" },
          { key: "video_trim", label: "Video Trim" },
          { key: "frame_extract", label: "Frames" },
          { key: "audio_extract", label: "Audio WAV" },
          { key: "ai_clip_analyze", label: "AI Clips" },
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
            Loading job history...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <div className="inline-flex w-12 h-12 items-center justify-center brutal-well">
              <QueueIcon size={22} />
            </div>
            <h2 className="text-lg font-bold">No processing jobs recorded yet</h2>
            <p className="text-sm text-[var(--ink-secondary)] mx-auto">
              Run any export in Quick Tools, AI Clipping Lab, or Creative Studio and it will appear here immediately.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border-2 border-[var(--border-color)] rounded-[4px]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--bg-subtle)] border-b-2 border-[var(--border-color)]">
                  <th className="p-3 font-bold">Job</th>
                  <th className="p-3 font-bold">Type</th>
                  <th className="p-3 font-bold">Engine</th>
                  <th className="p-3 font-bold">Status</th>
                  <th className="p-3 font-bold">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((job) => (
                  <tr
                    key={job.id}
                    className="border-b border-[var(--border-color)] last:border-b-0 bg-[var(--bg-surface)]"
                  >
                    <td className="p-3 font-bold">{job.title}</td>
                    <td className="p-3 tabular-nums-mono text-xs">
                      {job.jobType}
                    </td>
                    <td className="p-3 tabular-nums-mono text-xs">
                      {job.engine}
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
                        {job.status} ({job.progress}%)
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
