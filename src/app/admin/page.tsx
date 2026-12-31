import { redirect } from "next/navigation";
import { getAuthenticatedAdmin } from "@/server/auth/admin-guard";
import { getAdminOverview } from "@/server/analytics/tracker";
import { AdminDashboard } from "@/components/admin/AdminDashboard";

export const dynamic = "force-dynamic";

/**
 * Server-protected Admin & Platform Analytics route.
 * Any unauthenticated or non-admin visitor is immediately redirected to "/".
 */
export default async function AdminPage() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    redirect("/");
  }

  const initialData = await getAdminOverview();
  return <AdminDashboard initialData={initialData} adminEmail={admin.email} />;
}
