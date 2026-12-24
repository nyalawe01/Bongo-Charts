import { getDb } from "./db";
import { getTrackingWeekEndingThursday, normalizeArtistName, slugify } from "./normalize";
import { SEED_ARTISTS } from "./seed-artists";
import { fetchSpotifyRapidTanzaniaCatalog } from "./connectors/spotify-rapidapi";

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
        });
      }
    } catch {
      // continue next batch
    }
  }
  return map;
}

/**
 * Unified Full-Catalog Spotify Sync:
 * - Reads ALL Tanzanian artists from the `artists` table (no hardcoded 28-artist cap)
 * - Resolves missing `spotify_id` via free Spotify Web API
 * - Crawls Kworb `_songs.html` & `_albums.html` (lead + solo + featured, 0 RapidAPI quota)
 * - Deduplicates strictly by `spotifyTrackId` (preserving every remix/version)
 * - Verifies primary album owner via free Spotify Web API so non-TZ albums are excluded
 * - Updates All-Time (Songs, Albums, Artists) + Daily/Weekly (Songs, Albums)
 * - Optionally refreshes Monthly Listeners via RapidAPI (`refreshMonthlyListeners = true`)
 */
export async function syncSpotifyFullCatalog(options?: {
  refreshMonthlyListeners?: boolean;
}): Promise<{
  artistsCrawled: number;
  allTimeSongs: number;
  allTimeAlbums: number;
  allTimeArtists: number;
  dailySongs: number;
  dailyAlbums: number;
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

  // Resolve missing spotify_id using free Spotify Web API
  const updateArtistSpotify = db.prepare(
    "UPDATE artists SET spotify_id = ?, image_url = COALESCE(image_url, ?) WHERE id = ?"
  );

  for (const a of tzArtists) {
    tzNameSet.add(a.name.trim().toLowerCase());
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
  const artistStats: Array<{
    name: string;
    spotifyId: string;
    artworkUrl: string | null;
    totalStreams: number;
    dailyStreams: number;
  }> = [];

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
      const summedTotal = songsData.tracks.reduce((sum, t) => sum + t.totalStreams, 0);
      const summedDaily = songsData.tracks.reduce((sum, t) => sum + t.dailyStreams, 0);
      const totalStreams = songsData.totalArtistStreams > 0 ? songsData.totalArtistStreams : summedTotal;
      const dailyStreams = songsData.dailyArtistStreams > 0 ? songsData.dailyArtistStreams : summedDaily;

      if (totalStreams > 0) {
        artistStats.push({
          name: artist.name,
          spotifyId: artist.spotify_id!,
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

      for (const alb of albumsData) {
        const existing = albumMap.get(alb.albumId);
        if (!existing || alb.totalStreams > existing.totalStreams) {
          albumMap.set(alb.albumId, alb);
        }
      }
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

  // 4. Rank candidate albums & verify primary owner is Tanzanian via free Spotify Web API
  const candidateAlbums = Array.from(albumMap.values())
    .sort((a, b) => b.totalStreams - a.totalStreams)
    .slice(0, 120);
  const candidateDailyAlbums = Array.from(albumMap.values())
    .filter((a) => a.dailyStreams > 0)
    .sort((a, b) => b.dailyStreams - a.dailyStreams)
    .slice(0, 120);
  const uniqueAlbumIds = Array.from(
    new Set([
      ...candidateAlbums.map((a) => a.albumId),
      ...candidateDailyAlbums.map((a) => a.albumId),
    ])
  );
  const albumMetaMap = token
    ? await fetchSpotifyAlbumMetadataBatch(uniqueAlbumIds, token)
    : new Map();

  const isTanzanianAlbumOwner = (albumId: string): boolean => {
    const meta = albumMetaMap.get(albumId);
    if (!meta) return false;
    if (meta.albumType === "single") return false;
    return (
      tzSpotifyIdSet.has(meta.primaryArtistId) ||
      tzNameSet.has(meta.primaryArtistName.trim().toLowerCase())
    );
  };

  const verifiedAllTimeAlbums = candidateAlbums
    .filter((a) => isTanzanianAlbumOwner(a.albumId))
    .slice(0, 50);

  const verifiedDailyAlbums = candidateDailyAlbums
    .filter((a) => isTanzanianAlbumOwner(a.albumId))
    .slice(0, 50);

  const rankedAllTimeArtists = artistStats
    .sort((a, b) => b.totalStreams - a.totalStreams)
    .slice(0, 25);

  // 5. Write All-Time Spotify Charts (`all_time_entries`)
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
    db.prepare(
      "DELETE FROM all_time_entries WHERE platform = 'spotify' AND category = ?"
    ).run(category);
    const ins = db.prepare(`
      INSERT INTO all_time_entries (
        platform, category, snapshot_date, rank, previous_rank, peak_rank,
        first_entry_date, entity_key, title, artist, artwork_url,
        total_streams, streams_delta, breakdown_json
      ) VALUES ('spotify', ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, NULL, '{}')
    `);
    rows.forEach((r, idx) => {
      const rank = idx + 1;
      ins.run(
        category,
        today,
        rank,
        rank,
        today,
        r.entityKey,
        r.title,
        r.artist,
        r.artworkUrl,
        r.totalStreams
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
        artworkUrl: meta?.artworkUrl ?? null,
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

  // 6. Write Daily & Weekly Spotify Songs & Albums (`chart_entries`)
  const writePeriodChart = (
    periodType: "daily" | "weekly",
    periodKey: string,
    scope: "tanzanian" | "all_tz"
  ) => {
    db.prepare(
      "DELETE FROM chart_entries WHERE period_type = ? AND tracking_week = ? AND chart_slug IN ('spotify_songs', 'spotify_albums') AND scope = ?"
    ).run(periodType, periodKey, scope);

    const ins = db.prepare(`
      INSERT INTO chart_entries (
        period_type, tracking_week, chart_slug, scope, rank,
        last_week_rank, peak_rank, weeks_on_chart, movement_type, movement_delta,
        has_history, entity_type, canonical_id, primary_artist_id,
        display_title, display_artist, main_artist, featured_artists_json,
        artwork_url, is_tanzanian, verified_match, dsp_count, total_points,
        dsp_breakdown_json, computed_at
      ) VALUES (?, ?, ?, ?, ?, NULL, ?, 1, 'new', NULL, 0, ?, ?, NULL, ?, ?, ?, ?, ?, 1, 1, 1, ?, ?, ?)
    `);

    topDailyTracks.slice(0, 50).forEach((t, idx) => {
      const rank = idx + 1;
      const meta = trackMetaMap.get(t.trackId);
      const displayTitle = meta?.title ?? t.title;
      const displayArtist = meta?.artist ?? t.sourceArtistName;
      const mainArtist = meta?.mainArtist ?? t.sourceArtistName;
      const featured = meta?.featured ?? [];
      ins.run(
        periodType,
        periodKey,
        "spotify_songs",
        scope,
        rank,
        rank,
        "song",
        `spotify_song::${t.trackId}`,
        displayTitle,
        displayArtist,
        mainArtist,
        JSON.stringify(featured),
        meta?.artworkUrl ?? null,
        t.dailyStreams,
        JSON.stringify({
          spotify: {
            rank,
            dailyStreams: t.dailyStreams,
            playcount: t.totalStreams,
          },
        }),
        now
      );
    });

    verifiedDailyAlbums.slice(0, 50).forEach((a, idx) => {
      const rank = idx + 1;
      const meta = albumMetaMap.get(a.albumId);
      const displayTitle = meta?.title ?? a.title;
      const displayArtist = meta?.primaryArtistName ?? a.sourceArtistName;
      ins.run(
        periodType,
        periodKey,
        "spotify_albums",
        scope,
        rank,
        rank,
        "album",
        `spotify_album::${a.albumId}`,
        displayTitle,
        displayArtist,
        displayArtist,
        "[]",
        meta?.artworkUrl ?? null,
        a.dailyStreams,
        JSON.stringify({
          spotify: {
            rank,
            dailyStreams: a.dailyStreams,
            totalStreams: a.totalStreams,
          },
        }),
        now
      );
    });
  };

  for (const scope of ["tanzanian", "all_tz"] as const) {
    writePeriodChart("daily", today, scope);
    writePeriodChart("weekly", trackingWeek, scope);
  }

  // 7. Optionally refresh Monthly Listeners via RapidAPI (weekly on Fridays or explicit call)
  if (options?.refreshMonthlyListeners) {
    await syncSpotifyRapidCharts();
  }

  return {
    artistsCrawled: artistsWithId.length,
    allTimeSongs: Math.min(topAllTimeTracks.length, 50),
    allTimeAlbums: verifiedAllTimeAlbums.length,
    allTimeArtists: rankedAllTimeArtists.length,
    dailySongs: Math.min(topDailyTracks.length, 50),
    dailyAlbums: verifiedDailyAlbums.length,
  };
}

/**
 * Refreshes Spotify Monthly Listeners (`spotify_artists`) via RapidAPI spotify23.
 * Called weekly (Fridays) to stay comfortably within the 500 free req/mo quota.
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
