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
        Paste a public Twitter/X, Facebook, or Pinterest video link to download MP4 directly, or paste a YouTube/Vimeo link to inspect its thumbnail.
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

          <div className="md:col-span-7 space-y-3">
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
              <div className="flex flex-wrap gap-2 pt-1">
                {result.downloadOptions.map((opt, idx) => (
                  <a
                    key={opt.directUrl}
                    href={opt.downloadUrl}
                    download
                    className={[
                      "brutal-btn no-underline text-xs sm:text-sm",
                      idx === 0
                        ? "bg-[var(--accent-lime)] text-[var(--ink-primary)]"
                        : "bg-[var(--bg-surface)] text-[var(--ink-primary)]",
                    ].join(" ")}
                  >
                    <DownloadIcon size={15} />
                    <span>{opt.label}</span>
                  </a>
                ))}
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
