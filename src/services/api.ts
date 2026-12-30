import type {
  ClipSegment,
  IntegrationConnector,
  JobType,
  ProcessingJob,
  StudioProject,
  StudioProjectState,
} from "@/lib/types";

const LOCAL_JOBS_KEY = "omograb_local_jobs_v1";
const LOCAL_PROJECTS_KEY = "omograb_local_projects_v1";

/**
 * Frontend service layer — keeps UI components decoupled from backend routes and storage.
 */

export async function recordJob(payload: {
  jobType: JobType;
  title: string;
  engine: string;
  status?: "queued" | "processing" | "completed" | "failed";
  progress?: number;
  inputParams?: Record<string, unknown>;
  outputResult?: Record<string, unknown>;
}): Promise<ProcessingJob | null> {
  try {
    const res = await fetch("/api/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { job: ProcessingJob; storage: string };
    if (data.storage === "local_ephemeral" && typeof window !== "undefined") {
      const existing = readLocalJobs();
      const updated = [data.job, ...existing].slice(0, 50);
      localStorage.setItem(LOCAL_JOBS_KEY, JSON.stringify(updated));
    }
    return data.job;
  } catch {
    return null;
  }
}

export function readLocalJobs(): ProcessingJob[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_JOBS_KEY);
    return raw ? (JSON.parse(raw) as ProcessingJob[]) : [];
  } catch {
    return [];
  }
}

export async function fetchJobs(): Promise<{
  jobs: ProcessingJob[];
  storage: string;
}> {
  try {
    const res = await fetch("/api/jobs", { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to load jobs");
    const data = (await res.json()) as {
      jobs: ProcessingJob[];
      storage: string;
    };
    if (data.storage === "local_ephemeral") {
      const local = readLocalJobs();
      const merged = [...data.jobs, ...local].filter(
        (job, idx, arr) => arr.findIndex((j) => j.id === job.id) === idx
      );
      return { jobs: merged, storage: data.storage };
    }
    return data;
  } catch {
    return { jobs: readLocalJobs(), storage: "local_browser" };
  }
}

export async function fetchHealthStatus(): Promise<{
  connectors: IntegrationConnector[];
}> {
  const res = await fetch("/api/health", { cache: "no-store" });
  if (!res.ok) throw new Error("Unable to inspect connector status");
  return (await res.json()) as { connectors: IntegrationConnector[] };
}

export async function resolveAuthorisedMedia(payload: {
  mode: "url" | "unsplash_search";
  url?: string;
  query?: string;
}): Promise<Record<string, unknown>> {
  const res = await fetch("/api/media/resolve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      typeof data.error === "string" ? data.error : "Failed to resolve media"
    );
  }
  return data;
}

export async function analyzeClipsApi(payload: {
  fileName: string;
  durationSeconds: number;
  transcriptHint?: string;
  acousticPeaks: {
    startSeconds: number;
    endSeconds: number;
    energyScore: number;
  }[];
}): Promise<{
  engine: "gemini_ai" | "openai_ai" | "acoustic_local";
  segments: ClipSegment[];
  note: string;
}> {
  const res = await fetch("/api/ai/analyze-clips", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Clip analysis failed");
  }
  return data;
}

export async function fetchStudioProjects(): Promise<{
  projects: StudioProject[];
  storage: string;
}> {
  try {
    const res = await fetch("/api/projects", { cache: "no-store" });
    if (!res.ok) throw new Error("Failed");
    const data = (await res.json()) as {
      projects: StudioProject[];
      storage: string;
    };
    if (data.storage === "local_ephemeral" && typeof window !== "undefined") {
      const localRaw = localStorage.getItem(LOCAL_PROJECTS_KEY);
      const local = localRaw ? (JSON.parse(localRaw) as StudioProject[]) : [];
      return { projects: local, storage: "local_browser" };
    }
    return data;
  } catch {
    if (typeof window === "undefined") return { projects: [], storage: "local" };
    const localRaw = localStorage.getItem(LOCAL_PROJECTS_KEY);
    return {
      projects: localRaw ? (JSON.parse(localRaw) as StudioProject[]) : [],
      storage: "local_browser",
    };
  }
}

export async function saveStudioProject(payload: {
  name: string;
  presetKey: string;
  canvasWidth: number;
  canvasHeight: number;
  stateJson: StudioProjectState;
}): Promise<{ project: StudioProject; storage: string }> {
  const res = await fetch("/api/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    project: StudioProject;
    storage: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || "Failed to save studio project");
  }
  if (data.storage === "local_ephemeral" && typeof window !== "undefined") {
    const localRaw = localStorage.getItem(LOCAL_PROJECTS_KEY);
    const local = localRaw ? (JSON.parse(localRaw) as StudioProject[]) : [];
    const updated = [data.project, ...local.filter((p) => p.id !== data.project.id)].slice(0, 20);
    localStorage.setItem(LOCAL_PROJECTS_KEY, JSON.stringify(updated));
  }
  return data;
}
