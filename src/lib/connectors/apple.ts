export interface AppleRssItem {
  rank: number;
  id: string;
  name: string;
  artistName: string;
  artistId?: string;
  artistUrl?: string;
  releaseDate?: string;
  artworkUrl: string;
  url: string;
  genres: string[];
}

export function upgradeAppleArtwork(url?: string | null): string | null {
  if (!url) return null;
  return url.replace(/\/\d+x\d+bb\.(jpg|png)$/i, "/600x600bb.$1");
}

/**
 * Fetches Apple's official Marketing Tools JSON RSS feed for Tanzania (Top 50 Songs or Albums).
 * Note: Apple's v2 endpoint caps `most-played` at 50 items (100 returns 502).
 * We combine this Top 50 rich ID/artwork feed with Kworb's Top 120 rank list.
 */
export async function fetchAppleTanzaniaRss(
  kind: "songs" | "albums"
): Promise<AppleRssItem[]> {
  const limits = kind === "albums" ? [50, 25] : [100, 50];
  let res: Response | null = null;
  for (const limit of limits) {
    const url = `https://rss.marketingtools.apple.com/api/v2/tz/music/most-played/${limit}/${kind}.json`;
    try {
      const attempt = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(15000),
        cache: "no-store",
      });
      if (attempt.ok) {
        res = attempt;
        break;
      }
    } catch {
      // try smaller fallback limit
    }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    if (!res) return [];
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      feed?: {
        results?: Array<{
          id: string;
          name: string;
          artistName: string;
          artistId?: string;
          artistUrl?: string;
          releaseDate?: string;
          artworkUrl100?: string;
          url: string;
          genres?: Array<{ name: string }>;
        }>;
      };
    };
    const results = data.feed?.results ?? [];
    return results.map((item, index) => ({
      rank: index + 1,
      id: item.id,
      name: item.name,
      artistName: item.artistName,
      artistId: item.artistId,
      artistUrl: item.artistUrl,
      releaseDate: item.releaseDate,
      artworkUrl: upgradeAppleArtwork(item.artworkUrl100) ?? item.artworkUrl100 ?? "",
      url: item.url,
      genres: (item.genres ?? []).map((g) => g.name).filter((g) => g !== "Music"),
    }));
  } catch {
    clearTimeout(timer);
    return [];
  }
}

export interface ItunesSearchHit {
  trackId?: number;
  collectionId?: number;
  artistId?: number;
  artistName: string;
  trackName?: string;
  collectionName?: string;
  artworkUrl: string | null;
  releaseDate?: string;
  trackTimeMillis?: number;
  trackViewUrl?: string;
  collectionViewUrl?: string;
}

/**
 * Queries Apple's official iTunes Search API in the Tanzania storefront (`country=tz`)
 * to enrich artwork, Apple IDs, duration, and release dates for tracks/albums outside
 * the Top 50 RSS feed.
 */
export async function searchItunesTanzania(
  query: string,
  entity: "song" | "album" = "song",
  limit = 3
): Promise<ItunesSearchHit[]> {
  const params = new URLSearchParams({
    term: query,
    country: "tz",
    entity,
    limit: String(limit),
  });
  const url = `https://itunes.apple.com/search?${params.toString()}`;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      results?: Array<{
        trackId?: number;
        collectionId?: number;
        artistId?: number;
        artistName: string;
        trackName?: string;
        collectionName?: string;
        artworkUrl100?: string;
        releaseDate?: string;
        trackTimeMillis?: number;
        trackViewUrl?: string;
        collectionViewUrl?: string;
      }>;
    };
    return (json.results ?? []).map((r) => ({
      trackId: r.trackId,
      collectionId: r.collectionId,
      artistId: r.artistId,
      artistName: r.artistName,
      trackName: r.trackName,
      collectionName: r.collectionName,
      artworkUrl: upgradeAppleArtwork(r.artworkUrl100),
      releaseDate: r.releaseDate ? r.releaseDate.slice(0, 10) : undefined,
      trackTimeMillis: r.trackTimeMillis,
      trackViewUrl: r.trackViewUrl,
      collectionViewUrl: r.collectionViewUrl,
    }));
  } catch {
    return [];
  }
}
