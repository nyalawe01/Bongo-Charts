export interface YouTubeTzVideo {
  videoId: string;
  title: string;
  channelId: string;
  channelTitle: string;
  viewCount: number;
  likeCount: number;
  publishedAt: string;
  thumbnailUrl: string | null;
  rank?: number;
}

export function hasYouTubeApiKey(): boolean {
  return Boolean(process.env.YOUTUBE_API_KEY);
}

export function parseYouTubeChannelInput(input: string): {
  channelId: string | null;
  handle: string | null;
} {
  const trimmed = input.trim();
  if (!trimmed) return { channelId: null, handle: null };

  const channelMatch = trimmed.match(/youtube\.com\/channel\/(UC[A-Za-z0-9_-]{20,})/i);
  if (channelMatch) return { channelId: channelMatch[1], handle: null };

  if (/^UC[A-Za-z0-9_-]{20,}$/.test(trimmed)) {
    return { channelId: trimmed, handle: null };
  }

  const handleMatch = trimmed.match(/youtube\.com\/(@[A-Za-z0-9_.-]+)/i);
  if (handleMatch) return { channelId: null, handle: handleMatch[1] };

  if (trimmed.startsWith("@")) {
    return { channelId: null, handle: trimmed };
  }

  return { channelId: null, handle: `@${trimmed.replace(/^@/, "")}` };
}

/**
 * Fetches live YouTube Music Most Popular chart in Tanzania (regionCode=TZ, videoCategoryId=10)
 * when YOUTUBE_API_KEY is configured.
 */
export async function fetchYouTubeTanzaniaMostPopular(): Promise<YouTubeTzVideo[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return [];

  const params = new URLSearchParams({
    part: "snippet,statistics",
    chart: "mostPopular",
    regionCode: "TZ",
    videoCategoryId: "10",
    maxResults: "50",
    key: apiKey,
  });

  try {
    const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params.toString()}`, {
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      items?: Array<{
        id: string;
        snippet: {
          title: string;
          channelId: string;
          channelTitle: string;
          publishedAt: string;
          thumbnails?: { high?: { url: string }; medium?: { url: string } };
        };
        statistics?: { viewCount?: string; likeCount?: string };
      }>;
    };

    return (data.items ?? []).map((item, idx) => ({
      videoId: item.id,
      title: item.snippet.title,
      channelId: item.snippet.channelId,
      channelTitle: item.snippet.channelTitle,
      viewCount: parseInt(item.statistics?.viewCount ?? "0", 10) || 0,
      likeCount: parseInt(item.statistics?.likeCount ?? "0", 10) || 0,
      publishedAt: item.snippet.publishedAt,
      thumbnailUrl:
        item.snippet.thumbnails?.high?.url ?? item.snippet.thumbnails?.medium?.url ?? null,
      rank: idx + 1,
    }));
  } catch {
    return [];
  }
}

export interface YouTubeArtistCatalog {
  channelId: string;
  artistName: string;
  avatarUrl: string | null;
  totalChannelViews: number;
  videos: Array<{
    videoId: string;
    rawTitle: string;
    cleanTitle: string;
    viewCount: number;
    publishedAt: string;
    thumbnailUrl: string | null;
  }>;
}

function cleanYouTubeMusicTitle(rawTitle: string, artistName: string): string {
  let t = rawTitle
    .replace(/\((?:official\s+)?(?:music\s+)?(?:video|audio|lyric\s+video|visualizer|hd|4k|dir\.?[^)]*)\)/gi, "")
    .replace(/\[(?:official\s+)?(?:music\s+)?(?:video|audio|lyric\s+video|visualizer|hd|4k)\]/gi, "")
    .replace(/\s*\|\s*official.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  // Strip leading "ArtistName - " prefix if present
  const escaped = artistName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  t = t.replace(new RegExp(`^${escaped}\\s*[-–—:|]\\s*`, "i"), "").trim();
  return t || rawTitle.trim();
}

/**
 * Crawls a verified artist's official YouTube channel to retrieve:
 * 1) True lifetime channel views + profile avatar (for All-Time Artists)
 * 2) Their all-time most-viewed videos across their entire catalog (not just currently charting songs)
 */
export async function fetchYouTubeArtistAllTimeCatalog(
  channelInput: string,
  fallbackArtistName?: string,
  maxVideos = 25
): Promise<YouTubeArtistCatalog | null> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return null;

  const parsed = parseYouTubeChannelInput(channelInput);
  if (!parsed.channelId && !parsed.handle) return null;

  try {
    // 1. Resolve channel metadata, avatar & lifetime viewCount
    const chParams = new URLSearchParams({
      part: "snippet,statistics,contentDetails",
      key: apiKey,
    });
    if (parsed.channelId) {
      chParams.set("id", parsed.channelId);
    } else if (parsed.handle) {
      chParams.set("forHandle", parsed.handle.replace(/^@/, ""));
    }

    const chRes = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?${chParams.toString()}`,
      { cache: "no-store" }
    );
    if (!chRes.ok) return null;
    const chData = (await chRes.json()) as {
      items?: Array<{
        id: string;
        snippet?: {
          title?: string;
          thumbnails?: { high?: { url: string }; medium?: { url: string } };
        };
        statistics?: { viewCount?: string };
        contentDetails?: { relatedPlaylists?: { uploads?: string } };
      }>;
    };
    const ch = chData.items?.[0];
    if (!ch) return null;

    const channelId = ch.id;
    const artistName = fallbackArtistName || ch.snippet?.title || channelInput;
    const avatarUrl =
      ch.snippet?.thumbnails?.high?.url ?? ch.snippet?.thumbnails?.medium?.url ?? null;
    const totalChannelViews = parseInt(ch.statistics?.viewCount ?? "0", 10) || 0;

    // 2. Hybrid collection: combine search.list?order=viewCount (catches 100M+ older classics on 1,000+ video channels)
    //    AND uploads playlist pagination (catches newer/mid-era hits & anything search.list skips)
    const videoIdSet = new Set<string>();

    // 2a. Top-viewed classics via search.list
    const searchParams = new URLSearchParams({
      part: "id",
      channelId,
      type: "video",
      order: "viewCount",
      maxResults: "25",
      key: apiKey,
    });
    const searchRes = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`,
      { cache: "no-store" }
    );
    if (searchRes.ok) {
      const searchData = (await searchRes.json()) as {
        items?: Array<{ id?: { videoId?: string } }>;
      };
      for (const item of searchData.items ?? []) {
        if (item.id?.videoId) videoIdSet.add(item.id.videoId);
      }
    }

    // 2b. Complete uploads playlist crawl (1 quota unit/50 videos) — captures every classic on mega-channels
    const uploadsId = ch.contentDetails?.relatedPlaylists?.uploads;
    const targetMax = Math.min(1500, Math.max(50, maxVideos));
    if (uploadsId) {
      let pageToken: string | undefined;
      while (videoIdSet.size < targetMax) {
        const plParams = new URLSearchParams({
          part: "contentDetails",
          playlistId: uploadsId,
          maxResults: "50",
          key: apiKey,
        });
        if (pageToken) plParams.set("pageToken", pageToken);

        const plRes = await fetch(
          `https://www.googleapis.com/youtube/v3/playlistItems?${plParams.toString()}`,
          { cache: "no-store" }
        );
        if (!plRes.ok) break;
        const plData = (await plRes.json()) as {
          nextPageToken?: string;
          items?: Array<{ contentDetails?: { videoId?: string } }>;
        };
        const ids = (plData.items ?? [])
          .map((i) => i.contentDetails?.videoId)
          .filter((id): id is string => Boolean(id));
        if (ids.length === 0) break;
        for (const id of ids) videoIdSet.add(id);
        pageToken = plData.nextPageToken;
        if (!pageToken) break;
      }
    }

    const videoIds = Array.from(videoIdSet);
    if (videoIds.length === 0) {
      return { channelId, artistName, avatarUrl, totalChannelViews, videos: [] };
    }

    // 3. Batch-fetch exact lifetime view counts in chunks of 50 (1 quota unit per 50 videos)
    const NON_SONG_RE = /(?:#bts|#shorts|behind the scenes|teaser|trailer|interview|vlog|press conference|live performance at|full show|reaction)/i;
    const allVideos: YouTubeArtistCatalog["videos"] = [];

    for (let i = 0; i < videoIds.length; i += 50) {
      const chunk = videoIds.slice(i, i + 50);
      const vidParams = new URLSearchParams({
        part: "snippet,statistics",
        id: chunk.join(","),
        key: apiKey,
      });
      const vidRes = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?${vidParams.toString()}`,
        { cache: "no-store" }
      );
      if (!vidRes.ok) continue;
      const vidData = (await vidRes.json()) as {
        items?: Array<{
          id: string;
          snippet?: {
            title?: string;
            publishedAt?: string;
            thumbnails?: { high?: { url: string }; medium?: { url: string } };
          };
          statistics?: { viewCount?: string };
        }>;
      };

      for (const v of vidData.items ?? []) {
        const rawTitle = v.snippet?.title ?? "";
        const viewCount = parseInt(v.statistics?.viewCount ?? "0", 10) || 0;
        if (viewCount <= 0 || NON_SONG_RE.test(rawTitle)) continue;
        allVideos.push({
          videoId: v.id,
          rawTitle,
          cleanTitle: cleanYouTubeMusicTitle(rawTitle, artistName),
          viewCount,
          publishedAt: v.snippet?.publishedAt ?? "",
          thumbnailUrl:
            v.snippet?.thumbnails?.high?.url ?? v.snippet?.thumbnails?.medium?.url ?? null,
        });
      }
    }

    const videos = allVideos.sort((a, b) => b.viewCount - a.viewCount);

    return {
      channelId,
      artistName,
      avatarUrl,
      totalChannelViews,
      videos,
    };
  } catch {
    return null;
  }
}
