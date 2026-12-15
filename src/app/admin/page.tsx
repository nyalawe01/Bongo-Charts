import { AdminStudio } from "@/components/AdminStudio";
import { hasSpotifyCredentials } from "@/lib/connectors/spotify";
import { hasYouTubeApiKey } from "@/lib/connectors/youtube";

export const dynamic = "force-dynamic";

export default function AdminPage() {
  return (
    <AdminStudio
      initialIntegrations={{
        spotifyApiConfigured: hasSpotifyCredentials(),
        youtubeApiConfigured: hasYouTubeApiKey(),
      }}
    />
  );
}
