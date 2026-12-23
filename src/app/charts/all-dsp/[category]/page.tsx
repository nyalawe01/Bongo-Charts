import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChartTablePage } from "@/components/ChartTablePage";
import type { ChartCategorySlug } from "@/lib/dsp-registry";
import {
  getVerifiedArtistAvatarMap,
  resolveArtistAvatar,
} from "@/lib/artist-avatars";
import {
  ChartScope,
  getChartPageData,
  getNavigationShellData,
  PeriodType,
} from "@/lib/queries";

export const revalidate = 300;

const ALL_DSP_META: Record<
  ChartCategorySlug,
  { chartSlug: string; title: string; subtitle: string }
> = {
  songs: {
    chartSlug: "all_dsp_songs",
    title: "Bongo Top 50 Songs",
    subtitle:
      "Tanzania's flagship aggregate song ranking calculated from normalized platform ranking performance across verified digital streaming platforms.",
  },
  albums: {
    chartSlug: "all_dsp_albums",
    title: "Bongo Top 50 Albums / EPs",
    subtitle:
      "Tanzania's flagship Top 50 full-length albums and EPs matched across verified DSPs with edition-preserving release normalization.",
  },
  artists: {
    chartSlug: "all_dsp_artists",
    title: "Bongo Top 25 Artists",
    subtitle:
      "Tanzania's flagship Top 25 recording artists scored from lead song credits, featured artist contributions, and charting albums/EPs.",
  },
};

import { getPrimaryAchievement, type SharePayload } from "@/lib/sharing/achievement-engine";
import { buildShareCardUrl, SITE_ORIGIN } from "@/lib/sharing/social-sharing";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ category: string }>;
  searchParams: Promise<{ period?: string; edition?: string; scope?: string; entry?: string }>;
}): Promise<Metadata> {
  const { category } = await params;
  const meta = ALL_DSP_META[category as ChartCategorySlug];
  if (!meta) return { title: "Chart Not Found — Bongo Charts" };

  const sp = await searchParams;
  const periodType: PeriodType =
    sp.period === "daily" ? "daily" : sp.period === "monthly" ? "monthly" : "weekly";
  const scope: ChartScope = sp.scope === "all_tz" ? "all_tz" : "tanzanian";
  const chartData = getChartPageData({
    chartSlug: meta.chartSlug,
    periodType,
    periodKey: sp.edition,
    scope,
  });

  const entryRank = sp.entry ? Number.parseInt(sp.entry, 10) : null;
  const matchedEntry =
    entryRank && Number.isFinite(entryRank)
      ? chartData.entries.find((e) => e.rank === entryRank)
      : null;

  const periodLabel =
    periodType === "daily"
      ? `Daily · ${chartData.edition.publication_date}`
      : periodType === "monthly"
      ? `Monthly · ${chartData.edition.period_key}`
      : `Week of ${chartData.edition.publication_date}`;

  const canonicalPath = `/charts/all-dsp/${category}?period=${periodType}&scope=${scope}${
    matchedEntry ? `&entry=${matchedEntry.rank}` : ""
  }`;
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;

  let payload: SharePayload;
  let pageTitle: string;
  let pageDesc: string;

  if (matchedEntry) {
    payload = {
      type:
        category === "artists"
          ? "artist"
          : category === "albums"
          ? "album"
          : "song",
      title: matchedEntry.display_title,
      artist: category === "artists" ? undefined : matchedEntry.display_artist,
      artworkUrl: matchedEntry.artwork_url,
      rank: matchedEntry.rank,
      previousRank: chartData.edition.has_prior_edition
        ? matchedEntry.last_week_rank
        : null,
      peakRank: matchedEntry.peak_rank,
      weeksOnChart: matchedEntry.weeks_on_chart,
      periodUnit: periodType === "daily" ? "Days" : "Weeks",
      movementType: matchedEntry.movement_type,
      movementDelta: matchedEntry.movement_delta,
      chartName: meta.title,
      platform: "All Platforms · Tanzania",
      periodLabel,
      canonicalUrl,
    };
    const ach = getPrimaryAchievement(payload);
    pageTitle = `${matchedEntry.display_title}${
      category !== "artists" && matchedEntry.display_artist
        ? ` by ${matchedEntry.display_artist}`
        : ""
    } — ${ach.headline} | Bongo Charts`;
    pageDesc = `${ach.headline} (${periodLabel}). Track official Tanzanian music charts on Bongo Charts.`;
  } else {
    payload = {
      type: "chart",
      title: meta.title,
      artworkUrl: chartData.entries[0]?.artwork_url ?? null,
      chartName: meta.title,
      platform: "All Platforms · Tanzania",
      periodLabel,
      topHighlights: chartData.entries.slice(0, 3).map((e) => ({
        rank: e.rank,
        title: e.display_title,
        artist: category === "artists" ? undefined : e.display_artist,
      })),
      canonicalUrl,
    };
    pageTitle = `${meta.title} — All Platforms | Bongo Charts Tanzania`;
    pageDesc = meta.subtitle;
  }

  const achievement = getPrimaryAchievement(payload);
  const ogImageUrl = buildShareCardUrl(payload, "og", achievement, true);

  return {
    title: pageTitle,
    description: pageDesc,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title: pageTitle,
      description: pageDesc,
      url: canonicalUrl,
      siteName: "Bongo Charts",
      type: "website",
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: pageTitle }],
    },
    twitter: {
      card: "summary_large_image",
      title: pageTitle,
      description: pageDesc,
      images: [ogImageUrl],
    },
  };
}

export default async function AllDspChartRoute({
  params,
  searchParams,
}: {
  params: Promise<{ category: string }>;
  searchParams: Promise<{ period?: string; edition?: string; scope?: string }>;
}) {
  const { category } = await params;
  if (category !== "songs" && category !== "albums" && category !== "artists") {
    notFound();
  }

  const sp = await searchParams;
  const periodType: PeriodType =
    sp.period === "daily" ? "daily" : sp.period === "monthly" ? "monthly" : "weekly";
  const scope: ChartScope = sp.scope === "all_tz" ? "all_tz" : "tanzanian";
  const meta = ALL_DSP_META[category];

  const chartData = getChartPageData({
    chartSlug: meta.chartSlug,
    periodType,
    periodKey: sp.edition,
    scope,
  });
  const nav = getNavigationShellData();

  const avatarMap = category === "artists" ? await getVerifiedArtistAvatarMap() : new Map<string, string>();
  const entries =
    category === "artists"
      ? chartData.entries.map((e) => ({
          ...e,
          artwork_url: resolveArtistAvatar(e.display_title, e.artwork_url, avatarMap),
        }))
      : chartData.entries;

  return (
    <ChartTablePage
      mode="all-dsp"
      category={category}
      title={meta.title}
      subtitle={meta.subtitle}
      basePath={`/charts/all-dsp/${category}`}
      periodType={periodType}
      scope={scope}
      edition={chartData.edition}
      availableEditions={chartData.availableEditions}
      entries={entries}
      nav={{
        enabledDsps: nav.enabledDsps,
        pendingMatches: nav.pendingMatches,
      }}
    />
  );
}
