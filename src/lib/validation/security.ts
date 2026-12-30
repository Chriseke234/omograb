import { z } from "zod";

/**
 * Allowed hostnames for authorised media metadata/oEmbed resolution.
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

export function validateAuthorisedMediaUrl(rawUrl: string): {
  valid: boolean;
  url?: URL;
  provider?: "youtube" | "vimeo" | "unsplash";
  error?: string;
} {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, error: "Enter a valid https:// media URL." };
  }

  if (parsed.protocol !== "https:") {
    return { valid: false, error: "Only HTTPS URLs are permitted." };
  }

  const host = parsed.hostname.toLowerCase();

  for (const pattern of PRIVATE_IP_PATTERNS) {
    if (pattern.test(host)) {
      return {
        valid: false,
        error: "Private or local network hosts are blocked for security.",
      };
    }
  }

  if (!ALLOWED_MEDIA_HOSTS.has(host)) {
    return {
      valid: false,
      error:
        "Host is not in the authorised integration allowlist (YouTube, Vimeo, Unsplash).",
    };
  }

  if (host.includes("youtu")) {
    return { valid: true, url: parsed, provider: "youtube" };
  }
  if (host.includes("vimeo")) {
    return { valid: true, url: parsed, provider: "vimeo" };
  }
  return { valid: true, url: parsed, provider: "unsplash" };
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
