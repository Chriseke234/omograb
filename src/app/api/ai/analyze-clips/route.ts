import { NextResponse } from "next/server";
import { AnalyzeClipsRequestSchema } from "@/lib/validation/security";
import { checkRateLimit, getClientIdentifier } from "@/server/rate-limit";
import type { ClipSegment } from "@/lib/types";

export async function POST(request: Request) {
  const rl = checkRateLimit(`ai_clips:${getClientIdentifier(request)}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit reached for AI Clipping analysis." },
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

  const { fileName, durationSeconds, transcriptHint, acousticPeaks } = parsed.data;
  const geminiKey = process.env.GEMINI_API_KEY;

  // Attempt live Gemini semantic scoring when GEMINI_API_KEY is configured
  if (geminiKey && acousticPeaks.length > 0) {
    try {
      const prompt = [
        `You are a short-form video editor analyzing "${fileName}" (${durationSeconds.toFixed(1)}s).`,
        transcriptHint ? `Context/Transcript notes: ${transcriptHint}` : "",
        `Acoustic energy windows: ${JSON.stringify(acousticPeaks)}`,
        `Return ONLY a JSON array of objects with keys: title (string, <=45 chars), captionText (string, <=80 chars), energyScore (number 60-99). Match array length to acousticPeaks.`,
      ]
        .filter(Boolean)
        .join("\n");

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          geminiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json" },
          }),
        }
      );

      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const parsedArray = JSON.parse(rawText) as Array<{
            title?: string;
            captionText?: string;
            energyScore?: number;
          }>;

          const segments: ClipSegment[] = acousticPeaks.map((peak, idx) => ({
            id: `clip-${idx + 1}`,
            title: parsedArray[idx]?.title || `Highlight Moment #${idx + 1}`,
            startSeconds: peak.startSeconds,
            endSeconds: peak.endSeconds,
            energyScore: Math.round(
              parsedArray[idx]?.energyScore ?? peak.energyScore
            ),
            captionText:
              parsedArray[idx]?.captionText ||
              `Peak segment ${idx + 1} (${peak.startSeconds.toFixed(1)}s)`,
            focalX: 0.5,
            engineSource: "gemini_ai",
          }));

          return NextResponse.json({
            engine: "gemini_ai",
            note: "Scored and titled via live Google Gemini API.",
            segments,
          });
        }
      }
    } catch {
      // Fall through cleanly to local acoustic engine
    }
  }

  // Deterministic local acoustic highlight engine (honest, real RMS windows)
  const segments: ClipSegment[] = acousticPeaks.map((peak, idx) => ({
    id: `clip-${idx + 1}`,
    title:
      idx === 0
        ? "Primary Energy Peak"
        : `Acoustic Highlight #${idx + 1}`,
    startSeconds: peak.startSeconds,
    endSeconds: peak.endSeconds,
    energyScore: peak.energyScore,
    captionText: transcriptHint
      ? transcriptHint.slice(0, 72)
      : `High-energy moment detected at ${peak.startSeconds.toFixed(1)}s`,
    focalX: 0.5,
    engineSource: "acoustic_local",
  }));

  return NextResponse.json({
    engine: "acoustic_local",
    note: "Analyzed via real Web Audio RMS peak detection. Add GEMINI_API_KEY in .env.local for AI semantic hook titling.",
    segments,
  });
}
