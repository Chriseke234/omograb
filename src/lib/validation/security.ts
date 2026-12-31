import { z } from "zod";

/**
 * Allowed hostnames for media metadata & video resolution.
 * Prevents Server-Side Request Forgery (SSRF) against internal or arbitrary hosts.
 */
const ALLOWED_MEDIA_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "vimeo.com",
  "www.vimeo.com",
  "unsplash.com",
  "www.unsplash.com",
  "images.unsplash.com",
  "twitter.com",
  "www.twitter.com",
  "mobile.twitter.com",
  "x.com",
  "www.x.com",
  "facebook.com",
  "www.facebook.com",
  "m.facebook.com",
  "mbasic.facebook.com",
  "web.facebook.com",
  "l.facebook.com",
  "business.facebook.com",
  "fb.com",
  "www.fb.com",
  "fb.watch",
  "www.fb.watch",
  "pinterest.com",
  "www.pinterest.com",
  "in.pinterest.com",
  "uk.pinterest.com",
  "pin.it",
  "reddit.com",
  "www.reddit.com",
  "old.reddit.com",
  "new.reddit.com",
  "m.reddit.com",
  "np.reddit.com",
  "redd.it",
  "v.redd.it",
  "instagram.com",
  "www.instagram.com",
  "m.instagram.com",
  "instagr.am",
  "www.instagr.am",
]);

const PRIVATE_IP_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^fc00:/i,
  /^fe80:/i,
];

const ALLOWED_DOWNLOAD_CDN_PATTERNS = [
  /^video\.twimg\.com$/i,
  /^pbs\.twimg\.com$/i,
  /^[a-z0-9-]+\.pinimg\.com$/i,
  /^v\.pinimg\.com$/i,
  /^[a-z0-9.-]+\.fbcdn\.net$/i,
  /^[a-z0-9.-]+\.cdninstagram\.com$/i,
  /^v\.redd\.it$/i,
  /^[a-z0-9.-]+\.redd\.it$/i,
  /^[a-z0-9.-]+\.redditmedia\.com$/i,
  /^[a-z0-9.-]+\.redditstatic\.com$/i,
  /^images\.unsplash\.com$/i,
];

export type MediaProvider =
  | "youtube"
  | "vimeo"
  | "unsplash"
  | "twitter"
  | "facebook"
  | "pinterest"
  | "reddit"
  | "instagram";

export function validateAuthorisedMediaUrl(rawUrl: string): {
  valid: boolean;
  url?: URL;
  provider?: MediaProvider;
  error?: string;
} {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, error: "Enter a valid https:// media link." };
  }

  if (parsed.protocol !== "https:") {
    return { valid: false, error: "Only HTTPS links are supported." };
  }

  const host = parsed.hostname.toLowerCase();

  for (const pattern of PRIVATE_IP_PATTERNS) {
    if (pattern.test(host)) {
      return {
        valid: false,
        error: "Local or private network addresses are not allowed.",
      };
    }
  }

  if (!ALLOWED_MEDIA_HOSTS.has(host)) {
    return {
      valid: false,
      error:
        "Supported links: Twitter/X, Facebook, Pinterest, Reddit, Instagram, YouTube, Vimeo, and Unsplash.",
    };
  }

  if (host.includes("youtu")) {
    return { valid: true, url: parsed, provider: "youtube" };
  }
  if (host.includes("vimeo")) {
    return { valid: true, url: parsed, provider: "vimeo" };
  }
  if (host === "x.com" || host === "www.x.com" || host.includes("twitter.com")) {
    return { valid: true, url: parsed, provider: "twitter" };
  }
  if (
    host.includes("facebook.com") ||
    host === "fb.watch" ||
    host === "www.fb.watch" ||
    host === "fb.com" ||
    host === "www.fb.com"
  ) {
    return { valid: true, url: parsed, provider: "facebook" };
  }
  if (host.includes("pinterest.com") || host === "pin.it") {
    return { valid: true, url: parsed, provider: "pinterest" };
  }
  if (host.includes("reddit.com") || host === "redd.it" || host === "v.redd.it") {
    return { valid: true, url: parsed, provider: "reddit" };
  }
  if (host.includes("instagram.com") || host.includes("instagr.am")) {
    return { valid: true, url: parsed, provider: "instagram" };
  }
  return { valid: true, url: parsed, provider: "unsplash" };
}

/**
 * Validates direct media CDN URLs before streaming them through /api/media/download.
 */
export function validateDownloadMediaUrl(rawUrl: string): {
  valid: boolean;
  url?: URL;
  error?: string;
} {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, error: "Invalid media download URL." };
  }

  if (parsed.protocol !== "https:") {
    return { valid: false, error: "Only HTTPS media URLs can be downloaded." };
  }

  const host = parsed.hostname.toLowerCase();
  for (const pattern of PRIVATE_IP_PATTERNS) {
    if (pattern.test(host)) {
      return { valid: false, error: "Blocked private host." };
    }
  }

  const allowed = ALLOWED_DOWNLOAD_CDN_PATTERNS.some((rx) => rx.test(host));
  if (!allowed) {
    return {
      valid: false,
      error: "Media host is not an allowed video CDN.",
    };
  }

  return { valid: true, url: parsed };
}

export const ResolveMediaRequestSchema = z.object({
  mode: z.enum(["url", "unsplash_search"]),
  url: z.string().max(2048).optional(),
  query: z.string().min(1).max(120).optional(),
});

export const CreateJobRequestSchema = z.object({
  jobType: z.enum([
    "image_convert",
    "video_trim",
    "frame_extract",
    "audio_extract",
    "ai_clip_analyze",
    "studio_render",
    "media_import",
  ]),
  title: z.string().min(1).max(160),
  engine: z.string().min(1).max(64).default("local_browser"),
  status: z.enum(["queued", "processing", "completed", "failed"]).default("completed"),
  progress: z.number().int().min(0).max(100).default(100),
  inputParams: z.record(z.unknown()).default({}),
  outputResult: z.record(z.unknown()).optional(),
});

export const AnalyzeClipsRequestSchema = z.object({
  fileName: z.string().min(1).max(200),
  durationSeconds: z.number().positive().max(14400),
  transcriptHint: z.string().max(8000).optional(),
  acousticPeaks: z
    .array(
      z.object({
        startSeconds: z.number().min(0),
        endSeconds: z.number().positive(),
        energyScore: z.number().min(0).max(100),
      })
    )
    .max(20),
});

export const SaveStudioProjectSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(120),
  presetKey: z.string().min(1).max(40),
  canvasWidth: z.number().int().min(200).max(4096),
  canvasHeight: z.number().int().min(200).max(4096),
  stateJson: z.record(z.unknown()),
});
