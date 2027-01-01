import React from "react";
import { notFound } from "next/navigation";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { AdSlot } from "@/components/AdSlot";
import { OfficialChartList, type OfficialChartRowItem } from "@/components/OfficialChartList";
import { ChartSidebar } from "@/components/ChartSidebar";
import { getNavigationShellData } from "@/lib/queries";
import {
  getAllTimeChartAsync,
  type AllTimeCategory,
  type AllTimePlatform,
} from "@/lib/all-time-streams";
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

export const revalidate = 300;

const PLATFORM_META: Record<AllTimePlatform, { label: string; metricLabel: string }> = {
  all_dsp: { label: "Bongo Charts All-Time", metricLabel: "Total Verified Streams" },
  spotify: { label: "Spotify All-Time", metricLabel: "Total Spotify Streams" },
  audiomack: { label: "Audiomack All-Time", metricLabel: "Total Audiomack Plays" },
  youtube: { label: "YouTube All-Time", metricLabel: "Total YouTube Views" },
};

const CATEGORY_LABELS: Record<AllTimeCategory, string> = {
  songs: "Most Streamed Songs",
  albums: "Most Streamed Albums",
  artists: "Most Streamed Artists",
};

function formatDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default async function AllTimeChartPage({
  params,
}: {
  params: Promise<{ platform: string; category: string }>;
}) {
  const { platform: rawPlatform, category: rawCategory } = await params;
  const platform = rawPlatform.replace(/-/g, "_") as AllTimePlatform;
  const category = rawCategory as AllTimeCategory;

  if (!PLATFORM_META[platform] || !CATEGORY_LABELS[category]) {
    notFound();
  }

  const nav = getNavigationShellData();
  const chart = await getAllTimeChartAsync(platform, category);
  const avatarMap = category === "artists" ? await getVerifiedArtistAvatarMap() : new Map<string, string>();
  const isYouTube = platform === "youtube";
  const isYtArtists = isYouTube && category === "artists";
  const ytArtistViewsMap = isYtArtists ? getPublicYouTubeArtistViewsMap() : null;
  const meta = PLATFORM_META[platform];
  const title = `${meta.label} · ${CATEGORY_LABELS[category]}`;
  const metricColHeader =
    platform === "youtube"
      ? "Total Views"
      : platform === "audiomack"
      ? "Total Plays"
      : "Total Streams";

  const rows: OfficialChartRowItem[] = chart.entries.slice(0, 50).map((entry) => {
    let movementType: OfficialChartRowItem["movementType"] = "inaugural";
    let movementDelta: number | null = null;
    if (!chart.hasPriorSnapshot) {
      movementType = "inaugural";
    } else if (entry.previousRank != null) {
      if (entry.rank < entry.previousRank) {
        movementType = "up";
        movementDelta = entry.previousRank - entry.rank;
      } else if (entry.rank > entry.previousRank) {
        movementType = "down";
        movementDelta = entry.rank - entry.previousRank;
      } else {
        movementType = "same";
      }
    } else if (entry.firstEntryDate && entry.firstEntryDate < chart.snapshotDate) {
      movementType = "re-entry";
    } else {
      movementType = "new";
    }

    const viewMetric = ytArtistViewsMap
      ? ytArtistViewsMap.get(normalizeArtistName(entry.title))
      : undefined;
    const totalViewsLabel = isYtArtists
      ? formatCompactViews(viewMetric?.totalViews ?? entry.totalStreams)
      : formatCompactViews(entry.totalStreams);

    return {
      id: String(entry.id),
      rank: entry.rank,
      title: entry.title,
      artist: category !== "artists" ? entry.artist : undefined,
      artworkUrl:
        category === "artists"
          ? resolveArtistAvatar(entry.title, entry.artworkUrl, avatarMap)
          : entry.artworkUrl,
      movementType,
      movementDelta,
      lastWeekRank: null,
      peakRank: null,
      metricBadge: null,
      metricSubLabel: null,
      totalViewsLabel,
      dailyViewsLabel: null,
      isArtistChart: category === "artists",
    };
  });

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav enabledDsps={nav.enabledDsps} />

      <main className="page-shell" style={{ flex: 1 }}>
        <div className="oc-two-col">
          <div className="oc-main-col">
            <OfficialChartList
              title={title}
              dateLabel={`Updated ${formatDate(chart.snapshotDate)}`}
              description={`The all-time ranking of Tanzania's biggest ${category} by cumulative lifetime performance.`}
              adPrefix={`all-time-${platform}-${category}`}
              entries={rows}
              showArtistViewsColumns={false}
              singleMetricColHeader={metricColHeader}
              hideHistoryColumns={true}
              artistSlugMap={getVerifiedArtistSlugMap()}
              backHref="/charts?tab=all-time"
              emptyMessage={`No verified all-time stream entries available yet for ${title}. Run a sync in Curator Studio or wait for the next scheduled update.`}
            />
          </div>
          <ChartSidebar defaultDate={chart.snapshotDate} cadence="all-time" />
        </div>

        <AdSlot slotId="chart-footer-banner" label="Advertisement" format="horizontal" />
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}

