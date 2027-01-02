import { execFileSync } from "node:child_process";
import path from "node:path";
import { getDb } from "./db";
import { getTrackingWeekEndingThursday, normalizeArtistName, slugify } from "./normalize";
import {
  findOrCreateArtist,
  resolveAlbumCandidate,
  resolveSongCandidate,
  upsertDspMapping,
} from "./pipeline";
import { SEED_ARTISTS } from "./seed-artists";
import {
  fetchSpotifyRapidAlbumTracks,
  fetchSpotifyRapidArtistOverview,
  fetchSpotifyRapidTanzaniaCatalog,
  hasRapidApiKey,
} from "./connectors/spotify-rapidapi";

interface KworbTrackRow {
  trackId: string;
  title: string;
  totalStreams: number;
  dailyStreams: number;
  isFeatured: boolean;
  sourceArtistName: string;
}

interface KworbAlbumRow {
  albumId: string;
  title: string;
  totalStreams: number;
  dailyStreams: number;
  sourceArtistName: string;
}

async function getSpotifyOAuthToken(): Promise<string | null> {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { access_token?: string };
  return json.access_token ?? null;
}

async function resolveSpotifyArtistId(
  name: string,
  token: string
): Promise<{ id: string; imageUrl: string | null } | null> {
  try {
    const url = `https://api.spotify.com/v1/search?q=${encodeURIComponent(
      name
    )}&type=artist&market=TZ&limit=3`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      artists?: {
        items?: Array<{
          id: string;
          name: string;
          images?: Array<{ url: string }>;
        }>;
      };
    };
    const items = json.artists?.items ?? [];
    if (!items.length) return null;
    const exact = items.find(
      (i) => i.name.trim().toLowerCase() === name.trim().toLowerCase()
    );
    const chosen = exact ?? items[0];
    return {
      id: chosen.id,
      imageUrl: chosen.images?.[0]?.url ?? null,
    };
  } catch {
    return null;
  }
}

function parseNumber(raw: string): number {
  const cleaned = raw.replace(/<[^>]+>/g, "").replace(/,/g, "").trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

async function fetchKworbArtistSongs(
  spotifyArtistId: string,
  artistName: string
): Promise<{
  totalArtistStreams: number;
  dailyArtistStreams: number;
  tracks: KworbTrackRow[];
}> {
  try {
    const res = await fetch(
      `https://kworb.net/spotify/artist/${spotifyArtistId}_songs.html`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; BongoChartsBot/1.0)",
        },
        signal: AbortSignal.timeout(12000),
        cache: "no-store",
      }
    );
    if (!res.ok) {
      return { totalArtistStreams: 0, dailyArtistStreams: 0, tracks: [] };
    }
    const html = await res.text();

    // Parse summary header: Streams row (Total | As lead | Solo | As feature)
    let totalArtistStreams = 0;
    let dailyArtistStreams = 0;
    const summaryStreamsMatch = html.match(
      /<td>Streams<\/td>\s*<td>([\d,]+)<\/td>/i
    );
    if (summaryStreamsMatch) {
      totalArtistStreams = parseNumber(summaryStreamsMatch[1]);
    }
    const summaryDailyMatch = html.match(
      /<td>Daily<\/td>\s*<td>([\d,]+)<\/td>/i
    );
    if (summaryDailyMatch) {
      dailyArtistStreams = parseNumber(summaryDailyMatch[1]);
    }

    // Parse every track row in the main table (including * featured tracks)
    const tracks: KworbTrackRow[] = [];
    const rowRegex =
      /<tr[^>]*>\s*<td[^>]*class="text"[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/gi;
    let m: RegExpExecArray | null;
    while ((m = rowRegex.exec(html)) !== null) {
      const cellHtml = m[1];
      const linkMatch = cellHtml.match(
        /href="https?:\/\/open\.spotify\.com\/track\/([A-Za-z0-9]+)"[^>]*>([\s\S]*?)<\/a>/i
      );
      if (!linkMatch) continue;
      const trackId = linkMatch[1];
      const title = decodeHtmlEntities(linkMatch[2].replace(/<[^>]+>/g, ""));
      const isFeatured = cellHtml.trim().startsWith("*");
      const totalStreams = parseNumber(m[2]);
      const dailyStreams = parseNumber(m[3]);
      if (totalStreams > 0) {
        tracks.push({
          trackId,
          title,
          totalStreams,
          dailyStreams,
          isFeatured,
          sourceArtistName: artistName,
        });
      }
    }

    return { totalArtistStreams, dailyArtistStreams, tracks };
  } catch {
    return { totalArtistStreams: 0, dailyArtistStreams: 0, tracks: [] };
  }
}

async function fetchKworbArtistAlbums(
  spotifyArtistId: string,
  artistName: string
): Promise<KworbAlbumRow[]> {
  try {
    const res = await fetch(
      `https://kworb.net/spotify/artist/${spotifyArtistId}_albums.html`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; BongoChartsBot/1.0)",
        },
        signal: AbortSignal.timeout(12000),
        cache: "no-store",
      }
    );
    if (!res.ok) return [];
    const html = await res.text();

    const albums: KworbAlbumRow[] = [];
    const rowRegex =
      /<tr[^>]*>\s*<td[^>]*class="text"[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/gi;
    let m: RegExpExecArray | null;
    while ((m = rowRegex.exec(html)) !== null) {
      const cellHtml = m[1];
      const linkMatch = cellHtml.match(
        /href="https?:\/\/open\.spotify\.com\/album\/([A-Za-z0-9]+)"[^>]*>([\s\S]*?)<\/a>/i
      );
      if (!linkMatch) continue;
      const albumId = linkMatch[1];
      const title = decodeHtmlEntities(linkMatch[2].replace(/<[^>]+>/g, ""));
      const totalStreams = parseNumber(m[2]);
      const dailyStreams = parseNumber(m[3]);
      if (totalStreams > 0) {
        albums.push({
          albumId,
          title,
          totalStreams,
          dailyStreams,
          sourceArtistName: artistName,
        });
      }
    }
    return albums;
  } catch {
    return [];
  }
}

async function fetchSpotifyTrackMetadataBatch(
  trackIds: string[],
  token: string
): Promise<
  Map<
    string,
    { title: string; artist: string; mainArtist: string; featured: string[]; artworkUrl: string | null }
  >
> {
  const map = new Map<
    string,
    { title: string; artist: string; mainArtist: string; featured: string[]; artworkUrl: string | null }
  >();
  for (let i = 0; i < trackIds.length; i += 50) {
    const batch = trackIds.slice(i, i + 50);
    try {
      const res = await fetch(
        `https://api.spotify.com/v1/tracks?ids=${batch.join(",")}&market=TZ`,
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(12000),
          cache: "no-store",
        }
      );
      if (!res.ok) continue;
      const json = (await res.json()) as {
        tracks?: Array<{
          id?: string;
          name?: string;
          artists?: Array<{ name?: string }>;
          album?: { images?: Array<{ url?: string }> };
        } | null>;
      };
      for (const t of json.tracks ?? []) {
        if (!t?.id || !t?.name) continue;
        const names = (t.artists ?? [])
          .map((a) => a.name)
          .filter((n): n is string => Boolean(n));
        const mainArtist = names[0] ?? "Unknown Artist";
        const featured = names.slice(1);
        const artist =
          featured.length > 0
            ? `${mainArtist} feat. ${featured.join(", ")}`
            : mainArtist;
        map.set(t.id, {
          title: t.name,
          artist,
          mainArtist,
          featured,
          artworkUrl: t.album?.images?.[0]?.url ?? null,
        });
      }
    } catch {
      // continue next batch
    }
  }
  return map;
}

async function fetchSpotifyAlbumMetadataBatch(
  albumIds: string[],
  token: string
): Promise<
  Map<
    string,
    {
      title: string;
      primaryArtistName: string;
      primaryArtistId: string;
      artworkUrl: string | null;
      albumType: string;
      totalTracks: number;
    }
  >
> {
  const map = new Map<
    string,
    {
      title: string;
      primaryArtistName: string;
      primaryArtistId: string;
      artworkUrl: string | null;
      albumType: string;
      totalTracks: number;
    }
  >();
  for (let i = 0; i < albumIds.length; i += 20) {
    const batch = albumIds.slice(i, i + 20);
    try {
      const res = await fetch(
        `https://api.spotify.com/v1/albums?ids=${batch.join(",")}&market=TZ`,
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(12000),
          cache: "no-store",
        }
      );
      if (!res.ok) continue;
      const json = (await res.json()) as {
        albums?: Array<{
          id?: string;
          name?: string;
          album_type?: string;
          total_tracks?: number;
          artists?: Array<{ id?: string; name?: string }>;
          images?: Array<{ url?: string }>;
        } | null>;
      };
      for (const a of json.albums ?? []) {
        if (!a?.id || !a?.name) continue;
        const primary = a.artists?.[0];
        map.set(a.id, {
          title: a.name,
          primaryArtistName: primary?.name ?? "Unknown Artist",
          primaryArtistId: primary?.id ?? "",
          artworkUrl: a.images?.[0]?.url ?? null,
          albumType: a.album_type ?? "album",
          totalTracks: typeof a.total_tracks === "number" ? a.total_tracks : 0,
        });
      }
    } catch {
      // continue next batch
    }
  }
  return map;
}

async function fetchSpotifyArtistAlbumsWebApi(
  spotifyArtistId: string,
  token: string
): Promise<
  Array<{
    albumId: string;
    title: string;
    albumType: string;
    totalTracks: number;
    artworkUrl: string | null;
    primaryArtistId: string;
    primaryArtistName: string;
  }>
> {
  try {
    const url =
      `https://api.spotify.com/v1/artists/${encodeURIComponent(spotifyArtistId)}/albums` +
      `?include_groups=album,single&market=TZ&limit=50`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      items?: Array<{
        id?: string;
        name?: string;
        album_type?: string;
        total_tracks?: number;
        artists?: Array<{ id?: string; name?: string }>;
        images?: Array<{ url?: string }>;
      }>;
    };
    const seen = new Set<string>();
    const results: Array<{
      albumId: string;
      title: string;
      albumType: string;
      totalTracks: number;
      artworkUrl: string | null;
      primaryArtistId: string;
      primaryArtistName: string;
    }> = [];
    for (const a of json.items ?? []) {
      if (!a?.id || !a?.name || seen.has(a.id)) continue;
      const primary = a.artists?.[0];
      if (!primary || primary.id !== spotifyArtistId) continue;
      const totalTracks = typeof a.total_tracks === "number" ? a.total_tracks : 0;
      if (totalTracks < 3) continue;
      seen.add(a.id);
      results.push({
        albumId: a.id,
        title: a.name,
        albumType: a.album_type ?? "album",
        totalTracks,
        artworkUrl: a.images?.[0]?.url ?? null,
        primaryArtistId: primary.id,
        primaryArtistName: primary.name ?? "",
      });
    }
    return results;
  } catch {
    return [];
  }
}

const RAPID_FALLBACK_PRIORITY: string[] = [
  "Mbosso",
  "Zuchu",
  "Nandy",
  "Darassa",
  "Jay Melody",
  "Ibraah",
  "D Voice",
  "Abigail Chams",
  "Christina Shusho",
  "Joel Lwaga",
  "Barnaba",
  "Lava Lava",
  "Billnass",
  "Aslay",
  "Phina",
  "Kusah",
  "Whozu",
  "Mavokali",
  "Kontawa",
  "S2Kizzy",
  "Zabron Singers",
];

const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Hybrid Full-Catalog Spotify Sync:
 * - Reads ALL Tanzanian artists from the `artists` table
 * - Backfills missing `spotify_id` from `chart_entries` (`spotify_artists`) then free Spotify Web API
 * - Crawls Kworb `_songs.html` & `_albums.html` (lead + solo + featured, 0 RapidAPI quota)
 * - Automatically falls back to RapidAPI `spotify23` (cached 7 days in `spotify_catalog_cache`)
 *   for Tanzanian artists where Kworb returns 404 (Mbosso, Zuchu, Nandy, Darassa, etc.)
 * - Keeps every distinct `trackId` (remixes) and `albumId` (Standard vs. Deluxe) separate
 * - Verifies primary album owner is Tanzanian and `totalTracks >= 3` (excludes 1-2 track singles/compilations)
 * - Updates All-Time (Songs, Albums, Artists) + Daily/Weekly (Songs, Albums)
 * - Optionally refreshes Monthly Listeners via RapidAPI (`refreshMonthlyListeners = true`)
 */
export async function syncSpotifyFullCatalog(options?: {
  refreshMonthlyListeners?: boolean;
  maxRapidRequests?: number;
  forceRapidRefresh?: boolean;
}): Promise<{
  artistsCrawled: number;
  allTimeSongs: number;
  allTimeAlbums: number;
  allTimeArtists: number;
  dailySongs: number;
  dailyAlbums: number;
  rapidFallbackArtists: number;
  rapidFallbackAlbums: number;
  rapidRequestsUsed: number;
}> {
  const db = getDb();
  const token = await getSpotifyOAuthToken();
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const trackingWeek = getTrackingWeekEndingThursday(new Date());

  // 1. Ensure all SEED_ARTISTS (including newly added TZ artists like Mavokali) exist in `artists`
  const insSeed = db.prepare(`
    INSERT OR IGNORE INTO artists (id, name, normalized_name, is_tanzanian, country_code, genres)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const sa of SEED_ARTISTS) {
    if (sa.is_tanzanian !== 1) continue;
    const norm = normalizeArtistName(sa.name);
    const id = `artist_${slugify(norm)}`;
    insSeed.run(id, sa.name, norm, 1, sa.country_code || "TZ", JSON.stringify(sa.genres || []));
  }

  // Load all Tanzanian artists from the database
  const tzArtists = db
    .prepare(
      "SELECT id, name, spotify_id, image_url FROM artists WHERE is_tanzanian = 1 ORDER BY name ASC"
    )
    .all() as Array<{
    id: string;
    name: string;
    spotify_id: string | null;
    image_url: string | null;
  }>;

  const tzSpotifyIdSet = new Set<string>();
  const tzNameSet = new Set<string>();
  const listenerRankBySpotifyId = new Map<string, number>();

  // Backfill verified spotify_id values already stored in chart_entries (spotify_artists)
  const knownSpotifyArtists = db
    .prepare(
      `SELECT canonical_id, display_title, MIN(rank) as best_rank
       FROM chart_entries
       WHERE chart_slug = 'spotify_artists' AND canonical_id LIKE 'spotify_artist::%'
       GROUP BY canonical_id, display_title`
    )
    .all() as Array<{ canonical_id: string; display_title: string; best_rank: number }>;

  const knownIdByNormName = new Map<string, string>();
  for (const row of knownSpotifyArtists) {
    const sid = row.canonical_id.replace("spotify_artist::", "").trim();
    if (!sid) continue;
    knownIdByNormName.set(normalizeArtistName(row.display_title), sid);
    listenerRankBySpotifyId.set(sid, row.best_rank);
  }

  // Resolve missing spotify_id from chart_entries first, then free Spotify Web API
  const updateArtistSpotify = db.prepare(
    "UPDATE artists SET spotify_id = ?, image_url = COALESCE(image_url, ?) WHERE id = ?"
  );

  for (const a of tzArtists) {
    tzNameSet.add(a.name.trim().toLowerCase());
    if (!a.spotify_id) {
      const fromChart = knownIdByNormName.get(normalizeArtistName(a.name));
      if (fromChart) {
        a.spotify_id = fromChart;
        updateArtistSpotify.run(fromChart, null, a.id);
      }
    }
    if (a.spotify_id) {
      tzSpotifyIdSet.add(a.spotify_id);
    } else if (token) {
      const resolved = await resolveSpotifyArtistId(a.name, token);
      if (resolved) {
        a.spotify_id = resolved.id;
        if (!a.image_url && resolved.imageUrl) a.image_url = resolved.imageUrl;
        tzSpotifyIdSet.add(resolved.id);
        updateArtistSpotify.run(resolved.id, resolved.imageUrl, a.id);
      }
    }
  }

  // 2. Crawl Kworb songs & albums for every TZ artist with a spotify_id (in parallel batches of 8)
  const artistsWithId = tzArtists.filter((a) => Boolean(a.spotify_id));
  const trackMap = new Map<string, KworbTrackRow>();
  const albumMap = new Map<string, KworbAlbumRow>();
  const kworbHitArtistIds = new Set<string>();
  const artistStatsMap = new Map<
    string,
    {
      name: string;
      spotifyId: string;
      artworkUrl: string | null;
      totalStreams: number;
      dailyStreams: number;
    }
  >();

  for (let i = 0; i < artistsWithId.length; i += 8) {
    const batch = artistsWithId.slice(i, i + 8);
    const settled = await Promise.all(
      batch.map(async (artist) => {
        const sid = artist.spotify_id!;
        const [songsData, albumsData] = await Promise.all([
          fetchKworbArtistSongs(sid, artist.name),
          fetchKworbArtistAlbums(sid, artist.name),
        ]);
        return { artist, songsData, albumsData };
      })
    );

    for (const { artist, songsData, albumsData } of settled) {
      const sid = artist.spotify_id!;
      if (songsData.tracks.length > 0 || albumsData.length > 0) {
        kworbHitArtistIds.add(sid);
      }
      const summedTotal = songsData.tracks.reduce((sum, t) => sum + t.totalStreams, 0);
      const summedDaily = songsData.tracks.reduce((sum, t) => sum + t.dailyStreams, 0);
      const totalStreams = songsData.totalArtistStreams > 0 ? songsData.totalArtistStreams : summedTotal;
      const dailyStreams = songsData.dailyArtistStreams > 0 ? songsData.dailyArtistStreams : summedDaily;

      if (totalStreams > 0) {
        artistStatsMap.set(sid, {
          name: artist.name,
          spotifyId: sid,
          artworkUrl: artist.image_url,
          totalStreams,
          dailyStreams,
        });
      }

      // Deduplicate strictly by spotifyTrackId (never strip parentheses/remixes!)
      for (const t of songsData.tracks) {
        const existing = trackMap.get(t.trackId);
        if (!existing || t.totalStreams > existing.totalStreams) {
          trackMap.set(t.trackId, t);
        }
      }

      // Deduplicate strictly by spotifyAlbumId (keep Standard & Deluxe editions separate!)
      for (const alb of albumsData) {
        const existing = albumMap.get(alb.albumId);
        if (!existing || alb.totalStreams > existing.totalStreams) {
          albumMap.set(alb.albumId, alb);
        }
      }
    }
  }

  // 2b. Hybrid RapidAPI `spotify23` fallback for TZ artists missing from Kworb (Mbosso, Zuchu, Nandy, etc.)
  const maxRapidRequests =
    typeof options?.maxRapidRequests === "number" ? options.maxRapidRequests : 25;
  const forceRapidRefresh = Boolean(options?.forceRapidRefresh);
  const nowMs = Date.now();
  let rapidRequestsUsed = 0;
  let rapidFallbackArtists = 0;
  let rapidFallbackAlbums = 0;

  const getCacheRow = db.prepare(
    "SELECT * FROM spotify_catalog_cache WHERE entity_type = ? AND entity_id = ?"
  );
  const upsertCacheRow = db.prepare(`
    INSERT INTO spotify_catalog_cache (
      entity_type, entity_id, artist_spotify_id, title, artist_name,
      artwork_url, album_type, total_tracks, total_streams, previous_streams,
      daily_streams, source, fetched_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'spotify23', ?)
    ON CONFLICT(entity_type, entity_id) DO UPDATE SET
      artist_spotify_id = COALESCE(excluded.artist_spotify_id, spotify_catalog_cache.artist_spotify_id),
      title = excluded.title,
      artist_name = excluded.artist_name,
      artwork_url = COALESCE(excluded.artwork_url, spotify_catalog_cache.artwork_url),
      album_type = COALESCE(excluded.album_type, spotify_catalog_cache.album_type),
      total_tracks = COALESCE(excluded.total_tracks, spotify_catalog_cache.total_tracks),
      previous_streams = CASE
        WHEN spotify_catalog_cache.total_streams > 0 THEN spotify_catalog_cache.total_streams
        ELSE spotify_catalog_cache.previous_streams
      END,
      total_streams = excluded.total_streams,
      daily_streams = excluded.daily_streams,
      fetched_at = excluded.fetched_at
  `);

  const computeDailyDelta = (
    entityType: "track" | "album" | "artist",
    entityId: string,
    newTotal: number
  ): { prevStreams: number | null; dailyStreams: number } => {
    const existing = getCacheRow.get(entityType, entityId) as
      | { total_streams: number; daily_streams: number; fetched_at: string }
      | undefined;
    if (!existing || existing.total_streams <= 0) {
      return { prevStreams: null, dailyStreams: 0 };
    }
    const elapsedDays = (nowMs - Date.parse(existing.fetched_at)) / (24 * 60 * 60 * 1000);
    if (elapsedDays >= 0.5 && newTotal >= existing.total_streams) {
      const daily = Math.round((newTotal - existing.total_streams) / elapsedDays);
      return { prevStreams: existing.total_streams, dailyStreams: daily };
    }
    return { prevStreams: existing.total_streams, dailyStreams: existing.daily_streams || 0 };
  };

  const isCacheFresh = (fetchedAt: string | undefined): boolean => {
    if (!fetchedAt || forceRapidRefresh) return false;
    const ts = Date.parse(fetchedAt);
    return Number.isFinite(ts) && nowMs - ts < CACHE_TTL_MS;
  };

  const priorityIndex = new Map<string, number>();
  RAPID_FALLBACK_PRIORITY.forEach((n, idx) => priorityIndex.set(n.toLowerCase(), idx));

  const kworbMissingArtists = artistsWithId
    .filter((a) => !kworbHitArtistIds.has(a.spotify_id!))
    .sort((a, b) => {
      const ra = listenerRankBySpotifyId.get(a.spotify_id!) ?? 9999;
      const rb = listenerRankBySpotifyId.get(b.spotify_id!) ?? 9999;
      if (ra !== rb) return ra - rb;
      const pa = priorityIndex.get(a.name.trim().toLowerCase()) ?? 9999;
      const pb = priorityIndex.get(b.name.trim().toLowerCase()) ?? 9999;
      if (pa !== pb) return pa - pb;
      return a.name.localeCompare(b.name);
    });

  if (hasRapidApiKey() && maxRapidRequests > 0 && kworbMissingArtists.length > 0) {
    let consecutiveFailures = 0;

    for (const artist of kworbMissingArtists) {
      if (rapidRequestsUsed >= maxRapidRequests || consecutiveFailures >= 3) break;
      const sid = artist.spotify_id!;
      let overviewAlbums: Array<{
        albumId: string;
        title: string;
        albumType: string;
        totalTracks: number | null;
        artworkUrl: string | null;
        primaryArtistId: string;
        primaryArtistName: string;
      }> = [];

      const cachedArtist = getCacheRow.get("artist", sid) as
        | { fetched_at?: string; total_streams?: number }
        | undefined;

      if (!isCacheFresh(cachedArtist?.fetched_at)) {
        rapidRequestsUsed += 1;
        const overview = await fetchSpotifyRapidArtistOverview(sid, artist.name);
        if (!overview) {
          consecutiveFailures += 1;
          continue;
        }
        consecutiveFailures = 0;
        rapidFallbackArtists += 1;

        if (overview.avatarUrl && !artist.image_url) {
          artist.image_url = overview.avatarUrl;
          updateArtistSpotify.run(sid, overview.avatarUrl, artist.id);
        }

        for (const t of overview.topTracks) {
          if (t.playcount <= 0) continue;
          const artistCredit =
            t.artists.length > 1
              ? `${t.artists[0]} feat. ${t.artists.slice(1).join(", ")}`
              : t.artists[0] || artist.name;
          const { prevStreams, dailyStreams } = computeDailyDelta("track", t.spotifyTrackId, t.playcount);
          upsertCacheRow.run(
            "track",
            t.spotifyTrackId,
            sid,
            t.title,
            artistCredit,
            t.artworkUrl,
            null,
            null,
            t.playcount,
            prevStreams,
            dailyStreams,
            now
          );
        }

        overviewAlbums = overview.albums.map((alb) => ({
          albumId: alb.albumId,
          title: alb.name,
          albumType: alb.albumType || "album",
          totalTracks: alb.totalTracks ?? null,
          artworkUrl: alb.artworkUrl,
          primaryArtistId: sid,
          primaryArtistName: artist.name,
        }));
      }

      // Discover eligible albums/EPs (totalTracks >= 3) via free Spotify Web API first, else overview
      let eligibleAlbums = token
        ? await fetchSpotifyArtistAlbumsWebApi(sid, token)
        : [];
      if (eligibleAlbums.length === 0 && overviewAlbums.length > 0) {
        eligibleAlbums = overviewAlbums
          .filter((a) => a.totalTracks == null || a.totalTracks >= 3)
          .map((a) => ({
            ...a,
            totalTracks: a.totalTracks ?? 3,
          }));
      }

      let fetchedAlbumForArtist = false;
      for (const alb of eligibleAlbums.slice(0, 8)) {
        if (rapidRequestsUsed >= maxRapidRequests || consecutiveFailures >= 3) break;
        const cachedAlb = getCacheRow.get("album", alb.albumId) as
          | { fetched_at?: string }
          | undefined;
        if (isCacheFresh(cachedAlb?.fetched_at)) continue;

        rapidRequestsUsed += 1;
        const albTracks = await fetchSpotifyRapidAlbumTracks(alb.albumId);
        if (!albTracks) {
          consecutiveFailures += 1;
          continue;
        }
        consecutiveFailures = 0;

        if (albTracks.totalStreams > 0) {
          fetchedAlbumForArtist = true;
          rapidFallbackAlbums += 1;

          for (const tr of albTracks.tracks) {
            if (tr.playcount <= 0) continue;
            const artistCredit =
              tr.artists.length > 1
                ? `${tr.artists[0]} feat. ${tr.artists.slice(1).join(", ")}`
                : tr.artists[0] || artist.name;
            const { prevStreams, dailyStreams } = computeDailyDelta("track", tr.trackId, tr.playcount);
            upsertCacheRow.run(
              "track",
              tr.trackId,
              sid,
              tr.title,
              artistCredit,
              alb.artworkUrl,
              null,
              null,
              tr.playcount,
              prevStreams,
              dailyStreams,
              now
            );
          }

          const { prevStreams, dailyStreams } = computeDailyDelta(
            "album",
            alb.albumId,
            albTracks.totalStreams
          );
          upsertCacheRow.run(
            "album",
            alb.albumId,
            sid,
            alb.title,
            alb.primaryArtistName || artist.name,
            alb.artworkUrl,
            alb.albumType,
            Math.max(alb.totalTracks, albTracks.trackCount),
            albTracks.totalStreams,
            prevStreams,
            dailyStreams,
            now
          );
        }
      }

      // Recompute cached artist totals from deduplicated cached tracks
      if (!isCacheFresh(cachedArtist?.fetched_at) || fetchedAlbumForArtist) {
        const sumRow = db
          .prepare(
            `SELECT SUM(total_streams) as total_s, SUM(daily_streams) as daily_s
             FROM spotify_catalog_cache
             WHERE entity_type = 'track' AND artist_spotify_id = ? AND total_streams > 0`
          )
          .get(sid) as { total_s: number | null; daily_s: number | null } | undefined;
        const totalForArtist = Number(sumRow?.total_s ?? 0);
        const dailyForArtist = Number(sumRow?.daily_s ?? 0);
        if (totalForArtist > 0) {
          const prevArt = computeDailyDelta("artist", sid, totalForArtist);
          upsertCacheRow.run(
            "artist",
            sid,
            sid,
            artist.name,
            artist.name,
            artist.image_url,
            null,
            null,
            totalForArtist,
            prevArt.prevStreams,
            dailyForArtist > 0 ? dailyForArtist : prevArt.dailyStreams,
            now
          );
        }
      }
    }
  }

  // 2c. Merge cached `spotify23` tracks, albums, and artists into the Kworb maps
  const cachedRows = db
    .prepare("SELECT * FROM spotify_catalog_cache WHERE total_streams > 0")
    .all() as Array<{
    entity_type: string;
    entity_id: string;
    artist_spotify_id: string | null;
    title: string;
    artist_name: string;
    artwork_url: string | null;
    album_type: string | null;
    total_tracks: number | null;
    total_streams: number;
    daily_streams: number;
  }>;

  const cachedTrackArtMap = new Map<string, string>();
  const cachedAlbumMeta = new Map<
    string,
    {
      title: string;
      primaryArtistName: string;
      primaryArtistId: string;
      artworkUrl: string | null;
      albumType: string;
      totalTracks: number;
    }
  >();

  for (const row of cachedRows) {
    if (row.entity_type === "track") {
      if (row.artwork_url) cachedTrackArtMap.set(row.entity_id, row.artwork_url);
      const existing = trackMap.get(row.entity_id);
      if (!existing || row.total_streams > existing.totalStreams) {
        trackMap.set(row.entity_id, {
          trackId: row.entity_id,
          title: row.title,
          totalStreams: row.total_streams,
          dailyStreams: row.daily_streams || 0,
          isFeatured: false,
          sourceArtistName: row.artist_name,
        });
      }
    } else if (row.entity_type === "album") {
      const trackCount = row.total_tracks ?? 0;
      if (trackCount < 3) continue;
      const existing = albumMap.get(row.entity_id);
      if (!existing || row.total_streams > existing.totalStreams) {
        albumMap.set(row.entity_id, {
          albumId: row.entity_id,
          title: row.title,
          totalStreams: row.total_streams,
          dailyStreams: row.daily_streams || 0,
          sourceArtistName: row.artist_name,
        });
      }
      cachedAlbumMeta.set(row.entity_id, {
        title: row.title,
        primaryArtistName: row.artist_name,
        primaryArtistId: row.artist_spotify_id ?? "",
        artworkUrl: row.artwork_url,
        albumType: row.album_type ?? "album",
        totalTracks: trackCount,
      });
    } else if (row.entity_type === "artist") {
      const sid = row.artist_spotify_id || row.entity_id;
      const existing = artistStatsMap.get(sid);
      if (!existing || row.total_streams > existing.totalStreams) {
        artistStatsMap.set(sid, {
          name: row.title,
          spotifyId: sid,
          artworkUrl: row.artwork_url,
          totalStreams: row.total_streams,
          dailyStreams: row.daily_streams || 0,
        });
      }
    }
  }

  // Also load any existing artwork from `songs` and prior `all_time_entries`
  const dbSongArtRows = db
    .prepare("SELECT spotify_track_id, artwork_url FROM songs WHERE spotify_track_id IS NOT NULL AND artwork_url IS NOT NULL AND artwork_url != ''")
    .all() as Array<{ spotify_track_id: string; artwork_url: string }>;
  for (const s of dbSongArtRows) {
    if (!cachedTrackArtMap.has(s.spotify_track_id)) {
      cachedTrackArtMap.set(s.spotify_track_id, s.artwork_url);
    }
  }
  const dbPriorSpArtRows = db
    .prepare("SELECT entity_key, artwork_url FROM all_time_entries WHERE platform = 'spotify' AND category = 'songs' AND artwork_url IS NOT NULL AND artwork_url != ''")
    .all() as Array<{ entity_key: string; artwork_url: string }>;
  for (const r of dbPriorSpArtRows) {
    const tid = r.entity_key.split("::").pop();
    if (tid && !cachedTrackArtMap.has(tid)) {
      cachedTrackArtMap.set(tid, r.artwork_url);
    }
  }

  // 3. Rank Top 60 All-Time Songs & Top 60 Daily Songs, then enrich metadata via free Spotify Web API
  const topAllTimeTracks = Array.from(trackMap.values())
    .sort((a, b) => b.totalStreams - a.totalStreams)
    .slice(0, 60);

  const topDailyTracks = Array.from(trackMap.values())
    .filter((t) => t.dailyStreams > 0)
    .sort((a, b) => b.dailyStreams - a.dailyStreams)
    .slice(0, 60);

  const uniqueTrackIds = Array.from(
    new Set([
      ...topAllTimeTracks.map((t) => t.trackId),
      ...topDailyTracks.map((t) => t.trackId),
    ])
  );
  const trackMetaMap = token
    ? await fetchSpotifyTrackMetadataBatch(uniqueTrackIds, token)
    : new Map();

  // Public Spotify oEmbed fallback ($0, zero auth required) for any Top 50 All-Time song still missing artwork
  const missingOembedTracks = topAllTimeTracks
    .slice(0, 50)
    .filter((t) => !trackMetaMap.get(t.trackId)?.artworkUrl && !cachedTrackArtMap.get(t.trackId));
  for (let i = 0; i < missingOembedTracks.length; i += 10) {
    const batch = missingOembedTracks.slice(i, i + 10);
    await Promise.all(
      batch.map(async (t) => {
        try {
          const res = await fetch(
            `https://open.spotify.com/oembed?url=https://open.spotify.com/track/${encodeURIComponent(t.trackId)}`,
            { signal: AbortSignal.timeout(5000), cache: "no-store" }
          );
          if (!res.ok) return;
          const data = (await res.json()) as { thumbnail_url?: string };
          if (data.thumbnail_url) {
            cachedTrackArtMap.set(t.trackId, data.thumbnail_url);
          }
        } catch {
          // ignore timeout
        }
      })
    );
  }

  // 4. Rank candidate albums & verify primary owner is Tanzanian + totalTracks >= 3
  //    (Distinct Standard & Deluxe albumIds remain separate entries by design)
  const candidateAlbums = Array.from(albumMap.values())
    .sort((a, b) => b.totalStreams - a.totalStreams)
    .slice(0, 150);
  const candidateDailyAlbums = Array.from(albumMap.values())
    .filter((a) => a.dailyStreams > 0)
    .sort((a, b) => b.dailyStreams - a.dailyStreams)
    .slice(0, 150);
  const uniqueAlbumIds = Array.from(
    new Set([
      ...candidateAlbums.map((a) => a.albumId),
      ...candidateDailyAlbums.map((a) => a.albumId),
    ])
  );
  const albumMetaMap = token
    ? await fetchSpotifyAlbumMetadataBatch(uniqueAlbumIds, token)
    : new Map<
        string,
        {
          title: string;
          primaryArtistName: string;
          primaryArtistId: string;
          artworkUrl: string | null;
          albumType: string;
          totalTracks: number;
        }
      >();

  // Fill in verified cached metadata if Spotify Web API token is unavailable or missed an album
  for (const [albId, meta] of cachedAlbumMeta.entries()) {
    if (!albumMetaMap.has(albId)) {
      albumMetaMap.set(albId, meta);
    }
  }

  const isTanzanianAlbumOwner = (albumId: string): boolean => {
    const meta = albumMetaMap.get(albumId);
    if (!meta) return false;
    // Reject 1-2 track singles / mislabeled compilations (e.g. Single Again, Mahaba, Sumu)
    // while allowing 3+ track EPs even if Spotify labels them "single".
    if (meta.totalTracks < 3) return false;
    return (
      tzSpotifyIdSet.has(meta.primaryArtistId) ||
      tzNameSet.has(meta.primaryArtistName.trim().toLowerCase())
    );
  };

  const verifiedAllTimeAlbums = candidateAlbums
    .filter((a) => isTanzanianAlbumOwner(a.albumId))
    .slice(0, 50);

  // Public Spotify oEmbed fallback for any verified Top 50 album missing artwork
  const missingOembedAlbums = verifiedAllTimeAlbums.filter(
    (a) => !albumMetaMap.get(a.albumId)?.artworkUrl
  );
  for (let i = 0; i < missingOembedAlbums.length; i += 10) {
    const batch = missingOembedAlbums.slice(i, i + 10);
    await Promise.all(
      batch.map(async (a) => {
        try {
          const res = await fetch(
            `https://open.spotify.com/oembed?url=https://open.spotify.com/album/${encodeURIComponent(a.albumId)}`,
            { signal: AbortSignal.timeout(5000), cache: "no-store" }
          );
          if (!res.ok) return;
          const data = (await res.json()) as { thumbnail_url?: string };
          if (data.thumbnail_url) {
            const existing = albumMetaMap.get(a.albumId);
            if (existing) existing.artworkUrl = data.thumbnail_url;
          }
        } catch {
          // ignore
        }
      })
    );
  }

  const verifiedDailyAlbums = candidateDailyAlbums
    .filter((a) => isTanzanianAlbumOwner(a.albumId))
    .slice(0, 50);

  const rankedAllTimeArtists = Array.from(artistStatsMap.values()).sort(
    (a, b) => b.totalStreams - a.totalStreams
  );

  // 5. Write All-Time Spotify Charts (`all_time_entries`) preserving immutable daily snapshots
  const writeAllTime = (
    category: "songs" | "artists" | "albums",
    rows: Array<{
      entityKey: string;
      title: string;
      artist: string;
      artworkUrl: string | null;
      totalStreams: number;
    }>
  ) => {
    if (rows.length === 0) return;

    const priorDateRow = db
      .prepare(
        `SELECT MAX(snapshot_date) AS d
         FROM all_time_entries
         WHERE platform = 'spotify' AND category = ? AND snapshot_date < ?`
      )
      .get(category, today) as { d: string | null } | undefined;

    const priorMap = new Map<string, { rank: number; streams: number }>();
    if (priorDateRow?.d) {
      const priorRows = db
        .prepare(
          `SELECT entity_key, rank, total_streams
           FROM all_time_entries
           WHERE platform = 'spotify' AND category = ? AND snapshot_date = ?`
        )
        .all(category, priorDateRow.d) as Array<{
        entity_key: string;
        rank: number;
        total_streams: number;
      }>;
      for (const pr of priorRows) {
        priorMap.set(pr.entity_key, { rank: pr.rank, streams: pr.total_streams });
      }
    }

    const histRows = db
      .prepare(
        `SELECT entity_key, MIN(rank) AS best_rank, MIN(snapshot_date) AS first_date
         FROM all_time_entries
         WHERE platform = 'spotify' AND category = ? AND snapshot_date < ?
         GROUP BY entity_key`
      )
      .all(category, today) as Array<{
      entity_key: string;
      best_rank: number;
      first_date: string;
    }>;
    const histMap = new Map(
      histRows.map((h) => [h.entity_key, { bestRank: h.best_rank, firstDate: h.first_date }])
    );

    db.prepare(
      "DELETE FROM all_time_entries WHERE platform = 'spotify' AND category = ? AND snapshot_date = ?"
    ).run(category, today);

    const ins = db.prepare(`
      INSERT INTO all_time_entries (
        platform, category, snapshot_date, rank, previous_rank, peak_rank,
        first_entry_date, entity_key, title, artist, artwork_url,
        total_streams, streams_delta, breakdown_json
      ) VALUES ('spotify', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    rows.forEach((r, idx) => {
      const rank = idx + 1;
      const prior = priorMap.get(r.entityKey);
      const hist = histMap.get(r.entityKey);
      const prevRank = prior?.rank ?? null;
      const peakRank = hist ? Math.min(hist.bestRank, rank) : rank;
      const firstDate = hist?.firstDate ?? today;
      const delta = prior ? Math.max(0, Math.round(r.totalStreams - prior.streams)) : null;
      ins.run(
        category,
        today,
        rank,
        prevRank,
        peakRank,
        firstDate,
        r.entityKey,
        r.title,
        r.artist,
        r.artworkUrl,
        Math.round(r.totalStreams),
        delta,
        JSON.stringify({ spotify: Math.round(r.totalStreams) })
      );
    });
  };

  writeAllTime(
    "songs",
    topAllTimeTracks.slice(0, 50).map((t) => {
      const meta = trackMetaMap.get(t.trackId);
      return {
        entityKey: `spotify::songs::${t.trackId}`,
        title: meta?.title ?? t.title,
        artist: meta?.artist ?? t.sourceArtistName,
        artworkUrl: meta?.artworkUrl ?? cachedTrackArtMap.get(t.trackId) ?? null,
        totalStreams: t.totalStreams,
      };
    })
  );

  writeAllTime(
    "albums",
    verifiedAllTimeAlbums.map((a) => {
      const meta = albumMetaMap.get(a.albumId);
      return {
        entityKey: `spotify::albums::${a.albumId}`,
        title: meta?.title ?? a.title,
        artist: meta?.primaryArtistName ?? a.sourceArtistName,
        artworkUrl: meta?.artworkUrl ?? null,
        totalStreams: a.totalStreams,
      };
    })
  );

  writeAllTime(
    "artists",
    rankedAllTimeArtists.map((a) => ({
      entityKey: `spotify::artists::${a.spotifyId}`,
      title: a.name,
      artist: a.name,
      artworkUrl: a.artworkUrl,
      totalStreams: a.totalStreams,
    }))
  );

  // Persist per-artist Spotify lifetime metrics (artist total, top 10 tracks/artist, top 10 albums/artist)
  // into performance_snapshots so Artist Profile Pages display accurate Spotify numbers for every Kworb artist.
  const getPriorSpStream = db.prepare(
    `SELECT metric_value FROM performance_snapshots
     WHERE dsp = 'spotify' AND entity_type = ? AND entity_key = ?
       AND metric_type = 'spotify_streams' AND period_type = 'lifetime' AND measurement_date < ?
     ORDER BY measurement_date DESC LIMIT 1`
  );
  const upsertSpSnap = db.prepare(`
    INSERT INTO performance_snapshots (
      dsp, entity_type, entity_key, title, artist, metric_type, metric_unit,
      metric_value, previous_value, metric_delta, period_type, measurement_date,
      verification_status, source_url, ingested_at
    ) VALUES ('spotify', ?, ?, ?, ?, 'spotify_streams', 'streams', ?, ?, ?, 'lifetime', ?, 'verified', ?, ?)
    ON CONFLICT(dsp, entity_type, entity_key, metric_type, period_type, measurement_date) DO UPDATE SET
      title = excluded.title,
      artist = excluded.artist,
      metric_value = excluded.metric_value,
      previous_value = excluded.previous_value,
      metric_delta = excluded.metric_delta,
      source_url = excluded.source_url,
      ingested_at = excluded.ingested_at
  `);

  for (const a of artistStatsMap.values()) {
    const entityKey = `spotify::artist::${a.spotifyId}`;
    const prior = getPriorSpStream.get("artist", entityKey, today) as { metric_value: number | null } | undefined;
    const prevVal = prior?.metric_value ?? null;
    const delta = prevVal != null ? Math.max(0, Math.round(a.totalStreams - prevVal)) : null;
    upsertSpSnap.run(
      "artist",
      entityKey,
      a.name,
      a.name,
      Math.round(a.totalStreams),
      prevVal,
      delta,
      today,
      `https://open.spotify.com/artist/${a.spotifyId}`,
      now
    );
  }

  const tracksByArtist = new Map<string, KworbTrackRow[]>();
  for (const t of trackMap.values()) {
    const key = normalizeArtistName(t.sourceArtistName);
    const list = tracksByArtist.get(key) ?? [];
    list.push(t);
    tracksByArtist.set(key, list);
  }
  const persistedTrackIds = new Set<string>();
  for (const list of tracksByArtist.values()) {
    list.sort((a, b) => b.totalStreams - a.totalStreams);
    for (const t of list.slice(0, 10)) {
      if (persistedTrackIds.has(t.trackId)) continue;
      persistedTrackIds.add(t.trackId);
      const meta = trackMetaMap.get(t.trackId);
      const entityKey = `spotify::track::${t.trackId}`;
      const prior = getPriorSpStream.get("song", entityKey, today) as { metric_value: number | null } | undefined;
      const prevVal = prior?.metric_value ?? null;
      const delta = prevVal != null ? Math.max(0, Math.round(t.totalStreams - prevVal)) : null;
      upsertSpSnap.run(
        "song",
        entityKey,
        meta?.title ?? t.title,
        meta?.artist ?? t.sourceArtistName,
        Math.round(t.totalStreams),
        prevVal,
        delta,
        today,
        `https://open.spotify.com/track/${t.trackId}`,
        now
      );
    }
  }

  const albumsByArtist = new Map<string, KworbAlbumRow[]>();
  for (const alb of albumMap.values()) {
    const meta = albumMetaMap.get(alb.albumId);
    if (meta && !isTanzanianAlbumOwner(alb.albumId)) continue;
    const ownerName = meta?.primaryArtistName ?? alb.sourceArtistName;
    const key = normalizeArtistName(ownerName);
    const list = albumsByArtist.get(key) ?? [];
    list.push(alb);
    albumsByArtist.set(key, list);
  }
  const persistedAlbumIds = new Set<string>();
  for (const list of albumsByArtist.values()) {
    list.sort((a, b) => b.totalStreams - a.totalStreams);
    for (const alb of list.slice(0, 10)) {
      if (persistedAlbumIds.has(alb.albumId)) continue;
      persistedAlbumIds.add(alb.albumId);
      const meta = albumMetaMap.get(alb.albumId);
      const entityKey = `spotify::album::${alb.albumId}`;
      const prior = getPriorSpStream.get("album", entityKey, today) as { metric_value: number | null } | undefined;
      const prevVal = prior?.metric_value ?? null;
      const delta = prevVal != null ? Math.max(0, Math.round(alb.totalStreams - prevVal)) : null;
      upsertSpSnap.run(
        "album",
        entityKey,
        meta?.title ?? alb.title,
        meta?.primaryArtistName ?? alb.sourceArtistName,
        Math.round(alb.totalStreams),
        prevVal,
        delta,
        today,
        `https://open.spotify.com/album/${alb.albumId}`,
        now
      );
    }
  }

  // Kworb now strictly updates `all_time_entries` (`platform='spotify'`) and `performance_snapshots`.
  // Official daily/weekly `spotify_songs`, `spotify_albums`, and `spotify_artists` come from
  // `syncSpotifyTanzaniaOfficialCharts()` via Playwright + Pathfinder GraphQL.

  if (topAllTimeTracks.length > 0 || verifiedAllTimeAlbums.length > 0) {
    db.prepare(
      "UPDATE dsp_integrations SET status = 'operational', last_sync_at = ?, error_status = NULL WHERE dsp_slug = 'spotify'"
    ).run(now);
  }

  // 7. Optionally refresh Monthly Listeners via RapidAPI (legacy fallback)
  if (options?.refreshMonthlyListeners) {
    await syncSpotifyRapidCharts();
  }

  return {
    artistsCrawled: artistsWithId.length,
    allTimeSongs: Math.min(topAllTimeTracks.length, 50),
    allTimeAlbums: verifiedAllTimeAlbums.length,
    allTimeArtists: rankedAllTimeArtists.length,
    dailySongs: 0,
    dailyAlbums: 0,
    rapidFallbackArtists,
    rapidFallbackAlbums,
    rapidRequestsUsed,
  };
}

interface SpotifyTzChartPayload {
  fetchedAt?: string;
  songs?: Array<{
    rank: number;
    id: string;
    title: string;
    artists: Array<{ id: string; name: string }>;
    artworkUrl: string | null;
  }>;
  albums?: Array<{
    rank: number;
    id: string;
    title: string;
    artists: Array<{ id: string; name: string }>;
    artworkUrl: string | null;
  }>;
  artists?: Array<{
    rank: number;
    id: string;
    name: string;
    artworkUrl: string | null;
  }>;
}

/**
 * Fetches official public Spotify Tanzania charts via `scripts/fetch-spotify-tz-charts.py`:
 *   - trending-songs/tz  (Top 50 Songs)
 *   - popular-albums/tz  (Top 50 Albums)
 *   - popular-artists/tz (Top 50 Artists)
 * Inserts canonical mappings and observations into `dsp_mappings` and `dsp_observations`
 * (`dsp='spotify'`, `chart_kind='songs'|'albums'|'artists'`, `rank=1..50`).
 */
export async function syncSpotifyTanzaniaOfficialCharts(): Promise<{
  observedDate: string;
  trackingWeek: string;
  songsCount: number;
  albumsCount: number;
  artistsCount: number;
}> {
  const scriptPath = path.join(process.cwd(), "scripts", "fetch-spotify-tz-charts.py");
  const raw = execFileSync("python3", [scriptPath], {
    encoding: "utf8",
    timeout: 90000,
    maxBuffer: 10 * 1024 * 1024,
  });
  const payload = JSON.parse(raw) as SpotifyTzChartPayload;

  const songs = Array.isArray(payload.songs) ? payload.songs : [];
  const albums = Array.isArray(payload.albums) ? payload.albums : [];
  const artists = Array.isArray(payload.artists) ? payload.artists : [];

  const db = getDb();
  const fetchedAt = payload.fetchedAt || new Date().toISOString();
  const observedDate = new Date().toISOString().slice(0, 10);
  const trackingWeek = getTrackingWeekEndingThursday(new Date());

  // Remove any stale Spotify observations for today before writing the fresh official pull
  db.prepare(
    "DELETE FROM dsp_observations WHERE dsp = 'spotify' AND observed_date = ?"
  ).run(observedDate);

  const insertObs = db.prepare(`
    INSERT OR REPLACE INTO dsp_observations (
      observed_date, tracking_week, dsp, chart_kind, external_key,
      rank, movement, metric_value, upstream_peak, upstream_weeks,
      raw_artist, raw_title, artwork_url, external_url, source_url,
      source_updated_note, fetched_at
    ) VALUES (?, ?, 'spotify', ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?, ?)
  `);

  const updateArtistSp = db.prepare(
    "UPDATE artists SET spotify_id = COALESCE(spotify_id, ?), image_url = COALESCE(image_url, ?) WHERE id = ?"
  );

  for (const item of songs) {
    if (!item.id || !item.title || !item.artists?.length) continue;
    const primary = item.artists[0];
    const featured = item.artists.slice(1).map((a) => a.name).filter(Boolean);
    const artistCredit =
      featured.length > 0 ? `${primary.name} feat. ${featured.join(", ")}` : primary.name;
    const externalKey = `spotify::songs::${item.id}`;
    const externalUrl = `https://open.spotify.com/track/${item.id}`;
    const { song, confidence, reason } = resolveSongCandidate(db, artistCredit, item.title, {
      artworkUrl: item.artworkUrl,
    });
    upsertDspMapping(db, {
      dsp: "spotify",
      entityType: "song",
      externalKey,
      externalId: item.id,
      externalTitle: item.title,
      externalArtist: artistCredit,
      externalUrl,
      artworkUrl: item.artworkUrl,
      canonicalId: song.id,
      confidence,
      reason: `Official Spotify TZ Trending Songs (${reason})`,
    });
    insertObs.run(
      observedDate,
      trackingWeek,
      "songs",
      externalKey,
      item.rank,
      artistCredit,
      item.title,
      item.artworkUrl,
      externalUrl,
      "https://open.spotify.com/popular-all/trending-songs/tz",
      "Official Spotify Tanzania Trending Songs",
      fetchedAt
    );
  }

  for (const item of albums) {
    if (!item.id || !item.title || !item.artists?.length) continue;
    const primary = item.artists[0];
    const featured = item.artists.slice(1).map((a) => a.name).filter(Boolean);
    const artistCredit =
      featured.length > 0 ? `${primary.name} feat. ${featured.join(", ")}` : primary.name;
    const externalKey = `spotify::albums::${item.id}`;
    const externalUrl = `https://open.spotify.com/album/${item.id}`;
    const { album, confidence, reason } = resolveAlbumCandidate(db, artistCredit, item.title, {
      artworkUrl: item.artworkUrl,
    });
    upsertDspMapping(db, {
      dsp: "spotify",
      entityType: "album",
      externalKey,
      externalId: item.id,
      externalTitle: item.title,
      externalArtist: artistCredit,
      externalUrl,
      artworkUrl: item.artworkUrl,
      canonicalId: album.id,
      confidence,
      reason: `Official Spotify TZ Popular Albums (${reason})`,
    });
    insertObs.run(
      observedDate,
      trackingWeek,
      "albums",
      externalKey,
      item.rank,
      artistCredit,
      item.title,
      item.artworkUrl,
      externalUrl,
      "https://open.spotify.com/popular-all/popular-albums/tz",
      "Official Spotify Tanzania Popular Albums",
      fetchedAt
    );
  }

  for (const item of artists) {
    if (!item.id || !item.name) continue;
    const externalKey = `spotify::artists::${item.id}`;
    const externalUrl = `https://open.spotify.com/artist/${item.id}`;
    // Match by spotify_id first so exact Spotify IDs always resolve cleanly
    const bySpId = db
      .prepare("SELECT * FROM artists WHERE spotify_id = ? LIMIT 1")
      .get(item.id) as { id: string; name: string; image_url: string | null } | undefined;
    const artist =
      bySpId ??
      findOrCreateArtist(db, item.name, {
        artistPhotoUrl: item.artworkUrl,
      });
    updateArtistSp.run(item.id, item.artworkUrl, artist.id);
    upsertDspMapping(db, {
      dsp: "spotify",
      entityType: "artist",
      externalKey,
      externalId: item.id,
      externalTitle: item.name,
      externalArtist: item.name,
      externalUrl,
      artworkUrl: item.artworkUrl,
      canonicalId: artist.id,
      confidence: bySpId ? 0.99 : 0.92,
      reason: bySpId ? "Exact Spotify artist ID match" : "Official Spotify TZ Popular Artists match",
    });
    insertObs.run(
      observedDate,
      trackingWeek,
      "artists",
      externalKey,
      item.rank,
      item.name,
      item.name,
      item.artworkUrl,
      externalUrl,
      "https://open.spotify.com/popular-all/popular-artists/tz",
      "Official Spotify Tanzania Popular Artists",
      fetchedAt
    );
  }

  if (songs.length > 0 || albums.length > 0 || artists.length > 0) {
    db.prepare(
      `UPDATE dsp_integrations
       SET status = 'operational',
           supported_categories_json = '["songs","albums","artists"]',
           include_in_aggregate = 1,
           update_frequency = 'Daily',
           last_sync_at = ?,
           error_status = NULL
       WHERE dsp_slug = 'spotify'`
    ).run(fetchedAt);
  }

  return {
    observedDate,
    trackingWeek,
    songsCount: songs.length,
    albumsCount: albums.length,
    artistsCount: artists.length,
  };
}

function parseMonthlyListenersFromHtml(html: string): number | null {
  const exact = html.match(/([0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)\s+monthly\s+listeners/i);
  if (exact?.[1]) {
    const val = Number(exact[1].replace(/,/g, ""));
    if (Number.isFinite(val) && val > 0) return Math.round(val);
  }
  const metaDesc =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i)?.[1] ||
    "";
  const compact = metaDesc.match(/([0-9]+(?:\.[0-9]+)?)\s*([KMB])?\s+monthly\s+listeners/i);
  if (compact?.[1]) {
    const num = Number.parseFloat(compact[1]);
    if (Number.isFinite(num) && num > 0) {
      const unit = (compact[2] || "").toUpperCase();
      if (unit === "B") return Math.round(num * 1_000_000_000);
      if (unit === "M") return Math.round(num * 1_000_000);
      if (unit === "K") return Math.round(num * 1_000);
      return Math.round(num);
    }
  }
  return null;
}

/**
 * Fetches exact Spotify Monthly Listeners directly from public open.spotify.com/artist/<id> pages ($0).
 * Updates `chart_entries` (`spotify_artists` daily + weekly) while preserving prior-edition rank history.
 */
export async function syncSpotifyMonthlyListenersDirect(): Promise<{
  artistsScanned: number;
  artistsWithListeners: number;
  top25Count: number;
}> {
  const db = getDb();
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const trackingWeek = getTrackingWeekEndingThursday(new Date());

  const tzArtists = db
    .prepare(
      `SELECT id, name, spotify_id, image_url, spotify_followers
       FROM artists
       WHERE is_tanzanian = 1 AND spotify_id IS NOT NULL AND TRIM(spotify_id) != ''
       ORDER BY name ASC`
    )
    .all() as Array<{
    id: string;
    name: string;
    spotify_id: string;
    image_url: string | null;
    spotify_followers: number | null;
  }>;

  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const results: Array<{
    artistId: string;
    spotifyArtistId: string;
    name: string;
    avatarUrl: string | null;
    followers: number | null;
    monthlyListeners: number;
  }> = [];

  for (let i = 0; i < tzArtists.length; i += 6) {
    const batch = tzArtists.slice(i, i + 6);
    const settled = await Promise.all(
      batch.map(async (artist) => {
        try {
          const res = await fetch(
            `https://open.spotify.com/artist/${encodeURIComponent(artist.spotify_id.trim())}`,
            {
              headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                "Accept-Language": "en-US,en;q=0.9",
              },
              signal: AbortSignal.timeout(12000),
              cache: "no-store",
            }
          );
          if (!res.ok) return null;
          const html = await res.text();
          const monthlyListeners = parseMonthlyListenersFromHtml(html);
          if (!monthlyListeners || monthlyListeners <= 0) return null;
          return {
            artistId: artist.id,
            spotifyArtistId: artist.spotify_id.trim(),
            name: artist.name,
            avatarUrl: artist.image_url,
            followers: artist.spotify_followers ?? null,
            monthlyListeners,
          };
        } catch {
          return null;
        }
      })
    );
    for (const item of settled) {
      if (item) results.push(item);
    }
    if (i + 6 < tzArtists.length) await sleep(150);
  }

  // Persist ALL resolved TZ artists (~146/148) into performance_snapshots for Artist Profile Pages
  const getPriorListener = db.prepare(
    `SELECT metric_value FROM performance_snapshots
     WHERE dsp = 'spotify' AND entity_type = 'artist' AND entity_key = ?
       AND metric_type = 'monthly_listeners' AND period_type = 'daily' AND measurement_date < ?
     ORDER BY measurement_date DESC LIMIT 1`
  );
  const upsertPerfSnap = db.prepare(`
    INSERT INTO performance_snapshots (
      dsp, entity_type, entity_key, title, artist, metric_type, metric_unit,
      metric_value, previous_value, metric_delta, period_type, measurement_date,
      verification_status, source_url, ingested_at
    ) VALUES ('spotify', 'artist', ?, ?, ?, 'monthly_listeners', 'listeners', ?, ?, ?, 'daily', ?, 'verified', ?, ?)
    ON CONFLICT(dsp, entity_type, entity_key, metric_type, period_type, measurement_date) DO UPDATE SET
      title = excluded.title,
      artist = excluded.artist,
      metric_value = excluded.metric_value,
      previous_value = excluded.previous_value,
      metric_delta = excluded.metric_delta,
      source_url = excluded.source_url,
      ingested_at = excluded.ingested_at
  `);
  for (const a of results) {
    const entityKey = `spotify_artist::${a.spotifyArtistId}`;
    const prior = getPriorListener.get(entityKey, today) as { metric_value: number | null } | undefined;
    const prevVal = prior?.metric_value ?? null;
    const delta = prevVal != null ? Math.round(a.monthlyListeners - prevVal) : null;
    upsertPerfSnap.run(
      entityKey,
      a.name,
      a.name,
      Math.round(a.monthlyListeners),
      prevVal,
      delta,
      today,
      `https://open.spotify.com/artist/${a.spotifyArtistId}`,
      now
    );
  }

  const ranked = results
    .sort((a, b) => b.monthlyListeners - a.monthlyListeners)
    .slice(0, 25);

  if (ranked.length === 0) {
    return { artistsScanned: tzArtists.length, artistsWithListeners: 0, top25Count: 0 };
  }

  const writePeriod = (
    periodType: "weekly" | "daily",
    periodKey: string,
    scope: "tanzanian" | "all_tz"
  ) => {
    let priorRows = db
      .prepare(
        `SELECT canonical_id, tracking_week, rank, peak_rank
         FROM chart_entries
         WHERE period_type = ? AND chart_slug = 'spotify_artists_listeners' AND scope = ? AND tracking_week < ?
         ORDER BY tracking_week DESC`
      )
      .all(periodType, scope, periodKey) as Array<{
      canonical_id: string;
      tracking_week: string;
      rank: number;
      peak_rank: number;
    }>;
    if (priorRows.length === 0) {
      priorRows = db
        .prepare(
          `SELECT canonical_id, tracking_week, rank, peak_rank
           FROM chart_entries
           WHERE period_type = ? AND chart_slug = 'spotify_artists' AND canonical_id LIKE 'spotify_artist::%'
             AND scope = ? AND tracking_week < ?
           ORDER BY tracking_week DESC`
        )
        .all(periodType, scope, periodKey) as Array<{
        canonical_id: string;
        tracking_week: string;
        rank: number;
        peak_rank: number;
      }>;
    }
    const hasPrior = priorRows.length > 0;
    const latestPriorKey = priorRows[0]?.tracking_week ?? null;
    const histMap = new Map<
      string,
      { lastRank: number | null; bestPeak: number; totalPeriods: number }
    >();
    for (const r of priorRows) {
      let h = histMap.get(r.canonical_id);
      if (!h) {
        h = {
          lastRank: r.tracking_week === latestPriorKey ? r.rank : null,
          bestPeak: r.peak_rank,
          totalPeriods: 0,
        };
        histMap.set(r.canonical_id, h);
      }
      h.bestPeak = Math.min(h.bestPeak, r.rank, r.peak_rank);
      h.totalPeriods += 1;
    }

    db.prepare(
      "DELETE FROM chart_entries WHERE period_type = ? AND tracking_week = ? AND chart_slug = 'spotify_artists_listeners' AND scope = ?"
    ).run(periodType, periodKey, scope);

    const ins = db.prepare(`
      INSERT INTO chart_entries (
        period_type, tracking_week, chart_slug, scope, rank,
        last_week_rank, peak_rank, weeks_on_chart, movement_type, movement_delta,
        has_history, entity_type, canonical_id, primary_artist_id,
        display_title, display_artist, main_artist, featured_artists_json,
        artwork_url, is_tanzanian, verified_match, dsp_count, total_points,
        dsp_breakdown_json, computed_at
      ) VALUES (?, ?, 'spotify_artists_listeners', ?, ?, ?, ?, ?, ?, ?, ?, 'artist', ?, ?, ?, ?, ?, '[]', ?, 1, 1, 1, ?, ?, ?)
    `);

    ranked.forEach((a, idx) => {
      const rank = idx + 1;
      const canonicalId = `spotify_artist::${a.spotifyArtistId}`;
      const hist = histMap.get(canonicalId);
      const lastRank = hasPrior ? hist?.lastRank ?? null : null;
      const peakRank = hist ? Math.min(hist.bestPeak, rank) : rank;
      const periodsOnChart = (hist?.totalPeriods ?? 0) + 1;
      let movementType = hasPrior ? "new" : "inaugural";
      let movementDelta: number | null = null;
      if (hasPrior) {
        if (lastRank !== null) {
          const diff = lastRank - rank;
          movementDelta = diff;
          if (diff > 0) movementType = "up";
          else if (diff < 0) movementType = "down";
          else movementType = "same";
        } else if (hist && hist.totalPeriods > 0) {
          movementType = "re-entry";
        }
      }
      ins.run(
        periodType,
        periodKey,
        scope,
        rank,
        lastRank,
        peakRank,
        periodsOnChart,
        movementType,
        movementDelta,
        hasPrior ? 1 : 0,
        canonicalId,
        a.artistId,
        a.name,
        a.name,
        a.name,
        a.avatarUrl,
        a.monthlyListeners,
        JSON.stringify({
          spotify: {
            rank,
            monthlyListeners: a.monthlyListeners,
            followers: a.followers ?? undefined,
          },
        }),
        now
      );
    });
  };

  for (const scope of ["tanzanian", "all_tz"] as const) {
    writePeriod("weekly", trackingWeek, scope);
    writePeriod("daily", today, scope);
  }

  db.prepare(
    "UPDATE dsp_integrations SET status = 'operational', last_sync_at = ?, error_status = NULL WHERE dsp_slug = 'spotify'"
  ).run(now);

  return {
    artistsScanned: tzArtists.length,
    artistsWithListeners: results.length,
    top25Count: ranked.length,
  };
}

/**
 * Refreshes Spotify Monthly Listeners (`spotify_artists`) via RapidAPI spotify23.
 * Legacy fallback when RapidAPI subscription is active.
 */
export async function syncSpotifyRapidCharts(): Promise<{
  artistsSynced: number;
  monthlyListenersCount: number;
}> {
  const catalog = await fetchSpotifyRapidTanzaniaCatalog();
  if (catalog.length === 0) {
    return { artistsSynced: 0, monthlyListenersCount: 0 };
  }

  const db = getDb();
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const trackingWeek = getTrackingWeekEndingThursday(new Date());

  const rankedByListeners = catalog
    .filter((a) => a.monthlyListeners > 0)
    .sort((a, b) => b.monthlyListeners - a.monthlyListeners)
    .slice(0, 25);

  const writeListeners = (
    periodType: "weekly" | "daily",
    periodKey: string,
    scope: "tanzanian" | "all_tz"
  ) => {
    db.prepare(
      "DELETE FROM chart_entries WHERE period_type = ? AND tracking_week = ? AND chart_slug = 'spotify_artists' AND scope = ?"
    ).run(periodType, periodKey, scope);

    const ins = db.prepare(`
      INSERT INTO chart_entries (
        period_type, tracking_week, chart_slug, scope, rank,
        last_week_rank, peak_rank, weeks_on_chart, movement_type, movement_delta,
        has_history, entity_type, canonical_id, primary_artist_id,
        display_title, display_artist, main_artist, featured_artists_json,
        artwork_url, is_tanzanian, verified_match, dsp_count, total_points,
        dsp_breakdown_json, computed_at
      ) VALUES (?, ?, 'spotify_artists', ?, ?, NULL, ?, 1, 'new', NULL, 0, 'artist', ?, NULL, ?, ?, ?, '[]', ?, 1, 1, 1, ?, ?, ?)
    `);

    rankedByListeners.forEach((a, idx) => {
      const rank = idx + 1;
      ins.run(
        periodType,
        periodKey,
        scope,
        rank,
        rank,
        `spotify_artist::${a.spotifyArtistId}`,
        a.name,
        a.name,
        a.name,
        a.avatarUrl,
        a.monthlyListeners,
        JSON.stringify({
          spotify: {
            rank,
            monthlyListeners: a.monthlyListeners,
            followers: a.followers,
          },
        }),
        now
      );
    });
  };

  for (const scope of ["tanzanian", "all_tz"] as const) {
    writeListeners("weekly", trackingWeek, scope);
    writeListeners("daily", today, scope);
  }

  return {
    artistsSynced: catalog.length,
    monthlyListenersCount: rankedByListeners.length,
  };
}
