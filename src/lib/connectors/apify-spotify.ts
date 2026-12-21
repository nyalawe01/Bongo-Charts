/**
 * Apify Spotify Full-Catalog Playcount Connector
 *
 * Fetches true lifetime Spotify stream counts for Tanzanian artists' full
 * discographies (top tracks, albums, and artist totals) via Apify.
 *
 * Requires APIFY_TOKEN in environment variables.
 * Optionally override the actor with APIFY_SPOTIFY_ACTOR_ID (default: memo23~spotify-scraper).
 */

export interface SpotifyAllTimeSong {
  title: string;
  artist: string;
  artworkUrl: string | null;
  streams: number;
  spotifyTrackId?: string;
}

export interface SpotifyAllTimeAlbum {
  title: string;
  artist: string;
  artworkUrl: string | null;
  streams: number;
  spotifyAlbumId?: string;
}

export interface SpotifyAllTimeArtist {
  name: string;
  artworkUrl: string | null;
  streams: number;
  monthlyListeners?: number;
  spotifyArtistId?: string;
}

export interface SpotifyCatalogBatchResult {
  songs: SpotifyAllTimeSong[];
  albums: SpotifyAllTimeAlbum[];
  artists: SpotifyAllTimeArtist[];
}

export function hasApifyToken(): boolean {
  return Boolean(process.env.APIFY_TOKEN);
}

function toNumber(val: unknown): number {
  if (typeof val === "number" && Number.isFinite(val)) return Math.max(0, Math.round(val));
  if (typeof val === "string") {
    const cleaned = val.replace(/[^0-9]/g, "");
    const n = parseInt(cleaned, 10);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  }
  return 0;
}

function pickImage(obj: Record<string, unknown>): string | null {
  const direct = obj.coverArt ?? obj.artworkUrl ?? obj.image ?? obj.avatar ?? obj.avatarUrl;
  if (typeof direct === "string" && direct.startsWith("http")) return direct;

  if (direct && typeof direct === "object") {
    const sources = (direct as { sources?: Array<{ url?: string }> }).sources;
    if (Array.isArray(sources) && sources[0]?.url) return sources[0].url;
  }

  const images = obj.images;
  if (Array.isArray(images) && images.length > 0) {
    const first = images[0] as { url?: string } | string;
    if (typeof first === "string" && first.startsWith("http")) return first;
    if (first && typeof first === "object" && typeof first.url === "string") return first.url;
  }
  return null;
}

function extractArtistName(item: Record<string, unknown>, fallback: string): string {
  if (typeof item.artistName === "string" && item.artistName.trim()) return item.artistName.trim();
  if (typeof item.artist === "string" && item.artist.trim()) return item.artist.trim();
  if (Array.isArray(item.artists) && item.artists.length > 0) {
    const names = item.artists
      .map((a) => (typeof a === "string" ? a : (a as { name?: string })?.name))
      .filter((n): n is string => Boolean(n && n.trim()));
    if (names.length > 0) return names.join(", ");
  }
  return fallback;
}

/**
 * Runs the configured Apify Spotify scraper actor for a batch of official
 * Spotify artist URLs and normalizes lifetime playcounts for songs, albums, and artists.
 */
export async function fetchSpotifyArtistAllTimeCatalog(
  artistTargets: Array<{ spotifyIdOrUrl: string; name: string }>
): Promise<SpotifyCatalogBatchResult> {
  const empty: SpotifyCatalogBatchResult = { songs: [], albums: [], artists: [] };
  const token = process.env.APIFY_TOKEN;
  if (!token || artistTargets.length === 0) return empty;

  const actorId = (process.env.APIFY_SPOTIFY_ACTOR_ID || "memo23~spotify-scraper").replace("/", "~");
  const startUrls = artistTargets.slice(0, 25).map((t) => {
    const raw = t.spotifyIdOrUrl.trim();
    const url = raw.startsWith("http")
      ? raw
      : `https://open.spotify.com/artist/${raw.replace(/^spotify:artist:/i, "")}`;
    return { url };
  });

  try {
    const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(
      actorId
    )}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&timeout=120`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        startUrls,
        maxItems: 250,
        includeTopTracks: true,
        includeAlbums: true,
      }),
      cache: "no-store",
    });

    if (!res.ok) return empty;
    const rawItems = (await res.json()) as unknown;
    if (!Array.isArray(rawItems)) return empty;

    const songs: SpotifyAllTimeSong[] = [];
    const albums: SpotifyAllTimeAlbum[] = [];
    const artists: SpotifyAllTimeArtist[] = [];

    for (const raw of rawItems) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as Record<string, unknown>;
      const type = String(item.type || "").toLowerCase();

      // Case A: Artist profile payload containing topTracks / albums
      if (type === "artist" || Array.isArray(item.topTracks) || item.monthlyListeners != null) {
        const artistName = String(item.name || item.artistName || "Unknown Artist").trim();
        const artistImg = pickImage(item);
        const monthlyListeners = toNumber(item.monthlyListeners);
        let artistTotalStreams = toNumber(item.totalStreams ?? item.streams ?? item.playcount);

        const topTracks = Array.isArray(item.topTracks) ? item.topTracks : [];
        for (const tr of topTracks) {
          if (!tr || typeof tr !== "object") continue;
          const t = tr as Record<string, unknown>;
          const title = String(t.name || t.title || "").trim();
          const streams = toNumber(t.playcount ?? t.playCount ?? t.streams ?? t.streamCount);
          if (!title || streams <= 0) continue;
          artistTotalStreams += streams;
          songs.push({
            title,
            artist: extractArtistName(t, artistName),
            artworkUrl: pickImage(t) ?? artistImg,
            streams,
            spotifyTrackId: typeof t.id === "string" ? t.id : undefined,
          });
        }

        const discogAlbums = Array.isArray(item.albums) ? item.albums : [];
        for (const al of discogAlbums) {
          if (!al || typeof al !== "object") continue;
          const a = al as Record<string, unknown>;
          const title = String(a.name || a.title || "").trim();
          const streams = toNumber(a.playcount ?? a.playCount ?? a.streams ?? a.totalStreams);
          if (!title || streams <= 0) continue;
          albums.push({
            title,
            artist: extractArtistName(a, artistName),
            artworkUrl: pickImage(a) ?? artistImg,
            streams,
            spotifyAlbumId: typeof a.id === "string" ? a.id : undefined,
          });
        }

        if (artistTotalStreams > 0) {
          artists.push({
            name: artistName,
            artworkUrl: artistImg,
            streams: artistTotalStreams,
            monthlyListeners: monthlyListeners || undefined,
            spotifyArtistId: typeof item.id === "string" ? item.id : undefined,
          });
        }
        continue;
      }

      // Case B: Flat track item
      if (type === "track" || item.playcount != null || item.playCount != null || item.streams != null) {
        const title = String(item.name || item.title || "").trim();
        const streams = toNumber(item.playcount ?? item.playCount ?? item.streams ?? item.streamCount);
        if (title && streams > 0) {
          songs.push({
            title,
            artist: extractArtistName(item, "Unknown Artist"),
            artworkUrl: pickImage(item),
            streams,
            spotifyTrackId: typeof item.id === "string" ? item.id : undefined,
          });
        }
      }
    }

    return { songs, albums, artists };
  } catch {
    return empty;
  }
}
