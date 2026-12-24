import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyAdminRequest } from "@/lib/admin-auth";
import { hasSpotifyCredentials } from "@/lib/connectors/spotify";
import { hasYouTubeApiKey } from "@/lib/connectors/youtube";
import {
  ChartScope,
  getChartPageData,
  getNavigationShellData,
  PeriodType,
} from "@/lib/queries";

const PRIVATE_BREAKDOWN_REGEX =
  /streams|views|listener|followers|playcount|points|metric|weight|freshnessfactor|lagdampened/i;

function sanitizeBreakdownForPublic(obj: unknown): unknown {
  if (!obj || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(sanitizeBreakdownForPublic);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (PRIVATE_BREAKDOWN_REGEX.test(k)) continue;
    out[k] = sanitizeBreakdownForPublic(v);
  }
  return out;
}

export async function GET(req: NextRequest) {
  const db = getDb();
  const auth = await verifyAdminRequest(req, "read_only");
  const isAdmin = auth.ok && auth.actor.authMethod !== "dev_bypass";

  const { searchParams } = new URL(req.url);
  const chartSlug = searchParams.get("chart") || "all_dsp_songs";
  const scope: ChartScope = searchParams.get("scope") === "all_tz" ? "all_tz" : "tanzanian";
  const rawPeriod = searchParams.get("periodType");
  const periodType: PeriodType =
    rawPeriod === "monthly" ? "monthly" : rawPeriod === "daily" ? "daily" : "weekly";
  const periodKey = searchParams.get("week") || searchParams.get("edition") || undefined;

  const pageData = getChartPageData({
    chartSlug,
    periodType,
    periodKey,
    scope,
  });
  const nav = getNavigationShellData();

  const publicEntries = isAdmin
    ? pageData.entries
    : pageData.entries.map((entry) => {
        const { total_points: _tp, dsp_breakdown, ...rest } = entry;
        void _tp;
        return {
          ...rest,
          dsp_breakdown: sanitizeBreakdownForPublic(dsp_breakdown),
        };
      });

  if (!isAdmin) {
    return NextResponse.json({
      trackingWeek: pageData.edition.period_key,
      periodType: pageData.periodType,
      edition: pageData.edition,
      availableEditions: pageData.availableEditions,
      availableWeeks: pageData.availableEditions.map((e) => e.period_key),
      chartSlug: pageData.chartSlug,
      scope: pageData.scope,
      entries: publicEntries,
      enabledDsps: nav.enabledDsps,
    });
  }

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
    entries: publicEntries,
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
