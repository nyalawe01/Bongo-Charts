import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { hasSpotifyCredentials } from "@/lib/connectors/spotify";
import { hasYouTubeApiKey } from "@/lib/connectors/youtube";
import {
  ChartScope,
  getChartPageData,
  getNavigationShellData,
  PeriodType,
} from "@/lib/queries";

export async function GET(req: NextRequest) {
  const db = getDb();
  const { searchParams } = new URL(req.url);
  const chartSlug = searchParams.get("chart") || "all_dsp_songs";
  const scope: ChartScope = searchParams.get("scope") === "all_tz" ? "all_tz" : "tanzanian";
  const periodType: PeriodType =
    searchParams.get("periodType") === "monthly" ? "monthly" : "weekly";
  const periodKey = searchParams.get("week") || searchParams.get("edition") || undefined;

  const pageData = getChartPageData({
    chartSlug,
    periodType,
    periodKey,
    scope,
  });
  const nav = getNavigationShellData();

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
    trackingWeek: pageData.edition.period_key,
    periodType: pageData.periodType,
    edition: pageData.edition,
    availableEditions: pageData.availableEditions,
    availableWeeks: pageData.availableEditions.map((e) => e.period_key),
    chartSlug: pageData.chartSlug,
    scope: pageData.scope,
    entries: pageData.entries,
    enabledDsps: nav.enabledDsps,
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
