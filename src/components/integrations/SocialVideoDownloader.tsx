"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  DownloadIcon,
  LayersIcon,
  LinkPlugIcon,
} from "@/components/icons/Icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import { formatBytes, triggerBlobDownload } from "@/lib/media/format";
import {
  RESOLUTION_PRESETS,
  transcodeVideoToResolution,
  type ResolutionPreset,
} from "@/lib/media/video-scaler";
import { recordJob, resolveAuthorisedMedia } from "@/services/api";

export interface VideoDownloadOption {
  label: string;
  quality: string;
  format: string;
  directUrl: string;
  downloadUrl: string;
}

export interface ResolvedSocialMedia {
  provider: string;
  title: string;
  authorName: string;
  thumbnailUrl?: string;
  sourceUrl: string;
  width?: number;
  height?: number;
  downloadOptions?: VideoDownloadOption[];
  note?: string;
}

function formatProviderName(provider: string): string {
  if (provider.includes("twitter")) return "Twitter / X";
  if (provider.includes("facebook")) return "Facebook";
  if (provider.includes("pinterest")) return "Pinterest";
  if (provider.includes("youtube")) return "YouTube";
  if (provider.includes("vimeo")) return "Vimeo";
  if (provider.includes("unsplash")) return "Unsplash";
  return "Media";
}

export function SocialVideoDownloader() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [mediaUrl, setMediaUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ResolvedSocialMedia | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scalingPreset, setScalingPreset] = useState<string | null>(null);
  const [scaleProgress, setScaleProgress] = useState(0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    if (!mediaUrl.trim()) return;

    setLoading(true);
    try {
      const data = (await resolveAuthorisedMedia({
        mode: "url",
        url: mediaUrl.trim(),
      })) as unknown as ResolvedSocialMedia;

      setResult(data);
      await recordJob({
        jobType: "media_import",
        title: `${formatProviderName(data.provider)}: ${data.title}`,
        engine: data.provider,
        status: "completed",
        progress: 100,
        inputParams: { url: mediaUrl.trim() },
      });

      if (data.downloadOptions && data.downloadOptions.length > 0) {
        pushToast("Video ready to download", "success");
      } else {
        pushToast("Media details loaded", "info");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this link.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResolutionDownload(preset: ResolutionPreset) {
    if (!result?.downloadOptions || result.downloadOptions.length === 0) return;

    // If a native stream already matches this exact resolution, download directly
    const exactNative = result.downloadOptions.find((opt) =>
      opt.quality.toLowerCase().includes(preset.label.toLowerCase())
    );
    if (exactNative) {
      window.location.href = exactNative.downloadUrl;
      pushToast(`Downloading native ${preset.label} MP4`, "success");
      return;
    }

    // Otherwise transcode & scale from the highest-quality native source stream
    const bestSource = result.downloadOptions[0];
    setScalingPreset(preset.label);
    setScaleProgress(5);
    try {
      const { blob, width, height, extension } =
        await transcodeVideoToResolution(
          bestSource.downloadUrl,
          preset,
          setScaleProgress
        );

      const base =
        result.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 40) || "omograb-video";
      triggerBlobDownload(blob, `${base}-${preset.key}.${extension}`);

      await recordJob({
        jobType: "video_trim",
        title: `Exported ${preset.label} (${width}×${height}) from ${formatProviderName(result.provider)}`,
        engine: "resolution_scaler",
        status: "completed",
        progress: 100,
        inputParams: { resolution: preset.label, width, height },
        outputResult: { sizeBytes: blob.size, format: extension },
      });
      pushToast(
        `Downloaded ${preset.label} (${width}×${height}, ${formatBytes(blob.size)})`,
        "success"
      );
    } catch (err) {
      pushToast(
        err instanceof Error
          ? err.message
          : `Failed to export ${preset.label} video`,
        "error"
      );
    } finally {
      setScalingPreset(null);
      setScaleProgress(0);
    }
  }

  function handleSendThumbnailToStudio(imageUrl: string, title: string) {
    sessionStorage.setItem(
      "omograb_studio_import",
      JSON.stringify({ imageUrl, title })
    );
    pushToast("Opened in Creative Studio", "success");
    router.push("/studio");
  }

  const primaryStream = result?.downloadOptions?.[0]?.directUrl;

  return (
    <section className="brutal-panel p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <LinkPlugIcon size={20} />
          <h2 className="text-lg sm:text-xl font-bold">
            Social Video Downloader
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="lime">Twitter / X</Badge>
          <Badge tone="cobalt">Facebook</Badge>
          <Badge tone="vermilion">Pinterest</Badge>
        </div>
      </div>

      <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
        Paste a public Twitter/X, Facebook, or Pinterest video link to download in 180p, 480p, 720p, 1080p, 2K, or 4K.
      </p>

      <form
        onSubmit={handleSubmit}
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <input
          type="url"
          required
          value={mediaUrl}
          onChange={(e) => setMediaUrl(e.target.value)}
          placeholder="https://x.com/.../status/...  |  https://fb.watch/...  |  https://pinterest.com/pin/..."
          className="flex-1 min-h-[44px] px-3.5 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-sm"
        />
        <Button type="submit" variant="primary" disabled={loading}>
          <DownloadIcon size={16} />
          <span>{loading ? "Fetching..." : "Fetch Video"}</span>
        </Button>
      </form>

      {error && (
        <div className="p-3 bg-[var(--accent-vermilion-tint)] border-2 border-[var(--accent-vermilion)] text-xs sm:text-sm font-semibold text-[#a81810]">
          {error}
        </div>
      )}

      {result && (
        <div className="brutal-well p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-5 overflow-hidden border-2 border-[var(--border-color)] bg-[#111111]">
            {primaryStream ? (
              <video
                src={primaryStream}
                poster={result.thumbnailUrl || undefined}
                controls
                playsInline
                className="w-full max-h-[320px] object-contain block"
              />
            ) : result.thumbnailUrl ? (
              <img
                src={result.thumbnailUrl}
                alt={result.title}
                className="w-full aspect-video object-cover block"
              />
            ) : (
              <div className="aspect-video flex items-center justify-center text-xs font-bold text-[var(--ink-inverse)]">
                No preview image
              </div>
            )}
          </div>

          <div className="md:col-span-7 space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="cobalt">{formatProviderName(result.provider)}</Badge>
              {result.width && result.height && (
                <Badge tone="neutral">
                  {result.width} × {result.height}
                </Badge>
              )}
            </div>

            <h3 className="text-base sm:text-lg font-bold leading-snug">
              {result.title}
            </h3>

            <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
              By <strong>{result.authorName}</strong>
            </p>

            {result.note && (
              <div className="p-3 bg-[var(--accent-amber-tint)] border-2 border-[var(--border-color)] text-xs font-semibold text-[#784f00]">
                {result.note}
              </div>
            )}

            {result.downloadOptions && result.downloadOptions.length > 0 && (
              <div className="space-y-3 pt-1">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)] mb-2">
                    Choose Resolution
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {RESOLUTION_PRESETS.map((preset) => (
                      <Button
                        key={preset.key}
                        size="sm"
                        variant={
                          preset.key === "1080p" || preset.key === "4k"
                            ? "primary"
                            : "secondary"
                        }
                        disabled={Boolean(scalingPreset)}
                        onClick={() => handleResolutionDownload(preset)}
                        className="tabular-nums-mono"
                      >
                        {preset.label}
                      </Button>
                    ))}
                  </div>
                </div>

                {scalingPreset && (
                  <div className="p-3 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] space-y-1.5">
                    <div className="flex justify-between text-xs font-bold tabular-nums-mono">
                      <span>Rendering {scalingPreset} video...</span>
                      <span>{scaleProgress}%</span>
                    </div>
                    <div className="h-2.5 bg-[var(--bg-subtle)] border border-[var(--border-color)]">
                      <div
                        className="h-full bg-[var(--accent-cobalt)]"
                        style={{ width: `${scaleProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <div className="text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)] mb-2">
                    Original Source Streams
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {result.downloadOptions.map((opt) => (
                      <a
                        key={opt.directUrl}
                        href={opt.downloadUrl}
                        download
                        className="brutal-btn bg-[var(--bg-surface)] text-[var(--ink-primary)] no-underline text-xs"
                      >
                        <DownloadIcon size={14} />
                        <span>{opt.label}</span>
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {result.thumbnailUrl && (
              <div className="pt-1">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    handleSendThumbnailToStudio(
                      result.thumbnailUrl!,
                      result.title
                    )
                  }
                >
                  <LayersIcon size={15} />
                  <span>Edit Thumbnail in Studio</span>
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
