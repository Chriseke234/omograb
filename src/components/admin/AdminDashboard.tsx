"use client";

import React, { useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DownloadIcon, SearchIcon } from "@/components/icons/Icons";
import type {
  AdminOverviewPayload,
  AppEventRecord,
} from "@/server/analytics/tracker";

interface AdminDashboardProps {
  initialData: AdminOverviewPayload;
  adminEmail: string;
}

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[1]}/${parts[2]}`;
}

function exportEventsToCsv(events: AppEventRecord[]) {
  const headers = [
    "Timestamp",
    "Event Type",
    "Category",
    "Provider",
    "Status",
    "Path",
    "User Email",
    "Device",
    "OS",
    "Browser",
    "Duration (ms)",
  ];
  const escapeCsv = (val: unknown) => {
    const str = String(val ?? "");
    return `"${str.replace(/"/g, '""')}"`;
  };
  const rows = events.map((e) =>
    [
      e.createdAt,
      e.eventType,
      e.category,
      e.provider || "",
      e.status,
      e.path || "",
      e.userEmail || "anonymous",
      e.deviceType,
      e.osFamily,
      e.browser,
      e.durationMs ?? "",
    ]
      .map(escapeCsv)
      .join(",")
  );
  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `omograb-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function BarList({
  title,
  items,
  emptyLabel,
}: {
  title: string;
  items: Array<{ name: string; count: number }>;
  emptyLabel: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div className="brutal-panel p-4 sm:p-5 space-y-3.5">
      <h2 className="text-base font-bold">{title}</h2>
      {items.length === 0 ? (
        <p className="text-xs text-[var(--ink-secondary)]">{emptyLabel}</p>
      ) : (
        <div className="space-y-2.5">
          {items.slice(0, 8).map((item) => {
            const pct = Math.max(6, Math.round((item.count / max) * 100));
            return (
              <div key={item.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="capitalize truncate">{item.name}</span>
                  <span className="tabular-nums-mono text-[var(--ink-secondary)]">
                    {item.count}
                  </span>
                </div>
                <div className="h-2.5 w-full bg-[var(--bg-subtle)] border border-[var(--border-color)] rounded-[2px] overflow-hidden">
                  <div
                    className="h-full bg-[var(--accent-lime)] border-r border-[var(--border-color)]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AdminDashboard({
  initialData,
  adminEmail,
}: AdminDashboardProps) {
  const [data, setData] = useState<AdminOverviewPayload>(initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  async function handleRefresh() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.ok) {
        const next = (await res.json()) as AdminOverviewPayload;
        setData(next);
      }
    } finally {
      setRefreshing(false);
    }
  }

  const eventTypes = useMemo(() => {
    const set = new Set<string>();
    for (const ev of data.recentEvents) set.add(ev.eventType);
    return Array.from(set).sort();
  }, [data.recentEvents]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.recentEvents.filter((ev) => {
      if (statusFilter !== "all" && ev.status !== statusFilter) return false;
      if (typeFilter !== "all" && ev.eventType !== typeFilter) return false;
      if (!q) return true;
      const haystack = [
        ev.eventType,
        ev.category,
        ev.provider,
        ev.path,
        ev.userEmail,
        ev.osFamily,
        ev.deviceType,
        ev.browser,
        JSON.stringify(ev.metadata),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [data.recentEvents, search, statusFilter, typeFilter]);

  const maxDaily = Math.max(1, ...data.dailyActivity.map((d) => d.count));

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="pb-5 border-b-2 border-[var(--border-color)] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="lime">Admin Control</Badge>
            <Badge tone={data.storage === "supabase" ? "mint" : "amber"}>
              {data.storage === "supabase"
                ? "Supabase Connected"
                : "Live Memory Buffer"}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
            Platform Analytics &amp; Audit Log
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
            Signed in as <strong>{adminEmail}</strong> · Last updated{" "}
            <span className="tabular-nums-mono">
              {formatTimestamp(data.generatedAt)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => exportEventsToCsv(filteredEvents)}
          >
            <DownloadIcon size={15} />
            <span>Export CSV</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={refreshing}
            onClick={handleRefresh}
          >
            <span>{refreshing ? "Refreshing..." : "Refresh Data"}</span>
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <section
        aria-label="Platform key metrics"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4"
      >
        {[
          {
            label: "Total Events",
            value: data.kpis.totalEvents,
            sub: `${data.kpis.eventsLast24h} in 24h`,
          },
          {
            label: "Registered Users",
            value: data.kpis.totalUsers,
            sub: "Supabase profiles",
          },
          {
            label: "Video Fetches",
            value: data.kpis.totalVideoFetches,
            sub: `${data.kpis.totalDownloads} downloads`,
          },
          {
            label: "Tool & Clip Jobs",
            value: data.kpis.totalToolJobs,
            sub: `${data.kpis.totalStudioProjects} studio saves`,
          },
          {
            label: "PWA Installs",
            value: data.kpis.pwaInstalls,
            sub: "Google & Apple",
          },
          {
            label: "Success Rate",
            value: `${data.kpis.successRate}%`,
            sub: `${data.kpis.errorCount} errors`,
          },
        ].map((card) => (
          <div
            key={card.label}
            className="brutal-panel p-3.5 sm:p-4 flex flex-col justify-between gap-1"
          >
            <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
              {card.label}
            </div>
            <div className="text-2xl sm:text-3xl font-bold tabular-nums-mono leading-tight">
              {card.value}
            </div>
            <div className="text-[11px] font-semibold text-[var(--ink-secondary)]">
              {card.sub}
            </div>
          </div>
        ))}
      </section>

      {/* 14-Day Activity Chart */}
      <section className="brutal-panel p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold">
            14-Day Platform Activity
          </h2>
          <span className="text-xs font-bold text-[var(--ink-secondary)]">
            Lime = Total Events · Red = Errors
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 700 180"
            className="w-full min-w-[520px] h-44 block"
            role="img"
            aria-label="Daily platform activity over the last 14 days"
          >
            <line
              x1="12"
              y1="148"
              x2="688"
              y2="148"
              stroke="var(--border-color)"
              strokeWidth="2"
            />
            {data.dailyActivity.map((day, idx) => {
              const barW = 32;
              const gap = 16;
              const x = 18 + idx * (barW + gap);
              const totalH = Math.max(
                day.count > 0 ? 6 : 2,
                Math.round((day.count / maxDaily) * 124)
              );
              const errH =
                day.errors > 0
                  ? Math.max(4, Math.round((day.errors / maxDaily) * 124))
                  : 0;
              return (
                <g key={day.date}>
                  <title>
                    {`${day.date}: ${day.count} events (${day.errors} errors)`}
                  </title>
                  <rect
                    x={x}
                    y={148 - totalH}
                    width={barW}
                    height={totalH}
                    fill="#C8FF2E"
                    stroke="#111111"
                    strokeWidth="2"
                  />
                  {errH > 0 && (
                    <rect
                      x={x}
                      y={148 - errH}
                      width={barW}
                      height={errH}
                      fill="#FF3B30"
                      stroke="#111111"
                      strokeWidth="1.5"
                    />
                  )}
                  <text
                    x={x + barW / 2}
                    y="166"
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="#52524C"
                  >
                    {formatShortDate(day.date)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Breakdown Grids */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <BarList
          title="Downloads & Fetches by Platform"
          items={data.platformBreakdown}
          emptyLabel="No media platform activity recorded yet."
        />
        <BarList
          title="Activity by Feature Category"
          items={data.categoryBreakdown}
          emptyLabel="No feature activity recorded yet."
        />
        <BarList
          title="Devices & Operating Systems"
          items={data.osBreakdown}
          emptyLabel="No OS telemetry recorded yet."
        />
      </section>

      {/* Registered Users */}
      <section className="brutal-panel p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold">
            Registered Users ({data.kpis.totalUsers})
          </h2>
        </div>

        {data.recentUsers.length === 0 ? (
          <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
            No user profiles synced yet. Run migration{" "}
            <code>002_admin_analytics.sql</code> in Supabase to sync existing
            accounts.
          </p>
        ) : (
          <div className="overflow-x-auto border-2 border-[var(--border-color)] rounded-[4px]">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead className="bg-[var(--bg-subtle)] border-b-2 border-[var(--border-color)]">
                <tr>
                  <th className="p-2.5 font-bold">Email</th>
                  <th className="p-2.5 font-bold">Name</th>
                  <th className="p-2.5 font-bold">Role</th>
                  <th className="p-2.5 font-bold">Plan</th>
                  <th className="p-2.5 font-bold">Joined</th>
                </tr>
              </thead>
              <tbody>
                {data.recentUsers.map((u) => (
                  <tr
                    key={u.id}
                    className="border-b border-[var(--border-color)] last:border-b-0 bg-[var(--bg-surface)]"
                  >
                    <td className="p-2.5 font-semibold">{u.email}</td>
                    <td className="p-2.5 text-[var(--ink-secondary)]">
                      {u.displayName || "—"}
                    </td>
                    <td className="p-2.5">
                      <Badge tone={u.role === "admin" ? "lime" : "neutral"}>
                        {u.role}
                      </Badge>
                    </td>
                    <td className="p-2.5 uppercase font-bold text-xs">
                      {u.planTier}
                    </td>
                    <td className="p-2.5 tabular-nums-mono text-xs text-[var(--ink-secondary)]">
                      {u.createdAt ? formatTimestamp(u.createdAt) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Live Audit Log */}
      <section className="brutal-panel p-4 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h2 className="text-base sm:text-lg font-bold">
            Live Platform Audit Log ({filteredEvents.length})
          </h2>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 sm:w-64">
              <SearchIcon
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-secondary)]"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search user, provider, path..."
                className="w-full min-h-[38px] pl-9 pr-3 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-xs sm:text-sm"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter by event type"
              className="min-h-[38px] px-2.5 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-xs font-bold"
            >
              <option value="all">All Event Types</option>
              {eventTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="min-h-[38px] px-2.5 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-xs font-bold"
            >
              <option value="all">All Statuses</option>
              <option value="success">Success</option>
              <option value="info">Info</option>
              <option value="error">Error</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto border-2 border-[var(--border-color)] rounded-[4px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[var(--bg-subtle)] border-b-2 border-[var(--border-color)]">
              <tr>
                <th className="p-2.5 font-bold whitespace-nowrap">Time</th>
                <th className="p-2.5 font-bold whitespace-nowrap">Event</th>
                <th className="p-2.5 font-bold whitespace-nowrap">
                  Provider / Route
                </th>
                <th className="p-2.5 font-bold whitespace-nowrap">Status</th>
                <th className="p-2.5 font-bold whitespace-nowrap">User</th>
                <th className="p-2.5 font-bold whitespace-nowrap">
                  Device / OS
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredEvents.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="p-6 text-center text-[var(--ink-secondary)]"
                  >
                    No matching events found.
                  </td>
                </tr>
              ) : (
                filteredEvents.slice(0, 100).map((ev) => (
                  <tr
                    key={ev.id}
                    className="border-b border-[var(--border-color)] last:border-b-0 bg-[var(--bg-surface)]"
                  >
                    <td className="p-2.5 tabular-nums-mono whitespace-nowrap text-[var(--ink-secondary)]">
                      {formatTimestamp(ev.createdAt)}
                    </td>
                    <td className="p-2.5 font-bold whitespace-nowrap">
                      {ev.eventType}
                    </td>
                    <td className="p-2.5">
                      <span className="font-semibold">
                        {ev.provider || ev.path || "—"}
                      </span>
                      {ev.durationMs ? (
                        <span className="ml-1.5 text-[11px] text-[var(--ink-secondary)] tabular-nums-mono">
                          ({ev.durationMs}ms)
                        </span>
                      ) : null}
                    </td>
                    <td className="p-2.5">
                      <Badge
                        tone={
                          ev.status === "error"
                            ? "vermilion"
                            : ev.status === "success"
                              ? "mint"
                              : "neutral"
                        }
                      >
                        {ev.status}
                      </Badge>
                    </td>
                    <td className="p-2.5 text-[var(--ink-secondary)] max-w-[180px] truncate">
                      {ev.userEmail || "guest"}
                    </td>
                    <td className="p-2.5 whitespace-nowrap text-[var(--ink-secondary)]">
                      {ev.osFamily} · {ev.browser}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
