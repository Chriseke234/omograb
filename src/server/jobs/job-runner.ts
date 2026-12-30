import type { JobStatus, JobType, ProcessingJob } from "@/lib/types";
import { getSupabaseServerClient } from "@/server/supabase/server";

const ephemeralJobs: ProcessingJob[] = [];

export async function listProcessingJobs(): Promise<{
  jobs: ProcessingJob[];
  storage: "supabase" | "local_ephemeral";
}> {
  const supabase = await getSupabaseServerClient();

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data, error } = await supabase
        .from("processing_jobs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);

      if (!error && data) {
        return {
          storage: "supabase",
          jobs: data.map((row) => ({
            id: row.id,
            jobType: row.job_type as JobType,
            status: row.status as JobStatus,
            progress: row.progress ?? 0,
            engine: row.engine ?? "local_browser",
            title:
              (row.input_params as Record<string, unknown>)?.title?.toString() ||
              row.job_type,
            inputParams: (row.input_params as Record<string, unknown>) ?? {},
            outputResult: (row.output_result as Record<string, unknown>) ?? {},
            errorMessage: row.error_message ?? undefined,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          })),
        };
      }
    }
  }

  return {
    storage: "local_ephemeral",
    jobs: ephemeralJobs.slice(0, 50),
  };
}

export async function createProcessingJob(input: {
  jobType: JobType;
  title: string;
  engine: string;
  status: JobStatus;
  progress: number;
  inputParams: Record<string, unknown>;
  outputResult?: Record<string, unknown>;
}): Promise<{
  job: ProcessingJob;
  storage: "supabase" | "local_ephemeral";
}> {
  const now = new Date().toISOString();
  const supabase = await getSupabaseServerClient();

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data, error } = await supabase
        .from("processing_jobs")
        .insert({
          user_id: user.id,
          job_type: input.jobType,
          status: input.status,
          progress: input.progress,
          engine: input.engine,
          input_params: { ...input.inputParams, title: input.title },
          output_result: input.outputResult ?? {},
        })
        .select("*")
        .single();

      if (!error && data) {
        return {
          storage: "supabase",
          job: {
            id: data.id,
            jobType: data.job_type as JobType,
            status: data.status as JobStatus,
            progress: data.progress,
            engine: data.engine,
            title: input.title,
            inputParams: input.inputParams,
            outputResult: input.outputResult,
            createdAt: data.created_at,
            updatedAt: data.updated_at,
          },
        };
      }
    }
  }

  const job: ProcessingJob = {
    id: crypto.randomUUID(),
    jobType: input.jobType,
    status: input.status,
    progress: input.progress,
    engine: input.engine,
    title: input.title,
    inputParams: input.inputParams,
    outputResult: input.outputResult,
    createdAt: now,
    updatedAt: now,
  };

  ephemeralJobs.unshift(job);
  if (ephemeralJobs.length > 100) {
    ephemeralJobs.length = 100;
  }

  return {
    storage: "local_ephemeral",
    job,
  };
}
