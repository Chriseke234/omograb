"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LayersIcon,
  LinkPlugIcon,
  SearchIcon,
} from "@/components/icons/Icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import { recordJob, resolveAuthorisedMedia } from "@/services/api";

interface ResolvedUrlResult {
  provider: string;
  title: string;
  authorName: string;
  thumbnailUrl: string;
  sourceUrl: string;
  width?: number;
  height?: number;
}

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

function formatProviderName(provider: string): string {
  if (provider.includes("youtube")) return "YouTube";
  if (provider.includes("vimeo")) return "Vimeo";
  if (provider.includes("unsplash")) return "Unsplash";
  return "Media";
}

export function IntegrationsHub() {
  const router = useRouter();
  const { pushToast } = useToast();

  // Link Inspector state
  const [mediaUrl, setMediaUrl] = useState("");
  const [resolvingUrl, setResolvingUrl] = useState(false);
  const [resolvedUrl, setResolvedUrl] = useState<ResolvedUrlResult | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);

  // Unsplash search state
  const [query, setQuery] = useState("studio");
  const [searching, setSearching] = useState(false);
  const [photos, setPhotos] = useState<UnsplashItem[]>([]);

  useEffect(() => {
    handleUnsplashSearch("studio");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleResolveUrl(e: React.FormEvent) {
    e.preventDefault();
    setUrlError(null);
    setResolvedUrl(null);
    if (!mediaUrl.trim()) return;

    setResolvingUrl(true);
    try {
      const data = await resolveAuthorisedMedia({
        mode: "url",
        url: mediaUrl.trim(),
      });
      setResolvedUrl(data as unknown as ResolvedUrlResult);
      await recordJob({
        jobType: "media_import",
        title: `Imported link: ${String(data.title || "Media")}`,
        engine: "media_hub",
        status: "completed",
        progress: 100,
        inputParams: { url: mediaUrl.trim() },
      });
      pushToast("Link details loaded", "success");
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : "Could not load link");
    } finally {
      setResolvingUrl(false);
    }
  }

  async function handleUnsplashSearch(termOverride?: string) {
    const q = (termOverride ?? query).trim() || "studio";
    setSearching(true);
    try {
      const data = await resolveAuthorisedMedia({
        mode: "unsplash_search",
        query: q,
      });
      setPhotos((data.items as UnsplashItem[]) || []);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Photo search failed",
        "error"
      );
    } finally {
      setSearching(false);
    }
  }

  function sendToStudio(imageUrl: string, title: string) {
    sessionStorage.setItem(
      "omograb_studio_import",
      JSON.stringify({ imageUrl, title })
    );
    pushToast("Opened in Creative Studio", "success");
    router.push("/studio");
  }

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b-2 border-[var(--border-color)] space-y-1.5">
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
          Media Hub
        </h1>
        <p className="text-sm sm:text-base text-[var(--ink-secondary)]">
          Browse high-resolution Unsplash photos or pull thumbnails and details from YouTube and Vimeo links.
        </p>
      </div>

      {/* Link Inspector */}
      <section className="brutal-panel p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <LinkPlugIcon size={20} />
          <h2 className="text-lg sm:text-xl font-bold">Link Inspector</h2>
        </div>

        <form
          onSubmit={handleResolveUrl}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="url"
            required
            value={mediaUrl}
            onChange={(e) => setMediaUrl(e.target.value)}
            placeholder="Paste a YouTube or Vimeo link"
            className="flex-1 min-h-[44px] px-3.5 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-sm"
          />
          <Button type="submit" variant="primary" disabled={resolvingUrl}>
            {resolvingUrl ? "Loading..." : "Inspect Link"}
          </Button>
        </form>

        {urlError && (
          <div className="p-3 bg-[var(--accent-vermilion-tint)] border-2 border-[var(--accent-vermilion)] text-xs sm:text-sm font-semibold text-[#a81810]">
            {urlError}
          </div>
        )}

        {resolvedUrl && (
          <div className="brutal-well p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-4 overflow-hidden border-2 border-[var(--border-color)] bg-[#111111]">
              <img
                src={resolvedUrl.thumbnailUrl}
                alt={resolvedUrl.title}
                className="w-full aspect-video object-cover block"
              />
            </div>
            <div className="md:col-span-8 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="cobalt">
                  {formatProviderName(resolvedUrl.provider)}
                </Badge>
                {resolvedUrl.width && resolvedUrl.height && (
                  <Badge tone="neutral">
                    {resolvedUrl.width} × {resolvedUrl.height}
                  </Badge>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-bold">
                {resolvedUrl.title}
              </h3>
              <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
                By <strong>{resolvedUrl.authorName}</strong>
              </p>
              <div className="pt-1">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    sendToStudio(resolvedUrl.thumbnailUrl, resolvedUrl.title)
                  }
                >
                  <LayersIcon size={15} />
                  <span>Edit Thumbnail in Studio</span>
                </Button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Unsplash Photography Catalog */}
      <section className="brutal-panel p-4 sm:p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <SearchIcon size={20} />
          <h2 className="text-lg sm:text-xl font-bold">Unsplash Photos</h2>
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
            placeholder="Search photos (studio, camera, audio, architecture)"
            className="flex-1 min-h-[44px] px-3.5 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-sm"
          />
          <Button type="submit" variant="secondary" disabled={searching}>
            {searching ? "Searching..." : "Search"}
          </Button>
        </form>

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
                  onClick={() => sendToStudio(photo.fullUrl, photo.title)}
                >
                  <LayersIcon size={15} />
                  <span>Open in Studio</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
