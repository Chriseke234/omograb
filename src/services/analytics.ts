/**
 * Lightweight frontend telemetry client for page views and PWA installation events.
 * Uses sendBeacon when available so tracking never delays navigation or UI.
 */

export function trackClientEvent(payload: {
  eventType: string;
  category: string;
  provider?: string;
  path?: string;
  status?: "success" | "error" | "info";
  metadata?: Record<string, unknown>;
}): void {
  if (typeof window === "undefined") return;

  const body = JSON.stringify({
    ...payload,
    path: payload.path ?? window.location.pathname,
  });

  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon("/api/analytics/track", blob);
      return;
    }
    fetch("/api/analytics/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Ignore telemetry network errors
  }
}
