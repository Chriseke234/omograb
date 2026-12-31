import { NextResponse } from "next/server";
import { validateDownloadMediaUrl } from "@/lib/validation/security";
import { logAppEvent } from "@/server/analytics/tracker";
import { checkRateLimit, getClientIdentifier } from "@/server/rate-limit";

function inferProviderFromHost(host: string): string {
  if (host.includes("twimg.com")) return "twitter";
  if (host.includes("pinimg.com")) return "pinterest";
  if (host.includes("cdninstagram.com")) return "instagram";
  if (host.includes("fbcdn.net")) return "facebook";
  if (host.includes("redd.it") || host.includes("reddit")) return "reddit";
  if (host.includes("unsplash.com")) return "unsplash";
  return "other";
}

/**
 * Streams validated public MP4 files from Twitter/X, Pinterest, Facebook, Reddit, and Instagram CDNs
 * with Content-Disposition: attachment so browsers download directly.
 */
export async function GET(request: Request) {
  const rl = checkRateLimit(
    `media_download:${getClientIdentifier(request)}`,
    30,
    60_000
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many download requests. Please wait a moment." },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawUrl = searchParams.get("url") || "";
  const rawFilename = searchParams.get("filename") || "omograb-video.mp4";

  const check = validateDownloadMediaUrl(rawUrl);
  if (!check.valid || !check.url) {
    return NextResponse.json(
      { error: check.error || "Invalid download link." },
      { status: 400 }
    );
  }

  const safeFilename =
    rawFilename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) ||
    "omograb-video.mp4";

  try {
    const upstreamHeaders: Record<string, string> = {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "*/*",
    };
    const downloadHost = check.url.hostname.toLowerCase();
    if (downloadHost.endsWith(".fbcdn.net")) {
      upstreamHeaders.Referer = "https://www.facebook.com/";
    } else if (downloadHost.endsWith(".cdninstagram.com")) {
      upstreamHeaders.Referer = "https://www.instagram.com/";
    } else if (
      downloadHost === "v.redd.it" ||
      downloadHost.endsWith(".redd.it") ||
      downloadHost.endsWith(".redditmedia.com")
    ) {
      upstreamHeaders.Referer = "https://www.reddit.com/";
    }

    const upstream = await fetch(check.url.toString(), {
      headers: upstreamHeaders,
      redirect: "follow",
    });

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { error: "Video stream could not be fetched from source." },
        { status: 502 }
      );
    }

    const contentType =
      upstream.headers.get("content-type") || "video/mp4";
    if (
      !contentType.startsWith("video/") &&
      !contentType.startsWith("image/") &&
      !contentType.startsWith("application/octet-stream")
    ) {
      return NextResponse.json(
        { error: "Source URL did not return a downloadable media stream." },
        { status: 422 }
      );
    }

    const headers = new Headers();
    headers.set("Content-Type", contentType);
    headers.set(
      "Content-Disposition",
      `attachment; filename="${safeFilename}"`
    );
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) {
      headers.set("Content-Length", contentLength);
    }
    headers.set("Cache-Control", "private, max-age=300");

    void logAppEvent({
      eventType: "media_download",
      category: "media_hub",
      provider: inferProviderFromHost(downloadHost),
      path: "/api/media/download",
      status: "success",
      userAgent: request.headers.get("user-agent"),
      metadata: { filename: safeFilename, contentType },
    });

    return new NextResponse(upstream.body, {
      status: 200,
      headers,
    });
  } catch {
    return NextResponse.json(
      { error: "Network error while streaming video." },
      { status: 502 }
    );
  }
}
