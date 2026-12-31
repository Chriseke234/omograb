import { NextResponse } from "next/server";
import { z } from "zod";
import { logAppEvent } from "@/server/analytics/tracker";
import { checkRateLimit, getClientIdentifier } from "@/server/rate-limit";

const TrackEventSchema = z.object({
  eventType: z.enum(["page_view", "pwa_install", "tool_action", "ui_error"]),
  category: z.string().min(1).max(40).default("navigation"),
  provider: z.string().max(40).optional(),
  path: z.string().max(240).optional(),
  status: z.enum(["success", "error", "info"]).default("info"),
  metadata: z.record(z.unknown()).optional(),
});

export async function POST(request: Request) {
  const rl = checkRateLimit(
    `analytics_track:${getClientIdentifier(request)}`,
    120,
    60_000
  );
  if (!rl.allowed) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const parsed = TrackEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  await logAppEvent({
    eventType: parsed.data.eventType,
    category: parsed.data.category,
    provider: parsed.data.provider ?? null,
    path: parsed.data.path ?? null,
    status: parsed.data.status,
    userAgent: request.headers.get("user-agent"),
    metadata: parsed.data.metadata ?? {},
  });

  return NextResponse.json({ ok: true }, { status: 202 });
}
