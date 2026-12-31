import { NextResponse } from "next/server";
import { SaveStudioProjectSchema } from "@/lib/validation/security";
import { getSupabaseServerClient } from "@/server/supabase/server";
import { logAppEvent } from "@/server/analytics/tracker";
import { checkRateLimit, getClientIdentifier } from "@/server/rate-limit";
import type { StudioProject, StudioProjectState } from "@/lib/types";

const ephemeralProjects: StudioProject[] = [];

export async function GET() {
  const supabase = await getSupabaseServerClient();
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data, error } = await supabase
        .from("studio_projects")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(30);

      if (!error && data) {
        return NextResponse.json({
          storage: "supabase",
          projects: data.map((row) => ({
            id: row.id,
            name: row.name,
            presetKey: row.preset_key,
            canvasWidth: row.canvas_width,
            canvasHeight: row.canvas_height,
            stateJson: row.state_json as StudioProjectState,
            updatedAt: row.updated_at,
          })),
        });
      }
    }
  }

  return NextResponse.json({
    storage: "local_ephemeral",
    projects: ephemeralProjects,
  });
}

export async function POST(request: Request) {
  const rl = checkRateLimit(`projects_save:${getClientIdentifier(request)}`);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = SaveStudioProjectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid project payload." },
      { status: 400 }
    );
  }

  const { name, presetKey, canvasWidth, canvasHeight, stateJson } = parsed.data;
  const supabase = await getSupabaseServerClient();

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data, error } = await supabase
        .from("studio_projects")
        .insert({
          user_id: user.id,
          name,
          preset_key: presetKey,
          canvas_width: canvasWidth,
          canvas_height: canvasHeight,
          state_json: stateJson,
        })
        .select("*")
        .single();

      if (!error && data) {
        void logAppEvent({
          eventType: "studio_project_saved",
          category: "creative_studio",
          provider: presetKey,
          path: "/api/projects",
          status: "success",
          userId: user.id,
          userEmail: user.email ?? null,
          userAgent: request.headers.get("user-agent"),
          metadata: { name, canvasWidth, canvasHeight },
        });
        return NextResponse.json(
          {
            storage: "supabase",
            project: {
              id: data.id,
              name: data.name,
              presetKey: data.preset_key,
              canvasWidth: data.canvas_width,
              canvasHeight: data.canvas_height,
              stateJson: data.state_json as StudioProjectState,
              updatedAt: data.updated_at,
            },
          },
          { status: 201 }
        );
      }
    }
  }

  const project: StudioProject = {
    id: crypto.randomUUID(),
    name,
    presetKey,
    canvasWidth,
    canvasHeight,
    stateJson: stateJson as unknown as StudioProjectState,
    updatedAt: new Date().toISOString(),
  };

  ephemeralProjects.unshift(project);
  void logAppEvent({
    eventType: "studio_project_saved",
    category: "creative_studio",
    provider: presetKey,
    path: "/api/projects",
    status: "success",
    userAgent: request.headers.get("user-agent"),
    metadata: { name, canvasWidth, canvasHeight },
  });
  return NextResponse.json(
    { storage: "local_ephemeral", project },
    { status: 201 }
  );
}
