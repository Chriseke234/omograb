"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackClientEvent } from "@/services/analytics";

/**
 * Automatically records lightweight page view events across the app.
 */
export function AnalyticsTracker() {
  const pathname = usePathname();
  const lastTrackedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || pathname === lastTrackedRef.current) return;
    lastTrackedRef.current = pathname;

    trackClientEvent({
      eventType: "page_view",
      category: "navigation",
      path: pathname,
      status: "info",
    });
  }, [pathname]);

  return null;
}
