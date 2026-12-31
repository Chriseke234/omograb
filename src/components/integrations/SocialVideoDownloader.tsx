"use client";

import React, { useState } from "react";
import { DownloadIcon, LinkPlugIcon } from "@/components/icons/Icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import { recordJob, resolveAuthorisedMedia } from "@/services/api";

export interface VideoDownloadOption {
  label: string;
  quality: string;
  format: string;
  directUrl: string;
  downloadUrl: string;
  height?: number;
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

interface QualityChoice {
  key: "480p" | "720p" | "1080p";
  label: string;
  subtitle: string;
  targetHeight: number;
}

const QUALITY_CHOICES: QualityChoice[] = [
  { key: "480p", label: "480p", subtitle: "Standard · Smaller file", targetHeight: 480 },
  { key: "720p", label: "720p", subtitle: "HD · Balanced", targetHeight: 720 },
  { key: "1080p", label: "1080p", subtitle: "Full HD · Best quality", targetHeight: 1080 },
];

function formatProviderName(provider: string): string {
  if (provider.includes("twitter")) return "Twitter / X";
  if (provider.includes("facebook")) return "Facebook";
  if (provider.includes("pinterest")) return "Pinterest";
  if (provider.includes("reddit")) return "Reddit";
  if (provider.includes("instagram")) return "Instagram";
  if (provider.includes("youtube")) return "YouTube";
  if (provider.includes("vimeo")) return "Vimeo";
  if (provider.includes("unsplash")) return "Unsplash";
  return "Media";
}

/**
 * Estimates the vertical pixel resolution of a resolved stream option
 * so 480p / 720p / 1080p picks the closest native MP4 stream.
 */
function inferStreamHeight(opt: VideoDownloadOption, index: number, total: number): number {
  if (opt.height && opt.height > 0) return opt.height;

  const q = opt.quality.toLowerCase();
  const dimMatch = q.match(/(\d{3,4})x(\d{3,4})/);
  if (dimMatch) {
    const w = Number(dimMatch[1]);
    const h = Number(dimMatch[2]);
    // Use the shorter side as the standard "p" rating (works for both portrait & landscape)
    return Math.min(w, h);
  }
  const pMatch = q.match(/(\d{3,4})p/);
  if (pMatch) return Number(pMatch[1]);

  if (q.includes("1080") || q.includes("full hd")) return 1080;
  if (q.includes("hd")) return 720;
  if (q.includes("sd")) return 480;

  // Streams are ordered highest quality first by the resolver
  if (total === 1) return 720;
  if (index === 0) return 1080;
  if (index === total - 1) return 480;
  return 720;
}

/**
 * Selects the best native MP4 stream for the requested resolution preset.
 */
function pickStreamForQuality(
  options: VideoDownloadOption[],
  choice: QualityChoice
): VideoDownloadOption {
  if (options.length === 1) return options[0];

  const scored = options.map((opt, idx) => ({
    opt,
    height: inferStreamHeight(opt, idx, options.length),
  }));

  if (choice.key === "480p") {
    // Prefer closest stream <= 540p, otherwise lowest available resolution
    const sdCandidates = scored
      .filter((s) => s.height <= 540)
      .sort((a, b) => Math.abs(a.height - 480) - Math.abs(b.height - 480));
    if (sdCandidates.length > 0) return sdCandidates[0].opt;
    return [...scored].sort((a, b) => a.height - b.height)[0].opt;
  }

  if (choice.key === "1080p") {
    // Always pick highest available quality stream
    return [...scored].sort((a, b) => b.height - a.height)[0].opt;
  }

  // 720p: pick closest to 720p
  return [...scored].sort(
    (a, b) => Math.abs(a.height - 720) - Math.abs(b.height - 720)
  )[0].opt;
}

function buildQualityDownloadUrl(
  directUrl: string,
  title: string,
  qualityKey: string
): string {
  const safeBase =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 42) || "omograb-video";
  return `/api/media/download?url=${encodeURIComponent(
    directUrl
  )}&filename=${encodeURIComponent(`${safeBase}-${qualityKey}.mp4`)}`;
}

export function SocialVideoDownloader() {
  const { pushToast } = useToast();

  const [mediaUrl, setMediaUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ResolvedSocialMedia | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showQualityPicker, setShowQualityPicker] = useState(false);
  const [downloadingQuality, setDownloadingQuality] = useState<string | null>(
    null
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    setShowQualityPicker(false);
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
        pushToast("Video ready — tap Download to choose quality", "success");
      } else {
        pushToast("Media details loaded", "info");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this link.");
    } finally {
      setLoading(false);
    }
  }

  function handleQualityDownload(choice: QualityChoice) {
    if (!result?.downloadOptions || result.downloadOptions.length === 0) return;

    const chosenStream = pickStreamForQuality(result.downloadOptions, choice);
    const downloadHref = buildQualityDownloadUrl(
      chosenStream.directUrl,
      result.title,
      choice.key
    );

    setDownloadingQuality(choice.key);

    // Trigger native browser download (works directly on iOS Safari, Android Chrome, and Desktop)
    const link = document.createElement("a");
    link.href = downloadHref;
    link.setAttribute("download", "");
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    pushToast(`Downloading ${choice.label} MP4 to your device`, "success");

    recordJob({
      jobType: "media_import",
      title: `Downloaded ${choice.label} MP4 from ${formatProviderName(result.provider)}`,
      engine: result.provider,
      status: "completed",
      progress: 100,
      inputParams: { quality: choice.key, url: result.sourceUrl },
    }).catch(() => {});

    setTimeout(() => {
      setDownloadingQuality(null);
    }, 1200);
  }

  const primaryStream = result?.downloadOptions?.[0]?.directUrl;
  const hasDownloadableVideo = Boolean(
    result?.downloadOptions && result.downloadOptions.length > 0
  );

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
          <Badge tone="amber">Reddit</Badge>
          <Badge tone="mint">Instagram</Badge>
        </div>
      </div>

      <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
        Paste a public Twitter/X, Facebook, Pinterest, Reddit, or Instagram video link to fetch and download directly to your phone or computer.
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
          placeholder="https://x.com/... | https://reddit.com/r/... | https://instagram.com/reel/... | https://facebook.com/..."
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

            {hasDownloadableVideo && (
              <div className="space-y-3 pt-1">
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  onClick={() => setShowQualityPicker((prev) => !prev)}
                  aria-expanded={showQualityPicker}
                >
                  <DownloadIcon size={18} />
                  <span>
                    {showQualityPicker ? "Select Video Quality" : "Download"}
                  </span>
                </Button>

                {showQualityPicker && (
                  <div className="p-3.5 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] space-y-2.5">
                    <div className="text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
                      Choose Download Quality (MP4)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {QUALITY_CHOICES.map((choice) => {
                        const isDownloading = downloadingQuality === choice.key;
                        return (
                          <button
                            key={choice.key}
                            type="button"
                            disabled={Boolean(downloadingQuality)}
                            onClick={() => handleQualityDownload(choice)}
                            className="brutal-btn bg-[var(--bg-canvas)] hover:bg-[var(--accent-lime)] text-[var(--ink-primary)] flex-col items-start justify-center px-3.5 py-2.5 text-left gap-0.5 disabled:opacity-60"
                          >
                            <span className="flex items-center gap-1.5 text-sm font-bold tabular-nums-mono">
                              <DownloadIcon size={15} />
                              <span>
                                {isDownloading
                                  ? "Starting..."
                                  : choice.label}
                              </span>
                            </span>
                            <span className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                              {choice.subtitle}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
