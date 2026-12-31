"use client";

import React, { useEffect, useState } from "react";
import { DownloadIcon, SearchIcon } from "@/components/icons/Icons";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import { SocialVideoDownloader } from "@/components/integrations/SocialVideoDownloader";
import { recordJob, resolveAuthorisedMedia } from "@/services/api";

interface UnsplashItem {
  id: string;
  title: string;
  photographer: string;
  thumbUrl: string;
  fullUrl: string;
  width: number;
  height: number;
  attribution: string;
}

export function IntegrationsHub() {
  const { pushToast } = useToast();

  const [query, setQuery] = useState("studio");
  const [activeQuery, setActiveQuery] = useState("studio");
  const [searching, setSearching] = useState(false);
  const [photos, setPhotos] = useState<UnsplashItem[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    handleUnsplashSearch("studio");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleUnsplashSearch(termOverride?: string) {
    const q = (termOverride ?? query).trim() || "studio";
    setSearching(true);
    setActiveQuery(q);
    try {
      const data = await resolveAuthorisedMedia({
        mode: "unsplash_search",
        query: q,
      });
      const items = (data.items as UnsplashItem[]) || [];
      setPhotos(items);
      if (items.length === 0) {
        pushToast(`No photos found for "${q}"`, "info");
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Photo search failed",
        "error"
      );
    } finally {
      setSearching(false);
    }
  }

  function handleDownloadPhoto(photo: UnsplashItem) {
    setDownloadingId(photo.id);
    const safeSlug =
      photo.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 42) || "unsplash-photo";

    const downloadHref = `/api/media/download?url=${encodeURIComponent(
      photo.fullUrl
    )}&filename=${encodeURIComponent(`${safeSlug}.jpg`)}`;

    const link = document.createElement("a");
    link.href = downloadHref;
    link.setAttribute("download", `${safeSlug}.jpg`);
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    pushToast(`Downloading "${photo.title}"`, "success");

    recordJob({
      jobType: "media_import",
      title: `Downloaded Unsplash photo: ${photo.title}`,
      engine: "unsplash",
      status: "completed",
      progress: 100,
      inputParams: { photoId: photo.id },
    }).catch(() => {});

    setTimeout(() => {
      setDownloadingId(null);
    }, 1000);
  }

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b-2 border-[var(--border-color)] space-y-1.5">
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
          Media Hub
        </h1>
        <p className="text-sm sm:text-base text-[var(--ink-secondary)]">
          Download videos from Twitter/X, Facebook, and Pinterest in 480p, 720p, or 1080p, or search and download high-resolution photos from Unsplash.
        </p>
      </div>

      {/* Reusable Social Video Downloader */}
      <SocialVideoDownloader />

      {/* Unsplash Photography Catalog */}
      <section className="brutal-panel p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <SearchIcon size={20} />
            <h2 className="text-lg sm:text-xl font-bold">Unsplash Photos</h2>
          </div>
          {!searching && photos.length > 0 && (
            <span className="text-xs font-bold text-[var(--ink-secondary)] tabular-nums-mono">
              Showing {photos.length} results for &ldquo;{activeQuery}&rdquo;
            </span>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleUnsplashSearch();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search photos (nature, cars, studio, architecture, city...)"
            className="flex-1 min-h-[44px] px-3.5 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-sm"
          />
          <Button type="submit" variant="secondary" disabled={searching}>
            <SearchIcon size={16} />
            <span>{searching ? "Searching..." : "Search"}</span>
          </Button>
        </form>

        {searching ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="border-2 border-[var(--border-color)] bg-[var(--bg-canvas)] rounded-[4px] overflow-hidden animate-pulse"
              >
                <div className="aspect-[16/10] bg-[var(--bg-subtle)] border-b-2 border-[var(--border-color)]" />
                <div className="p-3.5 space-y-2.5">
                  <div className="h-4 w-3/4 bg-[var(--bg-subtle)] rounded" />
                  <div className="h-3 w-1/2 bg-[var(--bg-subtle)] rounded" />
                  <div className="h-9 w-full bg-[var(--bg-subtle)] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {photos.map((photo) => (
              <div
                key={photo.id}
                className="border-2 border-[var(--border-color)] bg-[var(--bg-canvas)] rounded-[4px] overflow-hidden flex flex-col"
              >
                <div className="aspect-[16/10] bg-[#1a1917] overflow-hidden border-b-2 border-[var(--border-color)]">
                  <img
                    src={photo.thumbUrl}
                    alt={photo.title}
                    loading="lazy"
                    className="w-full h-full object-cover block"
                  />
                </div>
                <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm line-clamp-1">
                      {photo.title}
                    </div>
                    <div className="text-xs text-[var(--ink-secondary)] mt-0.5">
                      {photo.attribution}
                    </div>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    fullWidth
                    disabled={downloadingId === photo.id}
                    onClick={() => handleDownloadPhoto(photo)}
                  >
                    <DownloadIcon size={15} />
                    <span>
                      {downloadingId === photo.id
                        ? "Downloading..."
                        : "Download"}
                    </span>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
