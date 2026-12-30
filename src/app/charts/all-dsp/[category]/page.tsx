import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChartTablePage } from "@/components/ChartTablePage";
import type { ChartCategorySlug } from "@/lib/dsp-registry";
import {
  getVerifiedArtistAvatarMap,
  resolveArtistAvatar,
} from "@/lib/artist-avatars";
import { getVerifiedArtistSlugMap } from "@/lib/artist-profiles";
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
      "Tanzania's flagship weekly ranking of the biggest and most popular songs across the country.",
  },
  albums: {
    chartSlug: "all_dsp_albums",
    title: "Bongo Top 50 Albums / EPs",
    subtitle:
      "Tanzania's flagship weekly ranking of the top-performing full-length albums and EPs.",
  },
  artists: {
    chartSlug: "all_dsp_artists",
    title: "Bongo Top 25 Artists",
    subtitle:
      "Tanzania's flagship weekly ranking of the most influential and top-performing recording artists.",
  },
};

const SITE_ORIGIN = "https://www.bongo-chart.com";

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

  let pageTitle: string;
  let pageDesc: string;
  let ogImageUrl: string;

  if (matchedEntry) {
    pageTitle = `${matchedEntry.display_title}${
      category !== "artists" && matchedEntry.display_artist
        ? ` by ${matchedEntry.display_artist}`
        : ""
    } — #${matchedEntry.rank} on ${meta.title} | Bongo Charts`;
    pageDesc = `#${matchedEntry.rank} on ${meta.title} (${periodLabel}). Track official Tanzanian music charts on Bongo Charts.`;
    ogImageUrl = matchedEntry.artwork_url || `${SITE_ORIGIN}/icon.png`;
  } else {
    pageTitle = `${meta.title} — All Platforms | Bongo Charts Tanzania`;
    pageDesc = meta.subtitle;
    ogImageUrl = chartData.entries[0]?.artwork_url || `${SITE_ORIGIN}/icon.png`;
  }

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
      images: [{ url: ogImageUrl, alt: pageTitle }],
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

  const artistSlugMap = getVerifiedArtistSlugMap();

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
      artistSlugMap={artistSlugMap}
      nav={{
        enabledDsps: nav.enabledDsps,
        pendingMatches: nav.pendingMatches,
      }}
    />
  );
}
