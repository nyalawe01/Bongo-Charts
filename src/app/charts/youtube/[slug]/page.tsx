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
  getVerifiedArtistAvatarMap,
  resolveArtistAvatar,
} from "@/lib/artist-avatars";
import type { YouTubeSourceKey } from "@/lib/connectors/serpapi-youtube";

export const revalidate = 300;

const SLUG_TO_SOURCE: Record<string, YouTubeSourceKey> = {
  songs: "youtube_songs_weekly_tz",
  artists: "youtube_artists_weekly_tz",
  "videos-daily": "youtube_videos_daily_tz",
  "videos-weekly": "youtube_videos_weekly_tz",
};

function formatViews(n: number | null): string | null {
  if (n == null || !Number.isFinite(n)) return null;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M views`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K views`;
  return `${n.toLocaleString()} views`;
}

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

  const rows: OfficialChartRowItem[] = chart.entries.map((entry) => ({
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
    metricBadge: formatViews(entry.views),
    metricSubLabel: "YouTube Views",
    firstEntryDate: chart.snapshot.reportingDate,
    isArtistChart: isArtists,
  }));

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

