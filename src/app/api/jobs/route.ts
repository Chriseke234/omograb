import { NextResponse } from "next/server";
import { CreateJobRequestSchema } from "@/lib/validation/security";
import {
  createProcessingJob,
  listProcessingJobs,
} from "@/server/jobs/job-runner";
import { logAppEvent } from "@/server/analytics/tracker";
import { checkRateLimit, getClientIdentifier } from "@/server/rate-limit";

export async function GET() {
  const result = await listProcessingJobs();
  return NextResponse.json(result);
}

export async function POST(request: Request) {
  const rl = checkRateLimit(`jobs_create:${getClientIdentifier(request)}`);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many job requests. Slow down briefly." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = CreateJobRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid job payload." },
      { status: 400 }
    );
  }

  const created = await createProcessingJob(parsed.data);
  void logAppEvent({
    eventType: "job_created",
    category: parsed.data.jobType,
    provider: parsed.data.engine,
    path: "/api/jobs",
    status: parsed.data.status === "failed" ? "error" : "success",
    userAgent: request.headers.get("user-agent"),
    metadata: { title: parsed.data.title, jobType: parsed.data.jobType },
  });
  return NextResponse.json(created, { status: 201 });
}
