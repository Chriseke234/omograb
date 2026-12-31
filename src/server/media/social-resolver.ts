/**
 * Server-side public video resolver for Twitter/X, Facebook, and Pinterest.
 * Extracts publicly accessible MP4 streams and thumbnails without pretending
 * private or login-gated posts can be downloaded.
 */

export interface VideoDownloadOption {
  label: string;
  quality: string;
  format: "mp4";
  directUrl: string;
  downloadUrl: string;
}

export interface SocialVideoResult {
  provider: "twitter" | "facebook" | "pinterest";
  title: string;
  authorName: string;
  thumbnailUrl: string;
  sourceUrl: string;
  downloadOptions: VideoDownloadOption[];
  note?: string;
}

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7",
  "Accept-Language": "en-US,en;q=0.9",
};

function buildProxyUrl(directUrl: string, baseName: string): string {
  const safeName =
    baseName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "omograb-video";
  return `/api/media/download?url=${encodeURIComponent(
    directUrl
  )}&filename=${encodeURIComponent(`${safeName}.mp4`)}`;
}

function unescapeJsonUrl(raw: string): string {
  return raw
    .replace(/\\u0026/gi, "&")
    .replace(/\\u002F/gi, "/")
    .replace(/\\\//g, "/")
    .replace(/&amp;/g, "&");
}

function extractMetaContent(html: string, prop: string): string | null {
  const escaped = prop.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
      "i"
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
      "i"
    ),
  ];
  for (const rx of patterns) {
    const m = html.match(rx);
    if (m?.[1]) return unescapeJsonUrl(m[1]);
  }
  return null;
}

/**
 * Computes Twitter's public syndication token for a numeric tweet ID.
 */
function computeTwitterSyndicationToken(tweetId: string): string {
  return ((Number(tweetId) / 1e15) * Math.PI)
    .toString(36)
    .replace(/(0+|\.)/g, "");
}

export async function resolveTwitterVideo(
  url: URL
): Promise<SocialVideoResult> {
  const match = url.pathname.match(/\/status(?:es)?\/(\d+)/i);
  if (!match?.[1]) {
    throw new Error(
      "Could not find a post ID in this Twitter/X link. Paste a direct post URL (e.g. https://x.com/user/status/...)."
    );
  }
  const tweetId = match[1];
  const token = computeTwitterSyndicationToken(tweetId);

  const synUrl = `https://cdn.syndication.twimg.com/tweet-result?id=${tweetId}&lang=en&token=${encodeURIComponent(
    token
  )}`;
  const res = await fetch(synUrl, {
    headers: {
      "User-Agent": BROWSER_HEADERS["User-Agent"],
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(
      "Could not load this Twitter/X post. It may be private, deleted, or age-restricted."
    );
  }

  const data = (await res.json()) as {
    text?: string;
    user?: { name?: string; screen_name?: string };
    video?: {
      poster?: string;
      variants?: Array<{ type?: string; src?: string }>;
    };
    mediaDetails?: Array<{
      type?: string;
      media_url_https?: string;
      video_info?: {
        variants?: Array<{
          bitrate?: number;
          content_type?: string;
          url?: string;
        }>;
      };
    }>;
  };

  const title = (data.text || `X Post ${tweetId}`).slice(0, 120);
  const authorName = data.user?.name
    ? `${data.user.name} (@${data.user.screen_name || "x"})`
    : "X Creator";

  const mp4Candidates: Array<{ url: string; bitrate: number }> = [];
  let poster = data.video?.poster || "";

  // Collect variants from mediaDetails (has exact bitrates)
  for (const media of data.mediaDetails || []) {
    if (!poster && media.media_url_https) {
      poster = media.media_url_https;
    }
    for (const v of media.video_info?.variants || []) {
      if (v.content_type === "video/mp4" && v.url) {
        mp4Candidates.push({ url: v.url, bitrate: v.bitrate || 0 });
      }
    }
  }

  // Fallback to top-level video.variants
  if (mp4Candidates.length === 0 && data.video?.variants) {
    for (const v of data.video.variants) {
      if (v.type === "video/mp4" && v.src) {
        mp4Candidates.push({ url: v.src, bitrate: 0 });
      }
    }
  }

  // Deduplicate & sort highest quality first
  const seen = new Set<string>();
  const unique = mp4Candidates
    .sort((a, b) => b.bitrate - a.bitrate)
    .filter((item) => {
      if (seen.has(item.url)) return false;
      seen.add(item.url);
      return true;
    });

  const downloadOptions: VideoDownloadOption[] = unique.map((item, idx) => {
    const dimMatch = item.url.match(/\/(\d+x\d+)\//);
    const qualityLabel = dimMatch?.[1]
      ? dimMatch[1]
      : idx === 0
        ? "HD"
        : idx === unique.length - 1
          ? "SD"
          : `Quality ${idx + 1}`;
    return {
      label: `Download MP4 (${qualityLabel})`,
      quality: qualityLabel,
      format: "mp4",
      directUrl: item.url,
      downloadUrl: buildProxyUrl(item.url, `x-${tweetId}-${qualityLabel}`),
    };
  });

  return {
    provider: "twitter",
    title,
    authorName,
    thumbnailUrl: poster,
    sourceUrl: url.toString(),
    downloadOptions,
    note:
      downloadOptions.length === 0
        ? "This post does not contain a downloadable public video."
        : undefined,
  };
}

export async function resolvePinterestVideo(
  url: URL
): Promise<SocialVideoResult> {
  const res = await fetch(url.toString(), {
    headers: BROWSER_HEADERS,
    redirect: "follow",
  });

  if (!res.ok) {
    throw new Error("Could not load this Pinterest pin.");
  }

  const finalUrl = new URL(res.url);
  if (!finalUrl.hostname.toLowerCase().includes("pinterest.")) {
    throw new Error("Redirected link is not a valid Pinterest page.");
  }

  const html = await res.text();
  const title =
    extractMetaContent(html, "og:title") ||
    extractMetaContent(html, "twitter:title") ||
    "Pinterest Video";
  const poster =
    extractMetaContent(html, "og:image") ||
    extractMetaContent(html, "twitter:image:src") ||
    "";

  const mp4Matches = new Set<string>();

  // 1. Direct og:video meta tag
  const ogVideo = extractMetaContent(html, "og:video");
  if (ogVideo && ogVideo.includes(".mp4")) {
    mp4Matches.add(ogVideo);
  }

  // 2. Embedded Pinterest video CDN MP4 URLs (v1.pinimg.com / v.pinimg.com)
  const pinMp4Regex =
    /https:\\?\/\\?\/v[0-9]*\.pinimg\.com\\?\/videos\\?\/[^"'\s\\]+\.mp4/gi;
  const found = html.match(pinMp4Regex) || [];
  for (const raw of found) {
    mp4Matches.add(unescapeJsonUrl(raw));
  }

  // Prefer 720p / highest resolution MP4s first
  const sorted = Array.from(mp4Matches).sort((a, b) => {
    const score = (u: string) =>
      u.includes("720p") ? 3 : u.includes("expMp4") ? 2 : 1;
    return score(b) - score(a);
  });

  const downloadOptions: VideoDownloadOption[] = sorted
    .slice(0, 3)
    .map((directUrl, idx) => {
      const quality = directUrl.includes("720p")
        ? "720p HD"
        : idx === 0
          ? "HD"
          : "SD";
      return {
        label: `Download MP4 (${quality})`,
        quality,
        format: "mp4",
        directUrl,
        downloadUrl: buildProxyUrl(directUrl, `pinterest-${quality}`),
      };
    });

  return {
    provider: "pinterest",
    title: title.slice(0, 120),
    authorName: "Pinterest Pin",
    thumbnailUrl: poster,
    sourceUrl: finalUrl.toString(),
    downloadOptions,
    note:
      downloadOptions.length === 0
        ? "No downloadable MP4 video was found on this pin (it may be an image-only pin)."
        : undefined,
  };
}

export async function resolveFacebookVideo(
  url: URL
): Promise<SocialVideoResult> {
  const res = await fetch(url.toString(), {
    headers: {
      ...BROWSER_HEADERS,
      "Sec-Fetch-Mode": "navigate",
    },
    redirect: "follow",
  });

  if (!res.ok) {
    throw new Error("Could not load this Facebook video page.");
  }

  const finalUrl = new URL(res.url);
  const host = finalUrl.hostname.toLowerCase();
  if (!host.includes("facebook.com") && host !== "fb.watch") {
    throw new Error("Redirected link is not a valid Facebook page.");
  }

  const html = await res.text();
  const title =
    extractMetaContent(html, "og:title") ||
    extractMetaContent(html, "twitter:title") ||
    "Facebook Video";
  const poster = extractMetaContent(html, "og:image") || "";

  const candidates: Array<{ url: string; quality: string }> = [];

  const hdPatterns = [
    /"browser_native_hd_url":"(https:[^"]+)"/i,
    /"playable_url_quality_hd":"(https:[^"]+)"/i,
    /"hd_src":"(https:[^"]+)"/i,
  ];
  for (const rx of hdPatterns) {
    const m = html.match(rx);
    if (m?.[1]) {
      candidates.push({ url: unescapeJsonUrl(m[1]), quality: "HD" });
      break;
    }
  }

  const sdPatterns = [
    /"browser_native_sd_url":"(https:[^"]+)"/i,
    /"playable_url":"(https:[^"]+)"/i,
    /"sd_src":"(https:[^"]+)"/i,
  ];
  for (const rx of sdPatterns) {
    const m = html.match(rx);
    if (m?.[1]) {
      candidates.push({ url: unescapeJsonUrl(m[1]), quality: "SD" });
      break;
    }
  }

  const ogVideo = extractMetaContent(html, "og:video");
  if (ogVideo && ogVideo.includes(".fbcdn.net")) {
    candidates.push({ url: ogVideo, quality: "Standard" });
  }

  const seen = new Set<string>();
  const downloadOptions: VideoDownloadOption[] = candidates
    .filter((c) => {
      if (!c.url.startsWith("https://") || seen.has(c.url)) return false;
      seen.add(c.url);
      return true;
    })
    .map((c) => ({
      label: `Download MP4 (${c.quality})`,
      quality: c.quality,
      format: "mp4",
      directUrl: c.url,
      downloadUrl: buildProxyUrl(c.url, `facebook-${c.quality}`),
    }));

  return {
    provider: "facebook",
    title: title.slice(0, 120),
    authorName: "Facebook Video",
    thumbnailUrl: poster,
    sourceUrl: finalUrl.toString(),
    downloadOptions,
    note:
      downloadOptions.length === 0
        ? "This Facebook video is private or requires login, so a direct MP4 stream is not publicly accessible."
        : undefined,
  };
}
