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

export const dynamic = "force-dynamic";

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

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category } = await params;
  const meta = ALL_DSP_META[category as ChartCategorySlug];
  if (!meta) return { title: "Chart Not Found — Bongo Charts" };
  return {
    title: `${meta.title} — All Platforms | Bongo Charts Tanzania`,
    description: meta.subtitle,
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
