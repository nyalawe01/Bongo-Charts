import type {
  NormalizedSerpApiEntry,
  SerpApiChartResult,
  YouTubeSourceKey,
} from "./serpapi-youtube";
import { YOUTUBE_TZ_SOURCES } from "./serpapi-youtube";

const YTM_ORIGIN = "https://music.youtube.com";
const YTM_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const YTM_CLIENT_VERSION = "1.20261201.01.00";

const TZ_BROWSE_IDS: Record<YouTubeSourceKey, string> = {
  youtube_songs_weekly_tz: "VLPL4fGSI1pDJn4CI0qH2JZYs2qGXo1itpCG",
  youtube_videos_daily_tz: "VLPL4fGSI1pDJn7vQOZ1go2Xnfy2ephcg-xW",
  youtube_videos_weekly_tz: "VLPL4fGSI1pDJn7-3qlPahSCN5PagP0L1p6r",
  youtube_artists_weekly_tz: "FEmusic_charts",
};

let cachedInnertubeKey: string | null = null;

export async function getYtmInnertubeKey(): Promise<string> {
  if (cachedInnertubeKey) return cachedInnertubeKey;
  const res = await fetch(`${YTM_ORIGIN}/`, {
    headers: {
      "User-Agent": YTM_USER_AGENT,
      "Accept-Language": "en-US,en;q=0.9",
      Cookie: "CONSENT=YES+cb; SOCS=CAI",
    },
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`YouTube Music homepage returned HTTP ${res.status}`);
  }
  const html = await res.text();
  const match = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/);
  if (!match?.[1]) {
    throw new Error("Could not extract YouTube Music INNERTUBE_API_KEY");
  }
  cachedInnertubeKey = match[1];
  return cachedInnertubeKey;
}

async function ytmBrowse(
  browseId: string,
  extra: Record<string, unknown> = {}
): Promise<Record<string, unknown>> {
  const key = await getYtmInnertubeKey();
  const res = await fetch(`${YTM_ORIGIN}/youtubei/v1/browse?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: YTM_ORIGIN,
      "User-Agent": YTM_USER_AGENT,
      "Accept-Language": "en-US,en;q=0.9",
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: "WEB_REMIX",
          clientVersion: YTM_CLIENT_VERSION,
          hl: "en",
          gl: "TZ",
        },
      },
      browseId,
      ...extra,
    }),
    signal: AbortSignal.timeout(20000),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`YouTube Music browse (${browseId}) returned HTTP ${res.status}`);
  }
  return (await res.json()) as Record<string, unknown>;
}

function splitArtistNames(raw: string): string[] {
  return raw
    .split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b|\bx\b|\band\b)\s*/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !/^(?:\d+\s*(?:views|plays|subscribers)|chart|song|video|20\d{2})$/i.test(s));
}

function extractInlineFeaturedFromTitle(title: string): string[] {
  const m = title.match(/(?:\(|\[|\b)(?:feat\.?|ft\.?)\s+([^)\]]+)/i);
  if (!m?.[1]) return [];
  return splitArtistNames(m[1]);
}

function pickLargestThumbnail(
  thumbs: Array<{ url?: string; width?: number }> | undefined,
  videoId: string | null
): string | null {
  if (Array.isArray(thumbs) && thumbs.length > 0) {
    const sorted = [...thumbs]
      .filter((t) => Boolean(t?.url))
      .sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
    if (sorted[0]?.url) return sorted[0].url;
  }
  return videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null;
}

async function fetchVideoViewsMap(videoIds: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey || videoIds.length === 0) return map;

  const unique = [...new Set(videoIds.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    try {
      const params = new URLSearchParams({
        part: "statistics",
        id: chunk.join(","),
        key: apiKey,
      });
      const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params.toString()}`, {
        signal: AbortSignal.timeout(12000),
        cache: "no-store",
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        items?: Array<{ id?: string; statistics?: { viewCount?: string } }>;
      };
      for (const item of json.items ?? []) {
        if (!item.id) continue;
        const v = Number(item.statistics?.viewCount);
        if (Number.isFinite(v) && v >= 0) {
          map.set(item.id, Math.round(v));
        }
      }
    } catch {
      // Non-fatal: continue without view enrichment
    }
  }
  return map;
}

interface YtmRun {
  text?: string;
  navigationEndpoint?: { browseEndpoint?: { browseId?: string } };
}

interface YtmListItem {
  musicResponsiveListItemRenderer?: {
    flexColumns?: Array<{
      musicResponsiveListItemFlexColumnRenderer?: {
        text?: { runs?: YtmRun[] };
      };
    }>;
    customIndexColumn?: {
      musicCustomIndexColumnRenderer?: {
        text?: { runs?: YtmRun[] };
      };
    };
    playlistItemData?: { videoId?: string };
    navigationEndpoint?: {
      browseEndpoint?: { browseId?: string };
      watchEndpoint?: { videoId?: string };
    };
    thumbnail?: {
      musicThumbnailRenderer?: {
        thumbnail?: { thumbnails?: Array<{ url?: string; width?: number }> };
      };
    };
  };
}

/**
 * Fetches official YouTube Charts Tanzania data directly from YouTube Music's public browse API ($0, no SerpApi key required).
 */
export async function fetchDirectYouTubeMusicTanzaniaChart(
  sourceKey: YouTubeSourceKey
): Promise<SerpApiChartResult> {
  const def = YOUTUBE_TZ_SOURCES[sourceKey];
  if (!def) {
    throw new Error(`Unsupported YouTube source key: ${sourceKey}`);
  }
  const browseId = TZ_BROWSE_IDS[sourceKey];
  const reportingDate = new Date().toISOString().slice(0, 10);
  const warnings: string[] = [];

  if (sourceKey === "youtube_artists_weekly_tz") {
    const json = await ytmBrowse(browseId, { formData: { selectedValues: ["TZ"] } });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sections: any[] =
      (json as any)?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content
        ?.sectionListRenderer?.contents || [];

    const artistSection =
      sections.find((s) => {
        const shelf = s?.musicCarouselShelfRenderer || s?.musicShelfRenderer;
        const headerText =
          shelf?.header?.musicCarouselShelfBasicHeaderRenderer?.title?.runs
            ?.map((r: YtmRun) => r.text || "")
            .join("") ||
          shelf?.title?.runs?.map((r: YtmRun) => r.text || "").join("") ||
          "";
        return /top artists/i.test(headerText);
      }) || sections[2];

    const shelf = artistSection?.musicCarouselShelfRenderer || artistSection?.musicShelfRenderer;
    const rawItems: YtmListItem[] = Array.isArray(shelf?.contents) ? shelf.contents : [];

    const entries: NormalizedSerpApiEntry[] = [];
    rawItems.forEach((it, idx) => {
      const li = it?.musicResponsiveListItemRenderer;
      if (!li) return;
      const name = (li.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [])
        .map((r) => r.text || "")
        .join("")
        .trim();
      if (!name) return;

      const rankText = (li.customIndexColumn?.musicCustomIndexColumnRenderer?.text?.runs || [])
        .map((r) => r.text || "")
        .join("")
        .trim();
      const parsedRank = parseInt(rankText, 10);
      const rank = Number.isFinite(parsedRank) && parsedRank > 0 ? parsedRank : idx + 1;

      const channelId = li.navigationEndpoint?.browseEndpoint?.browseId || null;
      const thumbnailUrl = pickLargestThumbnail(
        li.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails,
        null
      );

      entries.push({
        rank,
        previousRank: null,
        title: name,
        artist: name,
        featuredArtists: [],
        videoId: null,
        videoUrl: channelId ? `https://music.youtube.com/channel/${channelId}` : null,
        channelId,
        kgmid: null,
        views: null,
        viewsChangePct: null,
        periodsOnChart: null,
        releaseDate: null,
        thumbnailUrl,
        raw: { source: "youtube_music_charts_direct", browseId },
      });
    });

    if (entries.length === 0) {
      throw new Error(`YouTube Music direct API returned 0 entries for ${sourceKey}.`);
    }

    entries.sort((a, b) => a.rank - b.rank);
    return {
      sourceKey,
      countryCode: "TZ",
      chartType: def.chartType,
      period: def.period,
      reportingDate,
      entries: entries.slice(0, 100),
      warnings,
      responseMetadata: {
        provider: "youtube_music_charts_direct",
        regionCode: "TZ",
        browseId,
        total_raw_results: rawItems.length,
      },
    };
  }

  // Playlist-backed sources: songs weekly, videos daily, videos weekly
  const json = await ytmBrowse(browseId);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const items: YtmListItem[] =
    (json as any)?.contents?.twoColumnBrowseResultsRenderer?.secondaryContents?.sectionListRenderer
      ?.contents?.[0]?.musicPlaylistShelfRenderer?.contents || [];

  const preliminary: Array<{
    rank: number;
    title: string;
    primaryArtist: string;
    featuredArtists: string[];
    videoId: string | null;
    channelId: string | null;
    thumbnailUrl: string | null;
  }> = [];

  items.forEach((it, idx) => {
    const li = it?.musicResponsiveListItemRenderer;
    if (!li) return;
    const title = (li.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [])
      .map((r) => r.text || "")
      .join("")
      .trim();
    if (!title) return;

    const subRuns = li.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
    const linkedRuns = subRuns.filter((r) =>
      r.navigationEndpoint?.browseEndpoint?.browseId?.startsWith("UC")
    );
    const linkedArtistNames = linkedRuns.map((r) => (r.text || "").trim()).filter(Boolean);
    const channelId = linkedRuns[0]?.navigationEndpoint?.browseEndpoint?.browseId || null;

    const subText = subRuns.map((r) => r.text || "").join("").trim();
    const splitSub = splitArtistNames(subText);
    const inlineFeat = extractInlineFeaturedFromTitle(title);

    const combined: string[] = [];
    const seenLower = new Set<string>();
    const addArtist = (name: string) => {
      const clean = name.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seenLower.has(key)) return;
      seenLower.add(key);
      combined.push(clean);
    };

    for (const a of linkedArtistNames) addArtist(a);
    for (const a of splitSub) addArtist(a);
    for (const a of inlineFeat) addArtist(a);

    const primaryArtist = combined[0] || "Unknown Artist";
    const featuredArtists = combined.slice(1);
    const videoId =
      li.playlistItemData?.videoId || li.navigationEndpoint?.watchEndpoint?.videoId || null;
    const thumbnailUrl = pickLargestThumbnail(
      li.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails,
      videoId
    );

    preliminary.push({
      rank: idx + 1,
      title,
      primaryArtist,
      featuredArtists,
      videoId,
      channelId,
      thumbnailUrl,
    });
  });

  if (preliminary.length === 0) {
    throw new Error(`YouTube Music direct API returned 0 entries for ${sourceKey}.`);
  }

  const viewsMap = await fetchVideoViewsMap(
    preliminary.map((p) => p.videoId).filter((v): v is string => Boolean(v))
  );

  const entries: NormalizedSerpApiEntry[] = preliminary.slice(0, 100).map((p) => ({
    rank: p.rank,
    previousRank: null,
    title: p.title,
    artist: p.primaryArtist,
    featuredArtists: p.featuredArtists,
    videoId: p.videoId,
    videoUrl: p.videoId ? `https://www.youtube.com/watch?v=${p.videoId}` : null,
    channelId: p.channelId,
    kgmid: null,
    views: p.videoId && viewsMap.has(p.videoId) ? viewsMap.get(p.videoId)! : null,
    viewsChangePct: null,
    periodsOnChart: null,
    releaseDate: null,
    thumbnailUrl: p.thumbnailUrl,
    raw: { source: "youtube_music_charts_direct", browseId },
  }));

  if (entries.length < def.targetCount) {
    warnings.push(`Expected up to ${def.targetCount} entries, received ${entries.length}.`);
  }

  return {
    sourceKey,
    countryCode: "TZ",
    chartType: def.chartType,
    period: def.period,
    reportingDate,
    entries,
    warnings,
    responseMetadata: {
      provider: "youtube_music_charts_direct",
      regionCode: "TZ",
      browseId,
      total_raw_results: items.length,
    },
  };
}
