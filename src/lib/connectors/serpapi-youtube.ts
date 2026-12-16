export type YouTubeChartType = "music_videos" | "songs" | "artists";
export type YouTubeChartPeriod = "daily" | "weekly";

export type YouTubeSourceKey =
  | "youtube_videos_daily_tz"
  | "youtube_videos_weekly_tz"
  | "youtube_songs_weekly_tz"
  | "youtube_artists_weekly_tz";

export interface YouTubeSourceDefinition {
  sourceKey: YouTubeSourceKey;
  chartType: YouTubeChartType;
  period: YouTubeChartPeriod;
  displayName: string;
  sourceUrl: string;
  targetCount: number;
}

export const YOUTUBE_TZ_SOURCES: Record<YouTubeSourceKey, YouTubeSourceDefinition> = {
  youtube_videos_daily_tz: {
    sourceKey: "youtube_videos_daily_tz",
    chartType: "music_videos",
    period: "daily",
    displayName: "YouTube Top 100 Music Videos – Daily (Tanzania)",
    sourceUrl: "https://charts.youtube.com/charts/TopVideos/tz/daily",
    targetCount: 100,
  },
  youtube_videos_weekly_tz: {
    sourceKey: "youtube_videos_weekly_tz",
    chartType: "music_videos",
    period: "weekly",
    displayName: "YouTube Top 100 Music Videos – Weekly (Tanzania)",
    sourceUrl: "https://charts.youtube.com/charts/TopVideos/tz/weekly",
    targetCount: 100,
  },
  youtube_songs_weekly_tz: {
    sourceKey: "youtube_songs_weekly_tz",
    chartType: "songs",
    period: "weekly",
    displayName: "YouTube Top 100 Songs – Weekly (Tanzania)",
    sourceUrl: "https://charts.youtube.com/charts/TopSongs/tz/weekly",
    targetCount: 100,
  },
  youtube_artists_weekly_tz: {
    sourceKey: "youtube_artists_weekly_tz",
    chartType: "artists",
    period: "weekly",
    displayName: "YouTube Top 50 Artists – Weekly (Tanzania)",
    sourceUrl: "https://charts.youtube.com/charts/TopArtists/tz/weekly",
    targetCount: 50,
  },
};

export interface NormalizedSerpApiEntry {
  rank: number;
  previousRank: number | null;
  title: string;
  artist: string;
  featuredArtists: string[];
  videoId: string | null;
  videoUrl: string | null;
  channelId: string | null;
  kgmid: string | null;
  views: number | null;
  viewsChangePct: number | null;
  periodsOnChart: number | null;
  releaseDate: string | null;
  thumbnailUrl: string | null;
  raw: Record<string, unknown>;
}

export interface SerpApiChartResult {
  sourceKey: YouTubeSourceKey;
  countryCode: "TZ";
  chartType: YouTubeChartType;
  period: YouTubeChartPeriod;
  reportingDate: string;
  entries: NormalizedSerpApiEntry[];
  warnings: string[];
  responseMetadata: Record<string, unknown>;
}

export function hasSerpApiKey(): boolean {
  return Boolean((process.env.SERPAPI_KEY || "").trim());
}

/**
 * Fetches official Tanzania (gl=tz) YouTube Charts data from SerpApi.
 * Strictly enforces gl=tz, never substitutes global/other-country charts,
 * and retries once on transient network errors.
 */
export async function fetchSerpApiYouTubeChart(
  sourceKey: YouTubeSourceKey,
  overrideApiKey?: string
): Promise<SerpApiChartResult> {
  const apiKey = (overrideApiKey || process.env.SERPAPI_KEY || "").trim();
  if (!apiKey) {
    throw new Error("SERPAPI_KEY is not configured in environment variables.");
  }

  const def = YOUTUBE_TZ_SOURCES[sourceKey];
  if (!def) {
    throw new Error(`Unsupported YouTube source key: ${sourceKey}`);
  }

  const params = new URLSearchParams({
    engine: "youtube_charts",
    gl: "tz",
    chart: def.chartType,
    period: def.period,
    api_key: apiKey,
  });

  const url = `https://serpapi.com/search.json?${params.toString()}`;
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(20000),
        cache: "no-store",
      });

      const json = (await res.json()) as Record<string, unknown>;
      if (!res.ok || json.error) {
        throw new Error(
          `SerpApi error (HTTP ${res.status}): ${String(json.error || res.statusText)}`
        );
      }

      const searchParams = (json.search_parameters || {}) as Record<string, unknown>;
      if (String(searchParams.gl || "").toLowerCase() !== "tz") {
        throw new Error(`Country mismatch: expected gl=tz, received gl=${String(searchParams.gl)}`);
      }

      const chartInfo = (json.chart_information || {}) as Record<string, unknown>;
      const rawResults = Array.isArray(json.chart_results)
        ? (json.chart_results as Array<Record<string, unknown>>)
        : [];

      const warnings: string[] = [];
      if (rawResults.length === 0) {
        throw new Error(`SerpApi returned 0 entries for ${sourceKey}.`);
      }
      if (rawResults.length < def.targetCount) {
        warnings.push(
          `Expected up to ${def.targetCount} entries, received ${rawResults.length}.`
        );
      }

      const reportingDate = String(
        chartInfo.chart_period ||
          chartInfo.date ||
          new Date().toISOString().slice(0, 10)
      );

      const entries: NormalizedSerpApiEntry[] = [];
      const seenRanks = new Set<number>();

      for (const item of rawResults) {
        const rank = Number(item.position);
        if (!Number.isFinite(rank) || rank < 1 || seenRanks.has(rank)) continue;
        seenRanks.add(rank);

        const prevRank =
          item.previous_position != null && Number.isFinite(Number(item.previous_position))
            ? Number(item.previous_position)
            : null;
        const periodsOnChart =
          item.periods_on_chart != null && Number.isFinite(Number(item.periods_on_chart))
            ? Number(item.periods_on_chart)
            : null;
        const views =
          item.views != null && Number.isFinite(Number(item.views))
            ? Math.round(Number(item.views))
            : null;
        const viewsChangePct =
          item.views_change_percentage != null &&
          Number.isFinite(Number(item.views_change_percentage))
            ? Number(item.views_change_percentage)
            : null;

        if (def.chartType === "artists") {
          const name = String(item.name || "").trim();
          if (!name) continue;
          entries.push({
            rank,
            previousRank: prevRank,
            title: name,
            artist: name,
            featuredArtists: [],
            videoId: null,
            videoUrl: item.channel_link ? String(item.channel_link) : item.link ? String(item.link) : null,
            channelId: item.channel_id ? String(item.channel_id) : null,
            kgmid: item.kgmid ? String(item.kgmid) : null,
            views,
            viewsChangePct,
            periodsOnChart,
            releaseDate: null,
            thumbnailUrl: item.thumbnail ? String(item.thumbnail) : null,
            raw: item,
          });
        } else {
          const title = String(item.title || "").trim();
          if (!title) continue;

          const artistsArr = Array.isArray(item.artists)
            ? (item.artists as Array<{ name?: string; kgmid?: string }>)
            : [];
          const channelObj = (item.channel || {}) as { name?: string; channel_id?: string };

          const primaryArtist =
            artistsArr[0]?.name?.trim() || channelObj.name?.trim() || "Unknown Artist";
          const featuredArtists = artistsArr
            .slice(1)
            .map((a) => String(a.name || "").trim())
            .filter(Boolean);

          const videoId = item.video_id ? String(item.video_id).trim() : null;
          const videoUrl = item.link
            ? String(item.link)
            : videoId
            ? `https://www.youtube.com/watch?v=${videoId}`
            : null;
          const thumbnailUrl = item.thumbnail
            ? String(item.thumbnail)
            : videoId
            ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
            : null;

          entries.push({
            rank,
            previousRank: prevRank,
            title,
            artist: primaryArtist,
            featuredArtists,
            videoId,
            videoUrl,
            channelId: channelObj.channel_id ? String(channelObj.channel_id) : null,
            kgmid: artistsArr[0]?.kgmid ? String(artistsArr[0].kgmid) : null,
            views,
            viewsChangePct,
            periodsOnChart,
            releaseDate: item.release_date ? String(item.release_date) : null,
            thumbnailUrl,
            raw: item,
          });
        }
      }

      entries.sort((a, b) => a.rank - b.rank);

      return {
        sourceKey,
        countryCode: "TZ",
        chartType: def.chartType,
        period: def.period,
        reportingDate,
        entries: def.chartType === "artists" ? entries.slice(0, 50) : entries.slice(0, 100),
        warnings,
        responseMetadata: {
          chart_information: chartInfo,
          total_raw_results: rawResults.length,
        },
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
  }

  throw lastError || new Error(`Failed to fetch ${sourceKey} from SerpApi`);
}
