import { NextResponse } from "next/server";
import { AnalyzeClipsRequestSchema } from "@/lib/validation/security";
import { logAppEvent } from "@/server/analytics/tracker";
import { checkRateLimit, getClientIdentifier } from "@/server/rate-limit";
import type { ClipSegment } from "@/lib/types";

interface ScoredClipMetadata {
  title?: string;
  captionText?: string;
  energyScore?: number;
}

async function scoreClipsWithDeepSeek(
  apiKey: string,
  fileName: string,
  durationSeconds: number,
  transcriptHint: string | undefined,
  acousticPeaks: Array<{
    startSeconds: number;
    endSeconds: number;
    energyScore: number;
  }>
): Promise<ScoredClipMetadata[] | null> {
  const prompt = [
    `You are a short-form video editor analyzing "${fileName}" (${durationSeconds.toFixed(1)}s).`,
    transcriptHint ? `Context/Notes: ${transcriptHint}` : "",
    `Detected highlight windows: ${JSON.stringify(acousticPeaks)}`,
    `Return ONLY a valid JSON object with key "clips" containing an array of length ${acousticPeaks.length}. Each item must have: title (string, <=42 chars), captionText (string, <=76 chars), energyScore (integer 65-99).`,
  ]
    .filter(Boolean)
    .join("\n");

  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
      messages: [
        {
          role: "system",
          content:
            "Return concise, punchy video clip titles and captions as strict JSON only.",
        },
        { role: "user", content: prompt },
      ],
      response_format: { type: "json_object" },
      temperature: 0.4,
    }),
  });

  if (!res.ok) return null;

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content;
  if (!content) return null;

  const parsed = JSON.parse(content) as
    | { clips?: ScoredClipMetadata[] }
    | ScoredClipMetadata[];
  return Array.isArray(parsed) ? parsed : parsed.clips ?? null;
}

export async function POST(request: Request) {
  const rl = checkRateLimit(
    `ai_clips:${getClientIdentifier(request)}`,
    20,
    60_000
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many clip analysis requests. Please wait a moment." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = AnalyzeClipsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid clip payload." },
      { status: 400 }
    );
  }

  const { fileName, durationSeconds, transcriptHint, acousticPeaks } =
    parsed.data;

  // Primary provider: DeepSeek API
  const deepseekKey = process.env.DEEPSEEK_API_KEY;
  if (deepseekKey && acousticPeaks.length > 0) {
    try {
      const scored = await scoreClipsWithDeepSeek(
        deepseekKey,
        fileName,
        durationSeconds,
        transcriptHint,
        acousticPeaks
      );
      if (scored && scored.length > 0) {
        const segments: ClipSegment[] = acousticPeaks.map((peak, idx) => ({
          id: `clip-${idx + 1}`,
          title: scored[idx]?.title || `Highlight #${idx + 1}`,
          startSeconds: peak.startSeconds,
          endSeconds: peak.endSeconds,
          energyScore: Math.round(scored[idx]?.energyScore ?? peak.energyScore),
          captionText:
            scored[idx]?.captionText ||
            `Highlight starting at ${peak.startSeconds.toFixed(1)}s`,
          focalX: 0.5,
          engineSource: "deepseek",
        }));

        void logAppEvent({
          eventType: "ai_clip_analyze",
          category: "ai_clipper",
          provider: "deepseek",
          path: "/api/ai/analyze-clips",
          status: "success",
          userAgent: request.headers.get("user-agent"),
          metadata: { fileName, durationSeconds, clipCount: segments.length },
        });

        return NextResponse.json({
          engine: "deepseek",
          note: "",
          segments,
        });
      }
    } catch {
      // Fall through cleanly to local highlight detection
    }
  }

  // Deterministic local highlight detection
  const segments: ClipSegment[] = acousticPeaks.map((peak, idx) => ({
    id: `clip-${idx + 1}`,
    title: idx === 0 ? "Top Highlight" : `Highlight #${idx + 1}`,
    startSeconds: peak.startSeconds,
    endSeconds: peak.endSeconds,
    energyScore: peak.energyScore,
    captionText: transcriptHint
      ? transcriptHint.slice(0, 72)
      : `Highlight starting at ${peak.startSeconds.toFixed(1)}s`,
    focalX: 0.5,
    engineSource: "acoustic_local",
  }));

  void logAppEvent({
    eventType: "ai_clip_analyze",
    category: "ai_clipper",
    provider: "acoustic_local",
    path: "/api/ai/analyze-clips",
    status: "success",
    userAgent: request.headers.get("user-agent"),
    metadata: { fileName, durationSeconds, clipCount: segments.length },
  });

  return NextResponse.json({
    engine: "acoustic_local",
    note: "",
    segments,
  });
}
