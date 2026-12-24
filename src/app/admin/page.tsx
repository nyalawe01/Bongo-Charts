import "./admin.css";
import { AdminDashboardShell } from "@/components/AdminDashboardShell";
import { AdminLoginForm } from "@/components/AdminLoginGate";
import { getAdminSessionFromCookies } from "@/lib/admin-auth";
import { getNavigationShellData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const nav = getNavigationShellData();
  const session = await getAdminSessionFromCookies();

  return (
    <div className="bc-admin-root">
      {!session ? (
        <AdminLoginForm />
      ) : (
        <AdminDashboardShell
          userEmail={session.email}
          userRole={session.role}
          pendingMatches={nav.pendingMatches}
        />
      )}
    </div>
  );
}
