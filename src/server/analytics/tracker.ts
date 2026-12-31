import { getSupabaseAdminClient } from "@/server/supabase/admin";
import { getSupabaseServerClient } from "@/server/supabase/server";

export type AnalyticsEventStatus = "success" | "error" | "info";

export interface AppEventRecord {
  id: string;
  eventType: string;
  category: string;
  provider?: string | null;
  path?: string | null;
  userId?: string | null;
  userEmail?: string | null;
  deviceType: string;
  osFamily: string;
  browser: string;
  status: AnalyticsEventStatus;
  durationMs?: number | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface LogAppEventInput {
  eventType: string;
  category: string;
  provider?: string | null;
  path?: string | null;
  userId?: string | null;
  userEmail?: string | null;
  userAgent?: string | null;
  status?: AnalyticsEventStatus;
  durationMs?: number | null;
  metadata?: Record<string, unknown>;
}

const MAX_MEMORY_EVENTS = 1000;
const memoryEvents: AppEventRecord[] = [];

/**
 * Parses a User-Agent header into clean device, OS, and browser buckets.
 */
export function parseUserAgentSummary(uaRaw?: string | null): {
  deviceType: string;
  osFamily: string;
  browser: string;
} {
  const ua = (uaRaw || "").trim();
  if (!ua) {
    return { deviceType: "unknown", osFamily: "unknown", browser: "unknown" };
  }

  let deviceType = "desktop";
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua)) {
    deviceType = "tablet";
  } else if (/Mobile|iPhone|iPod|Android.*Mobile|Windows Phone/i.test(ua)) {
    deviceType = "mobile";
  }

  let osFamily = "other";
  if (/iPhone|iPad|iPod/i.test(ua)) {
    osFamily = "Apple iOS";
  } else if (/Android/i.test(ua)) {
    osFamily = "Google Android";
  } else if (/Mac OS X|Macintosh/i.test(ua)) {
    osFamily = "Apple macOS";
  } else if (/Windows/i.test(ua)) {
    osFamily = "Windows";
  } else if (/CrOS/i.test(ua)) {
    osFamily = "ChromeOS";
  } else if (/Linux/i.test(ua)) {
    osFamily = "Linux";
  }

  let browser = "other";
  if (/Edg\//i.test(ua)) {
    browser = "Edge";
  } else if (/OPR\//i.test(ua)) {
    browser = "Opera";
  } else if (/Chrome|CriOS/i.test(ua)) {
    browser = "Chrome";
  } else if (/Firefox|FxiOS/i.test(ua)) {
    browser = "Firefox";
  } else if (/Safari/i.test(ua)) {
    browser = "Safari";
  }

  return { deviceType, osFamily, browser };
}

/**
 * Records a platform event into Supabase `public.app_events` (using service-role client)
 * and keeps an in-memory ring buffer fallback for zero-loss observability.
 */
export async function logAppEvent(input: LogAppEventInput): Promise<void> {
  const { deviceType, osFamily, browser } = parseUserAgentSummary(
    input.userAgent
  );
  const now = new Date().toISOString();

  let userId = input.userId ?? null;
  let userEmail = input.userEmail ?? null;

  // Opportunistically attach signed-in user if not already supplied
  if (!userId) {
    try {
      const serverClient = await getSupabaseServerClient();
      if (serverClient) {
        const {
          data: { user },
        } = await serverClient.auth.getUser();
        if (user) {
          userId = user.id;
          userEmail = user.email ?? null;
        }
      }
    } catch {
      // Ignore auth lookup errors inside telemetry
    }
  }

  const record: AppEventRecord = {
    id: crypto.randomUUID(),
    eventType: input.eventType,
    category: input.category,
    provider: input.provider ?? null,
    path: input.path ?? null,
    userId,
    userEmail,
    deviceType,
    osFamily,
    browser,
    status: input.status ?? "success",
    durationMs: input.durationMs ?? null,
    metadata: input.metadata ?? {},
    createdAt: now,
  };

  memoryEvents.unshift(record);
  if (memoryEvents.length > MAX_MEMORY_EVENTS) {
    memoryEvents.length = MAX_MEMORY_EVENTS;
  }

  const adminClient = getSupabaseAdminClient();
  if (!adminClient) return;

  try {
    await adminClient.from("app_events").insert({
      id: record.id,
      event_type: record.eventType,
      category: record.category,
      provider: record.provider,
      path: record.path,
      user_id: record.userId,
      user_email: record.userEmail,
      device_type: record.deviceType,
      os_family: record.osFamily,
      browser: record.browser,
      status: record.status,
      duration_ms: record.durationMs,
      metadata: record.metadata,
      created_at: record.createdAt,
    });
  } catch {
    // Telemetry must never break primary user flows
  }
}

export interface AdminUserSummary {
  id: string;
  email: string;
  displayName: string;
  role: string;
  planTier: string;
  createdAt: string;
}

export interface AdminOverviewPayload {
  storage: "supabase" | "memory_fallback";
  generatedAt: string;
  kpis: {
    totalEvents: number;
    eventsLast24h: number;
    totalUsers: number;
    totalVideoFetches: number;
    totalDownloads: number;
    totalToolJobs: number;
    totalStudioProjects: number;
    pwaInstalls: number;
    errorCount: number;
    successRate: number;
  };
  dailyActivity: Array<{ date: string; count: number; errors: number }>;
  platformBreakdown: Array<{ name: string; count: number }>;
  categoryBreakdown: Array<{ name: string; count: number }>;
  osBreakdown: Array<{ name: string; count: number }>;
  deviceBreakdown: Array<{ name: string; count: number }>;
  recentUsers: AdminUserSummary[];
  recentEvents: AppEventRecord[];
}

function mapRowToEvent(row: Record<string, unknown>): AppEventRecord {
  return {
    id: String(row.id),
    eventType: String(row.event_type || "unknown"),
    category: String(row.category || "general"),
    provider: row.provider ? String(row.provider) : null,
    path: row.path ? String(row.path) : null,
    userId: row.user_id ? String(row.user_id) : null,
    userEmail: row.user_email ? String(row.user_email) : null,
    deviceType: String(row.device_type || "unknown"),
    osFamily: String(row.os_family || "unknown"),
    browser: String(row.browser || "unknown"),
    status: (row.status as AnalyticsEventStatus) || "success",
    durationMs:
      typeof row.duration_ms === "number" ? row.duration_ms : null,
    metadata:
      (row.metadata as Record<string, unknown>) && typeof row.metadata === "object"
        ? (row.metadata as Record<string, unknown>)
        : {},
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

function aggregateCounts(items: Array<string | null | undefined>): Array<{ name: string; count: number }> {
  const map = new Map<string, number>();
  for (const item of items) {
    if (!item) continue;
    map.set(item, (map.get(item) || 0) + 1);
  }
  return Array.from(map.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

function buildDailySeries(events: AppEventRecord[], days = 14) {
  const buckets = new Map<string, { count: number; errors: number }>();
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    buckets.set(key, { count: 0, errors: 0 });
  }

  for (const ev of events) {
    const key = ev.createdAt.slice(0, 10);
    const entry = buckets.get(key);
    if (entry) {
      entry.count += 1;
      if (ev.status === "error") entry.errors += 1;
    }
  }

  return Array.from(buckets.entries()).map(([date, val]) => ({
    date,
    count: val.count,
    errors: val.errors,
  }));
}

/**
 * Computes full platform analytics overview for the Admin Dashboard.
 */
export async function getAdminOverview(): Promise<AdminOverviewPayload> {
  const adminClient = getSupabaseAdminClient();
  const userClient = await getSupabaseServerClient();
  const db = adminClient ?? userClient;

  let events: AppEventRecord[] = [...memoryEvents];
  let recentUsers: AdminUserSummary[] = [];
  let totalUsers = 0;
  let totalToolJobs = 0;
  let totalStudioProjects = 0;
  let storage: "supabase" | "memory_fallback" = "memory_fallback";

  if (db) {
    const [eventsRes, profilesRes, jobsCountRes, projectsCountRes] =
      await Promise.all([
        db
          .from("app_events")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(1000),
        db
          .from("profiles")
          .select("id, email, display_name, role, plan_tier, created_at", {
            count: "exact",
          })
          .order("created_at", { ascending: false })
          .limit(50),
        db
          .from("processing_jobs")
          .select("id", { count: "exact", head: true }),
        db
          .from("studio_projects")
          .select("id", { count: "exact", head: true }),
      ]);

    if (!eventsRes.error && eventsRes.data) {
      storage = "supabase";
      const dbEvents = eventsRes.data.map((row) =>
        mapRowToEvent(row as Record<string, unknown>)
      );
      // Merge any in-memory events not yet persisted (e.g. if service key wasn't set on write)
      const seenIds = new Set(dbEvents.map((e) => e.id));
      const unsynced = memoryEvents.filter((e) => !seenIds.has(e.id));
      events = [...unsynced, ...dbEvents].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
    }

    if (!profilesRes.error && profilesRes.data) {
      totalUsers = profilesRes.count ?? profilesRes.data.length;
      recentUsers = profilesRes.data.map((p) => ({
        id: String(p.id),
        email: String(p.email || ""),
        displayName: String(p.display_name || ""),
        role: String(p.role || "user"),
        planTier: String(p.plan_tier || "free"),
        createdAt: String(p.created_at || ""),
      }));
    }

    if (!jobsCountRes.error && typeof jobsCountRes.count === "number") {
      totalToolJobs = jobsCountRes.count;
    }

    if (!projectsCountRes.error && typeof projectsCountRes.count === "number") {
      totalStudioProjects = projectsCountRes.count;
    }
  }

  const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
  const eventsLast24h = events.filter(
    (e) => new Date(e.createdAt).getTime() >= cutoff24h
  ).length;

  const totalVideoFetches = events.filter(
    (e) => e.eventType === "media_resolve"
  ).length;
  const totalDownloads = events.filter(
    (e) => e.eventType === "media_download"
  ).length;
  const pwaInstalls = events.filter(
    (e) => e.eventType === "pwa_install"
  ).length;
  const errorCount = events.filter((e) => e.status === "error").length;

  if (totalToolJobs === 0) {
    totalToolJobs = events.filter((e) => e.eventType === "job_created").length;
  }
  if (totalStudioProjects === 0) {
    totalStudioProjects = events.filter(
      (e) => e.eventType === "studio_project_saved"
    ).length;
  }

  const successRate =
    events.length > 0
      ? Math.round(((events.length - errorCount) / events.length) * 1000) / 10
      : 100;

  return {
    storage,
    generatedAt: new Date().toISOString(),
    kpis: {
      totalEvents: events.length,
      eventsLast24h,
      totalUsers,
      totalVideoFetches,
      totalDownloads,
      totalToolJobs,
      totalStudioProjects,
      pwaInstalls,
      errorCount,
      successRate,
    },
    dailyActivity: buildDailySeries(events, 14),
    platformBreakdown: aggregateCounts(
      events
        .filter(
          (e) =>
            e.eventType === "media_resolve" || e.eventType === "media_download"
        )
        .map((e) => e.provider)
    ),
    categoryBreakdown: aggregateCounts(events.map((e) => e.category)),
    osBreakdown: aggregateCounts(events.map((e) => e.osFamily)),
    deviceBreakdown: aggregateCounts(events.map((e) => e.deviceType)),
    recentUsers,
    recentEvents: events.slice(0, 150),
  };
}
