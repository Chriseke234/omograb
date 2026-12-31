import { getSupabaseServerClient } from "@/server/supabase/server";
import { getSupabaseAdminClient } from "@/server/supabase/admin";

const DEFAULT_ADMIN_EMAILS = ["ekechristopher56@gmail.com"];

export interface AdminIdentity {
  id: string;
  email: string;
}

/**
 * Returns the normalized set of allowed admin emails from ADMIN_EMAILS env + built-in owner.
 */
export function getConfiguredAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS || "";
  const parsed = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  return new Set([...DEFAULT_ADMIN_EMAILS, ...parsed]);
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return getConfiguredAdminEmails().has(email.trim().toLowerCase());
}

/**
 * Strict server-side admin verification.
 * Requires an active authenticated Supabase session AND either:
 *   1. User email is in the admin allowlist (ekechristopher56@gmail.com / ADMIN_EMAILS), OR
 *   2. User has `role = 'admin'` in `public.profiles`.
 * Returns null for all anonymous users and non-admin accounts.
 */
export async function getAuthenticatedAdmin(): Promise<AdminIdentity | null> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user || !user.email) {
    return null;
  }

  if (isAdminEmail(user.email)) {
    return { id: user.id, email: user.email };
  }

  const reader = getSupabaseAdminClient() ?? supabase;
  const { data: profile } = await reader
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role === "admin") {
    return { id: user.id, email: user.email };
  }

  return null;
}
