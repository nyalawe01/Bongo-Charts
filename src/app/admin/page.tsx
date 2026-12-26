import "./admin.css";
import { AdminDashboardShell } from "@/components/AdminDashboardShell";
import { AdminLoginForm } from "@/components/AdminLoginGate";
import { getAdminSessionFromCookies } from "@/lib/admin-auth";
import { getDb } from "@/lib/db";
import { getNavigationShellData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const nav = getNavigationShellData();
  const session = await getAdminSessionFromCookies();

  let pendingSubmissions = 0;
  if (session) {
    try {
      const db = getDb();
      const row = db
        .prepare("SELECT COUNT(*) AS c FROM profile_submissions WHERE status IN ('pending', 'flagged')")
        .get() as { c: number } | undefined;
      pendingSubmissions = row?.c ?? 0;
    } catch {
      pendingSubmissions = 0;
    }
  }

  return (
    <div className="bc-admin-root">
      {!session ? (
        <AdminLoginForm />
      ) : (
        <AdminDashboardShell
          userEmail={session.email}
          userRole={session.role}
          pendingMatches={nav.pendingMatches}
          pendingSubmissions={pendingSubmissions}
        />
      )}
    </div>
  );
}
