"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LayersIcon, SearchIcon } from "@/components/icons/Icons";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import { SocialVideoDownloader } from "@/components/integrations/SocialVideoDownloader";
import { resolveAuthorisedMedia } from "@/services/api";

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
  const router = useRouter();
  const { pushToast } = useToast();

  const [query, setQuery] = useState("studio");
  const [searching, setSearching] = useState(false);
  const [photos, setPhotos] = useState<UnsplashItem[]>([]);

  useEffect(() => {
    handleUnsplashSearch("studio");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
          Download videos from Twitter/X, Facebook, and Pinterest, or import high-resolution photos from Unsplash.
        </p>
      </div>

      {/* Reusable Social Video Downloader */}
      <SocialVideoDownloader />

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
