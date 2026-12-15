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
