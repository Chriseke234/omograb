import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/server/auth/admin-guard";
import { getAdminOverview } from "@/server/analytics/tracker";

/**
 * Protected Admin Analytics endpoint.
 * Strictly verifies admin session on the server before returning any platform metrics.
 */
export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Forbidden. Admin access required." },
      { status: 403 }
    );
  }

  const overview = await getAdminOverview();
  return NextResponse.json(overview, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
