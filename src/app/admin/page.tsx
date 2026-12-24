import { AdminDashboardShell } from "@/components/AdminDashboardShell";
import { AdminLoginForm } from "@/components/AdminLoginGate";
import { GlobalNav } from "@/components/GlobalNav";
import { getAdminSessionFromCookies } from "@/lib/admin-auth";
import { hasSpotifyCredentials } from "@/lib/connectors/spotify";
import { hasYouTubeApiKey } from "@/lib/connectors/youtube";
import { getNavigationShellData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const nav = getNavigationShellData();
  const session = await getAdminSessionFromCookies();

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#000000" }}>
      <GlobalNav
        enabledDsps={nav.enabledDsps}
        pendingMatches={nav.pendingMatches}
        latestPublicationDate={nav.latestPublicationDate}
        latestEditionStatus={nav.latestEditionStatus}
      />

      {!session ? (
        <AdminLoginForm />
      ) : (
        <AdminDashboardShell
          userEmail={session.email}
          userRole={session.role}
          pendingMatches={nav.pendingMatches}
          initialIntegrations={{
            spotifyApiConfigured: hasSpotifyCredentials(),
            youtubeApiConfigured: hasYouTubeApiKey(),
          }}
        />
      )}
    </div>
  );
}
