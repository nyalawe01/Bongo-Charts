import type React from "react";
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

  const bwAdminTheme = {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    background: "#FFFFFF",
    color: "#000000",
    "--bg": "#ffffff",
    "--surface": "#ffffff",
    "--bg-subtle": "#f4f4f4",
    "--ink": "#000000",
    "--ink-soft": "#222222",
    "--ink-muted": "#555555",
    "--border": "rgba(0, 0, 0, 0.14)",
    "--border-strong": "rgba(0, 0, 0, 0.35)",
    "--cobalt": "#000000",
    "--cobalt-bright": "#000000",
    "--sky": "#000000",
    "--lime": "#000000",
    "--navy": "#ffffff",
    "--indigo": "#ffffff",
  } as React.CSSProperties;

  return (
    <div style={bwAdminTheme}>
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
