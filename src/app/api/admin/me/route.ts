import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/server/auth/admin-guard";

/**
 * Returns whether the currently signed-in user has admin privileges.
 * Used by AppShell to conditionally display the Admin link only to verified admins.
 */
export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ isAdmin: false }, { status: 200 });
  }
  return NextResponse.json({ isAdmin: true, email: admin.email }, { status: 200 });
}
