import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getTrackingWeekEndingThursday } from "@/lib/normalize";
import { hasSpotifyCredentials } from "@/lib/connectors/spotify";
import { hasYouTubeApiKey } from "@/lib/connectors/youtube";

export async function GET(req: NextRequest) {
  const db = getDb();
  const { searchParams } = new URL(req.url);
  const chartSlug = searchParams.get("chart") || "overall_songs";
  const scope = searchParams.get("scope") === "all_tz" ? "all_tz" : "tanzanian";

  const weeksRows = db
    .prepare("SELECT DISTINCT tracking_week FROM chart_entries ORDER BY tracking_week DESC")
    .all() as Array<{ tracking_week: string }>;
  const availableWeeks = weeksRows.map((w) => w.tracking_week);

  const defaultWeek = availableWeeks[0] || getTrackingWeekEndingThursday(new Date());
  const week = searchParams.get("week") || defaultWeek;

  const entries = db
    .prepare(
      `SELECT * FROM chart_entries
       WHERE tracking_week = ? AND chart_slug = ? AND scope = ?
       ORDER BY rank ASC`
    )
    .all(week, chartSlug, scope)
    .map((row) => ({
      ...row,
      dsp_breakdown: JSON.parse(String(row.dsp_breakdown_json || "{}")),
    }));

  const latestSync = db
    .prepare("SELECT * FROM sync_runs ORDER BY id DESC LIMIT 1")
    .get() as Record<string, unknown> | undefined;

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

  return NextResponse.json({
    trackingWeek: week,
    availableWeeks,
    chartSlug,
    scope,
    entries,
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
          ...latestSync,
          sources: JSON.parse(String(latestSync.sources_json || "[]")),
        }
      : null,
  });
}
