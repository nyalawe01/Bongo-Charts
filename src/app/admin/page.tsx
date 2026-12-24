import { AdminStudio } from "@/components/AdminStudio";
import { DspRegistryAdminPanel } from "@/components/DspRegistryAdminPanel";
import { YouTubeAdminPanel } from "@/components/YouTubeAdminPanel";
import { NewsletterAdminPanel } from "@/components/NewsletterAdminPanel";
import { AudiomackAdminPanel } from "@/components/AudiomackAdminPanel";
import { AdminLoginForm, AdminSessionBar } from "@/components/AdminLoginGate";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { getAdminSessionFromCookies } from "@/lib/admin-auth";
import { hasSpotifyCredentials } from "@/lib/connectors/spotify";
import { hasYouTubeApiKey } from "@/lib/connectors/youtube";
import { getNavigationShellData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const nav = getNavigationShellData();
  const session = await getAdminSessionFromCookies();

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav
        enabledDsps={nav.enabledDsps}
        pendingMatches={nav.pendingMatches}
        latestPublicationDate={nav.latestPublicationDate}
        latestEditionStatus={nav.latestEditionStatus}
      />

      {!session ? (
        <AdminLoginForm />
      ) : (
        <div style={{ flex: 1 }}>
          <AdminSessionBar email={session.email} role={session.role} />
          <div className="page-shell" style={{ paddingBottom: 0 }}>
            <AudiomackAdminPanel />
            <NewsletterAdminPanel />
          </div>
          <YouTubeAdminPanel />
          <DspRegistryAdminPanel />
          <AdminStudio
            hideMasthead
            initialIntegrations={{
              spotifyApiConfigured: hasSpotifyCredentials(),
              youtubeApiConfigured: hasYouTubeApiKey(),
            }}
          />
        </div>
      )}

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
