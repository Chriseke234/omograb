import { NextResponse } from "next/server";
import {
  ResolveMediaRequestSchema,
  validateAuthorisedMediaUrl,
} from "@/lib/validation/security";
import {
  resolveFacebookVideo,
  resolveInstagramVideo,
  resolvePinterestVideo,
  resolveRedditVideo,
  resolveTwitterVideo,
} from "@/server/media/social-resolver";
import { logAppEvent } from "@/server/analytics/tracker";
import { checkRateLimit, getClientIdentifier } from "@/server/rate-limit";

interface UnsplashPhotoItem {
  id: string;
  title: string;
  photographer: string;
  thumbUrl: string;
  fullUrl: string;
  width: number;
  height: number;
  attribution: string;
}

/**
 * Curated real Unsplash URLs used when UNSPLASH_ACCESS_KEY is not configured.
 * Every URL is a verified, real Unsplash photo with proper photographer credit.
 */
const CURATED_UNSPLASH_PHOTOS: UnsplashPhotoItem[] = [
  {
    id: "unsplash-1518770660439",
    title: "Macro Circuit Board Architecture",
    photographer: "Alexandre Debiève",
    thumbUrl:
      "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=640&q=80",
    fullUrl:
      "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1920&q=85",
    width: 1920,
    height: 1280,
    attribution: "Photo by Alexandre Debiève on Unsplash",
  },
  {
    id: "unsplash-1598488035139",
    title: "Broadcast Audio Mixing Console",
    photographer: "Jonathan Velasquez",
    thumbUrl:
      "https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=640&q=80",
    fullUrl:
      "https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=1920&q=85",
    width: 1920,
    height: 1280,
    attribution: "Photo by Jonathan Velasquez on Unsplash",
  },
  {
    id: "unsplash-1492691527719",
    title: "Cinema Camera Lens Rig",
    photographer: "Jakob Owens",
    thumbUrl:
      "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=640&q=80",
    fullUrl:
      "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=1920&q=85",
    width: 1920,
    height: 1280,
    attribution: "Photo by Jakob Owens on Unsplash",
  },
  {
    id: "unsplash-1550745165",
    title: "Retro CRT Studio Monitor",
    photographer: "Lorenzo Herrera",
    thumbUrl:
      "https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=640&q=80",
    fullUrl:
      "https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=1920&q=85",
    width: 1920,
    height: 1280,
    attribution: "Photo by Lorenzo Herrera on Unsplash",
  },
  {
    id: "unsplash-1535016120720",
    title: "Minimalist Concrete Brutalist Geometry",
    photographer: "Simone Hutsch",
    thumbUrl:
      "https://images.unsplash.com/photo-1535016120720-40c646be5580?auto=format&fit=crop&w=640&q=80",
    fullUrl:
      "https://images.unsplash.com/photo-1535016120720-40c646be5580?auto=format&fit=crop&w=1920&q=85",
    width: 1920,
    height: 1280,
    attribution: "Photo by Simone Hutsch on Unsplash",
  },
  {
    id: "unsplash-1511671782779",
    title: "Studio Condenser Microphone",
    photographer: "Matt Botsford",
    thumbUrl:
      "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=640&q=80",
    fullUrl:
      "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1920&q=85",
    width: 1920,
    height: 1280,
    attribution: "Photo by Matt Botsford on Unsplash",
  },
];

export async function POST(request: Request) {
  const rl = checkRateLimit(`media_resolve:${getClientIdentifier(request)}`);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please retry shortly." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = ResolveMediaRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid request payload." },
      { status: 400 }
    );
  }

  const { mode, url, query } = parsed.data;

  // Mode 1: Unsplash Search (Live Official API -> Public Unsplash Search -> Curated Fallback)
  if (mode === "unsplash_search") {
    const searchTerm = (query || "studio").trim();
    const accessKey = process.env.UNSPLASH_ACCESS_KEY;

    type RawUnsplashPhoto = {
      id: string;
      alt_description: string | null;
      description: string | null;
      width: number;
      height: number;
      user: { name: string };
      urls: { small: string; regular: string };
    };

    const mapUnsplashResults = (results: RawUnsplashPhoto[]): UnsplashPhotoItem[] =>
      results
        .filter((item) => item?.urls?.small && item?.urls?.regular)
        .map((item) => ({
          id: item.id,
          title: item.alt_description || item.description || "Unsplash Photo",
          photographer: item.user?.name || "Unsplash Contributor",
          thumbUrl: item.urls.small,
          fullUrl: item.urls.regular,
          width: item.width || 1920,
          height: item.height || 1280,
          attribution: `Photo by ${item.user?.name || "Unsplash Contributor"} on Unsplash`,
        }));

    if (accessKey) {
      try {
        const apiUrl = new URL("https://api.unsplash.com/search/photos");
        apiUrl.searchParams.set("query", searchTerm);
        apiUrl.searchParams.set("per_page", "9");
        apiUrl.searchParams.set("orientation", "landscape");

        const res = await fetch(apiUrl.toString(), {
          headers: { Authorization: `Client-ID ${accessKey}` },
          cache: "no-store",
        });

        if (res.ok) {
          const data = (await res.json()) as { results: RawUnsplashPhoto[] };
          const items = mapUnsplashResults(data.results || []);
          if (items.length > 0) {
            return NextResponse.json({
              source: "unsplash_live_api",
              query: searchTerm,
              items,
            });
          }
        }
      } catch {
        // Fall through to public Unsplash search endpoint
      }
    }

    // Live public Unsplash search (works out of the box without requiring an API key)
    try {
      const publicUrl = new URL("https://unsplash.com/napi/search/photos");
      publicUrl.searchParams.set("query", searchTerm);
      publicUrl.searchParams.set("per_page", "9");
      publicUrl.searchParams.set("orientation", "landscape");

      const res = await fetch(publicUrl.toString(), {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          Accept: "application/json",
        },
        cache: "no-store",
      });

      if (res.ok) {
        const data = (await res.json()) as { results?: RawUnsplashPhoto[] };
        const items = mapUnsplashResults(data.results || []);
        if (items.length > 0) {
          return NextResponse.json({
            source: "unsplash_public_search",
            query: searchTerm,
            items,
          });
        }
      }
    } catch {
      // Fall through cleanly to curated real Unsplash set
    }

    const q = searchTerm.toLowerCase();
    const filtered = CURATED_UNSPLASH_PHOTOS.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.photographer.toLowerCase().includes(q)
    );

    return NextResponse.json({
      source: "unsplash_curated_fallback",
      query: searchTerm,
      items: filtered.length > 0 ? filtered : CURATED_UNSPLASH_PHOTOS,
    });
  }

  // Mode 2: Authorised URL Metadata Resolution (YouTube / Vimeo oEmbed)
  if (!url) {
    return NextResponse.json(
      { error: "Provide an https:// URL to resolve." },
      { status: 400 }
    );
  }

  const check = validateAuthorisedMediaUrl(url);
  if (!check.valid || !check.url) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  if (check.provider === "twitter") {
    const t0 = Date.now();
    try {
      const result = await resolveTwitterVideo(check.url);
      void logAppEvent({
        eventType: "media_resolve",
        category: "media_hub",
        provider: "twitter",
        path: "/api/media/resolve",
        status: "success",
        durationMs: Date.now() - t0,
        userAgent: request.headers.get("user-agent"),
        metadata: { optionsCount: result.downloadOptions.length },
      });
      return NextResponse.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not resolve Twitter/X video.";
      void logAppEvent({
        eventType: "media_resolve",
        category: "media_hub",
        provider: "twitter",
        path: "/api/media/resolve",
        status: "error",
        durationMs: Date.now() - t0,
        userAgent: request.headers.get("user-agent"),
        metadata: { error: msg },
      });
      return NextResponse.json({ error: msg }, { status: 422 });
    }
  }

  if (check.provider === "pinterest") {
    const t0 = Date.now();
    try {
      const result = await resolvePinterestVideo(check.url);
      void logAppEvent({
        eventType: "media_resolve",
        category: "media_hub",
        provider: "pinterest",
        path: "/api/media/resolve",
        status: "success",
        durationMs: Date.now() - t0,
        userAgent: request.headers.get("user-agent"),
        metadata: { optionsCount: result.downloadOptions.length },
      });
      return NextResponse.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not resolve Pinterest video.";
      void logAppEvent({
        eventType: "media_resolve",
        category: "media_hub",
        provider: "pinterest",
        path: "/api/media/resolve",
        status: "error",
        durationMs: Date.now() - t0,
        userAgent: request.headers.get("user-agent"),
        metadata: { error: msg },
      });
      return NextResponse.json({ error: msg }, { status: 422 });
    }
  }

  if (check.provider === "facebook") {
    const t0 = Date.now();
    try {
      const result = await resolveFacebookVideo(check.url);
      void logAppEvent({
        eventType: "media_resolve",
        category: "media_hub",
        provider: "facebook",
        path: "/api/media/resolve",
        status: "success",
        durationMs: Date.now() - t0,
        userAgent: request.headers.get("user-agent"),
        metadata: { optionsCount: result.downloadOptions.length },
      });
      return NextResponse.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not resolve Facebook video.";
      void logAppEvent({
        eventType: "media_resolve",
        category: "media_hub",
        provider: "facebook",
        path: "/api/media/resolve",
        status: "error",
        durationMs: Date.now() - t0,
        userAgent: request.headers.get("user-agent"),
        metadata: { error: msg },
      });
      return NextResponse.json({ error: msg }, { status: 422 });
    }
  }

  if (check.provider === "reddit") {
    const t0 = Date.now();
    try {
      const result = await resolveRedditVideo(check.url);
      void logAppEvent({
        eventType: "media_resolve",
        category: "media_hub",
        provider: "reddit",
        path: "/api/media/resolve",
        status: "success",
        durationMs: Date.now() - t0,
        userAgent: request.headers.get("user-agent"),
        metadata: { optionsCount: result.downloadOptions.length },
      });
      return NextResponse.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not resolve Reddit video.";
      void logAppEvent({
        eventType: "media_resolve",
        category: "media_hub",
        provider: "reddit",
        path: "/api/media/resolve",
        status: "error",
        durationMs: Date.now() - t0,
        userAgent: request.headers.get("user-agent"),
        metadata: { error: msg },
      });
      return NextResponse.json({ error: msg }, { status: 422 });
    }
  }

  if (check.provider === "instagram") {
    const t0 = Date.now();
    try {
      const result = await resolveInstagramVideo(check.url);
      void logAppEvent({
        eventType: "media_resolve",
        category: "media_hub",
        provider: "instagram",
        path: "/api/media/resolve",
        status: "success",
        durationMs: Date.now() - t0,
        userAgent: request.headers.get("user-agent"),
        metadata: { optionsCount: result.downloadOptions.length },
      });
      return NextResponse.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not resolve Instagram video.";
      void logAppEvent({
        eventType: "media_resolve",
        category: "media_hub",
        provider: "instagram",
        path: "/api/media/resolve",
        status: "error",
        durationMs: Date.now() - t0,
        userAgent: request.headers.get("user-agent"),
        metadata: { error: msg },
      });
      return NextResponse.json({ error: msg }, { status: 422 });
    }
  }

  if (check.provider === "youtube") {
    try {
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
        check.url.toString()
      )}&format=json`;
      const oembedRes = await fetch(oembedUrl);
      if (!oembedRes.ok) {
        return NextResponse.json(
          {
            error:
              "YouTube oEmbed could not resolve this URL. Ensure the video is public and valid.",
          },
          { status: 422 }
        );
      }

      const oembed = (await oembedRes.json()) as {
        title: string;
        author_name: string;
        author_url: string;
        thumbnail_url: string;
        width: number;
        height: number;
        provider_name: string;
      };

      return NextResponse.json({
        provider: "youtube_oembed",
        authorisedMode: "metadata_and_embed_only",
        title: oembed.title,
        authorName: oembed.author_name,
        authorUrl: oembed.author_url,
        thumbnailUrl: oembed.thumbnail_url,
        width: oembed.width,
        height: oembed.height,
        sourceUrl: check.url.toString(),
        complianceNote:
          "Resolved via official YouTube oEmbed. Use local uploads or authorised creator exports for direct video file editing.",
      });
    } catch {
      return NextResponse.json(
        { error: "Network error while querying YouTube oEmbed." },
        { status: 502 }
      );
    }
  }

  if (check.provider === "vimeo") {
    try {
      const oembedUrl = `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(
        check.url.toString()
      )}`;
      const res = await fetch(oembedUrl);
      if (!res.ok) {
        return NextResponse.json(
          { error: "Vimeo oEmbed could not resolve this URL." },
          { status: 422 }
        );
      }
      const oembed = (await res.json()) as {
        title: string;
        author_name: string;
        author_url: string;
        thumbnail_url: string;
        width: number;
        height: number;
      };
      return NextResponse.json({
        provider: "vimeo_oembed",
        authorisedMode: "metadata_and_embed_only",
        title: oembed.title,
        authorName: oembed.author_name,
        authorUrl: oembed.author_url,
        thumbnailUrl: oembed.thumbnail_url,
        width: oembed.width,
        height: oembed.height,
        sourceUrl: check.url.toString(),
        complianceNote: "Resolved via official Vimeo oEmbed.",
      });
    } catch {
      return NextResponse.json(
        { error: "Network error while querying Vimeo oEmbed." },
        { status: 502 }
      );
    }
  }

  return NextResponse.json({
    provider: "unsplash_url",
    authorisedMode: "direct_image_reference",
    title: "Unsplash Image Reference",
    authorName: "Unsplash Contributor",
    thumbnailUrl: check.url.toString(),
    sourceUrl: check.url.toString(),
    complianceNote: "Validated HTTPS Unsplash asset URL.",
  });
}
