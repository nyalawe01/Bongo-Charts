import React from "react";
import { notFound } from "next/navigation";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { AdSlot } from "@/components/AdSlot";
import { OfficialChartList, type OfficialChartRowItem } from "@/components/OfficialChartList";
import { ChartSidebar } from "@/components/ChartSidebar";
import { getNavigationShellData } from "@/lib/queries";
import { getPublishedYouTubeChart } from "@/lib/youtube-ingestion";
import {
  formatCompactViews,
  getPublicYouTubeArtistViewsMap,
} from "@/lib/youtube-artist-views-queries";
import { normalizeArtistName } from "@/lib/normalize";
import {
  getVerifiedArtistAvatarMap,
  resolveArtistAvatar,
} from "@/lib/artist-avatars";
import { getVerifiedArtistSlugMap } from "@/lib/artist-profiles";
import type { YouTubeSourceKey } from "@/lib/connectors/serpapi-youtube";

export const revalidate = 300;

const SLUG_TO_SOURCE: Record<string, YouTubeSourceKey> = {
  songs: "youtube_songs_weekly_tz",
  artists: "youtube_artists_weekly_tz",
  "videos-daily": "youtube_videos_daily_tz",
  "videos-weekly": "youtube_videos_weekly_tz",
};

export default async function YouTubeOfficialChartPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const sourceKey = SLUG_TO_SOURCE[slug];
  if (!sourceKey) notFound();

  const nav = getNavigationShellData();
  const chart = getPublishedYouTubeChart(sourceKey);

  if (!chart) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <GlobalNav enabledDsps={nav.enabledDsps} />
        <main className="page-shell" style={{ flex: 1, textAlign: "center", paddingTop: 48 }}>
          <h1 className="chart-title">YouTube Tanzania Chart</h1>
          <p style={{ color: "var(--ink-soft)" }}>
            No published snapshot yet. Trigger a sync in Curator Studio (`/admin`) or GitHub Actions.
          </p>
        </main>
        <Footer enabledDsps={nav.enabledDsps} />
      </div>
    );
  }

  const isArtists = chart.source.chartType === "artists";
  const periodUnit = chart.source.period === "daily" ? "Days" : "Weeks";
  const avatarMap = isArtists ? await getVerifiedArtistAvatarMap() : new Map<string, string>();
  const artistSlugMap = getVerifiedArtistSlugMap();
  const artistViewsMap = isArtists ? getPublicYouTubeArtistViewsMap() : null;

  const rows: OfficialChartRowItem[] = chart.entries.map((entry) => {
    const viewMetric = artistViewsMap
      ? artistViewsMap.get(normalizeArtistName(entry.title))
      : undefined;
    const totalViewsLabel = viewMetric ? formatCompactViews(viewMetric.totalViews) : null;
    const dailyViewsLabel =
      viewMetric?.dailyViews != null ? `+${formatCompactViews(viewMetric.dailyViews)}` : "—";

    return {
      id: `${chart.snapshot.id}-${entry.rank}`,
      rank: entry.rank,
      title: entry.title,
      artist: !isArtists
        ? `${entry.artist}${
            entry.featuredArtists.length > 0 ? ` feat. ${entry.featuredArtists.join(", ")}` : ""
          }`
        : undefined,
      artworkUrl: isArtists
        ? resolveArtistAvatar(entry.title, entry.thumbnailUrl, avatarMap)
        : entry.thumbnailUrl,
      href: entry.videoUrl,
      movementType: entry.movementType,
      movementDelta: entry.movementDelta,
      lastWeekRank: entry.previousRank,
      peakRank: entry.peakRank,
      periodsOnChart: entry.periodsOnChart ?? 1,
      periodUnit,
      metricBadge: null,
      metricSubLabel: null,
      totalViewsLabel: isArtists ? totalViewsLabel : null,
      dailyViewsLabel: isArtists ? dailyViewsLabel : null,
      firstEntryDate: chart.snapshot.reportingDate,
      isArtistChart: isArtists,
    };
  });

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav enabledDsps={nav.enabledDsps} />

      <main className="page-shell" style={{ flex: 1 }}>
        <div className="oc-two-col">
          <div className="oc-main-col">
            <OfficialChartList
              title={chart.source.displayName}
              dateLabel={chart.snapshot.reportingDate}
              description={`The ${chart.source.period} ranking of Tanzania's most-watched ${chart.source.chartType === "artists" ? "artists" : chart.source.chartType === "songs" ? "songs" : "music videos"} on YouTube.`}
              adPrefix={`yt-${slug}`}
              entries={rows}
              showArtistViewsColumns={isArtists}
              artistSlugMap={artistSlugMap}
              backHref="/charts?tab=youtube"
            />
          </div>
          <ChartSidebar
            defaultDate={chart.snapshot.reportingDate}
            cadence={chart.source.period === "daily" ? "daily" : "weekly"}
          />
        </div>

        <AdSlot slotId="chart-footer-banner" label="Advertisement" format="horizontal" />
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}

