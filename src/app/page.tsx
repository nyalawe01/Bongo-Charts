import { getDb } from "@/lib/db";
import { getTrackingWeekEndingThursday } from "@/lib/normalize";
import { hasSpotifyCredentials } from "@/lib/connectors/spotify";
import { hasYouTubeApiKey } from "@/lib/connectors/youtube";
import { ChartsExplorer } from "@/components/ChartsExplorer";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const db = getDb();
  const weeksRows = db
    .prepare("SELECT DISTINCT tracking_week FROM chart_entries ORDER BY tracking_week DESC")
    .all() as Array<{ tracking_week: string }>;
  const availableWeeks = weeksRows.map((w) => w.tracking_week);
  const trackingWeek = availableWeeks[0] || getTrackingWeekEndingThursday(new Date());

  const entries = db
    .prepare(
      `SELECT * FROM chart_entries
       WHERE tracking_week = ? AND chart_slug = 'overall_songs' AND scope = 'tanzanian'
       ORDER BY rank ASC`
    )
    .all(trackingWeek)
    .map((row) => ({
      ...(row as Record<string, unknown>),
      dsp_breakdown: JSON.parse(String(row.dsp_breakdown_json || "{}")),
    }));

  const counts = db
    .prepare(
      `SELECT
         SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_matches,
         SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved_matches,
         SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected_matches
       FROM dsp_mappings`
    )
    .get() as {
    pending_matches: number | null;
    approved_matches: number | null;
    rejected_matches: number | null;
  };

  const artistStats = db
    .prepare(
      `SELECT
         SUM(CASE WHEN is_tanzanian = 1 THEN 1 ELSE 0 END) as tz_artists,
         SUM(CASE WHEN verified_by_admin = 0 THEN 1 ELSE 0 END) as unverified_artists
       FROM artists`
    )
    .get() as { tz_artists: number | null; unverified_artists: number | null };

  const latestSync = db
    .prepare("SELECT * FROM sync_runs ORDER BY id DESC LIMIT 1")
    .get() as Record<string, unknown> | undefined;

  return (
    <ChartsExplorer
      initialData={{
        trackingWeek,
        availableWeeks,
        chartSlug: "overall_songs",
        scope: "tanzanian",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        entries: entries as any,
        stats: {
          pendingMatches: counts?.pending_matches ?? 0,
          approvedMatches: counts?.approved_matches ?? 0,
          rejectedMatches: counts?.rejected_matches ?? 0,
          tanzanianArtists: artistStats?.tz_artists ?? 0,
          unverifiedArtists: artistStats?.unverified_artists ?? 0,
        },
        integrations: {
          spotifyApiConfigured: hasSpotifyCredentials(),
          youtubeApiConfigured: hasYouTubeApiKey(),
        },
        latestSync: latestSync
          ? {
              finished_at: latestSync.finished_at as string | undefined,
              items_ingested: latestSync.items_ingested as number | undefined,
              sources: JSON.parse(String(latestSync.sources_json || "[]")),
            }
          : null,
      }}
    />
  );
}
