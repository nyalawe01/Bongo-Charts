import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChartTablePage } from "@/components/ChartTablePage";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import type { ChartCategorySlug } from "@/lib/dsp-registry";
import {
  getVerifiedArtistAvatarMap,
  resolveArtistAvatar,
} from "@/lib/artist-avatars";
import { getPublicYouTubeArtistViewsMap } from "@/lib/youtube-artist-views-queries";
import {
  ChartScope,
  getDspChartPageData,
  getNavigationShellData,
  PeriodType,
} from "@/lib/queries";

export const revalidate = 300;

const CAT_HEADINGS: Record<ChartCategorySlug, string> = {
  songs: "Top 50 Songs",
  albums: "Top 50 Albums / EPs",
  artists: "Top 25 Artists",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ dsp: string; category: string }>;
}): Promise<Metadata> {
  const { dsp, category } = await params;
  if (category !== "songs" && category !== "albums" && category !== "artists") {
    return { title: "Chart Not Found — Bongo Charts" };
  }
  const data = getDspChartPageData({ dspRouteSlug: dsp, category });
  if (!data) return { title: "DSP Not Enabled — Bongo Charts" };
  const isSpotifyListeners = data.dsp.dsp_slug === "spotify" && category === "artists";
  return {
    title: isSpotifyListeners
      ? "Spotify Monthly Listeners — Tanzania | Bongo Charts"
      : `${data.dsp.name} Tanzania ${CAT_HEADINGS[category]} | Bongo Charts`,
    description: isSpotifyListeners
      ? "Monthly listener chart for Tanzanian artists on Spotify."
      : `Official ${data.dsp.name} Tanzania ${CAT_HEADINGS[category]} ranked using platform-native ${data.dsp.name} metrics.`,
  };
}

export default async function IndividualDspChartRoute({
  params,
  searchParams,
}: {
  params: Promise<{ dsp: string; category: string }>;
  searchParams: Promise<{ period?: string; edition?: string; scope?: string }>;
}) {
  const { dsp, category } = await params;
  if (category !== "songs" && category !== "albums" && category !== "artists") {
    notFound();
  }

  const sp = await searchParams;
  const periodType: PeriodType =
    sp.period === "daily" ? "daily" : sp.period === "monthly" ? "monthly" : "weekly";
  const scope: ChartScope = sp.scope === "all_tz" ? "all_tz" : "tanzanian";

  const result = getDspChartPageData({
    dspRouteSlug: dsp,
    category,
    periodType,
    periodKey: sp.edition,
    scope,
  });
  const nav = getNavigationShellData();

  if (!result) {
    notFound();
  }

  if (result.unsupportedCategory || !result.chart) {
    return (
      <>
        <GlobalNav
          enabledDsps={nav.enabledDsps}
          pendingMatches={nav.pendingMatches}
          latestPublicationDate={nav.latestPublicationDate}
          latestEditionStatus={nav.latestEditionStatus}
        />
        <main className="page-shell">
          <div className="panel empty-state">
            <h3>
              {result.dsp.name} Does Not Publish a Tanzania {CAT_HEADINGS[category]} Chart
            </h3>
            <p style={{ maxWidth: 560, margin: "10px auto 22px" }}>
              {result.dsp.unavailable_metrics_note} Bongo Charts never displays unsupported chart
              categories or fabricated metrics.
            </p>
            <div style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
              {result.dsp.supported_categories.map((cat) => (
                <Link
                  key={cat}
                  href={`/charts/dsp/${result.dsp.route_slug}/${cat}`}
                  className="btn btn-cobalt"
                >
                  View {result.dsp.name} {CAT_HEADINGS[cat]} →
                </Link>
              ))}
              <Link href="/charts/all-dsp/albums" className="btn btn-outline">
                View All-DSP Top 50 Albums / EPs
              </Link>
            </div>
          </div>
        </main>
        <Footer enabledDsps={nav.enabledDsps} />
      </>
    );
  }

  const isSpotifyMonthlyListeners =
    result.dsp.dsp_slug === "spotify" && category === "artists";
  const title = isSpotifyMonthlyListeners
    ? "Spotify Monthly Listeners"
    : `${result.dsp.name} ${CAT_HEADINGS[category]}`;
  const cadenceLabel =
    periodType === "daily" ? "daily" : periodType === "monthly" ? "monthly" : "weekly";
  const subtitle = isSpotifyMonthlyListeners
    ? "Monthly listener chart for Tanzanian artists on Spotify."
    : `The ${cadenceLabel} ranking of Tanzania's top-performing ${category} on ${result.dsp.name}.`;

  const avatarMap = category === "artists" ? await getVerifiedArtistAvatarMap() : new Map<string, string>();
  const entries =
    category === "artists"
      ? result.chart.entries.map((e) => ({
          ...e,
          artwork_url: resolveArtistAvatar(e.display_title, e.artwork_url, avatarMap),
        }))
      : result.chart.entries;

  let artistChannelViews: Record<string, { totalViews: number; dailyViews: number | null }> | undefined;
  if (result.dsp.dsp_slug === "youtube" && category === "artists") {
    const viewMap = getPublicYouTubeArtistViewsMap();
    artistChannelViews = {};
    for (const [norm, m] of viewMap.entries()) {
      artistChannelViews[norm] = { totalViews: m.totalViews, dailyViews: m.dailyViews };
    }
  }

  return (
    <ChartTablePage
      mode="individual-dsp"
      category={category}
      dsp={result.dsp}
      title={title}
      subtitle={subtitle}
      basePath={`/charts/dsp/${result.dsp.route_slug}/${category}`}
      periodType={periodType}
      scope={scope}
      edition={result.chart.edition}
      availableEditions={result.chart.availableEditions}
      entries={entries}
      artistChannelViews={artistChannelViews}
      nav={{
        enabledDsps: nav.enabledDsps,
        pendingMatches: nav.pendingMatches,
      }}
    />
  );
}
