/**
 * Full Boomplay Tanzania Catalog Sync
 * Uses local open-source omkarcloud/boomplay-scraper (BOOMPLAY_LOCAL_URL) or RapidAPI
 * to fetch every verified Tanzanian artist's Boomplay profile, songs, and albums
 * with verified play counts, storing them in `all_time_entries` and `performance_snapshots`.
 */

import { getDb } from "./db";
import { normalizeArtistName } from "./normalize";

function getBoomplayBase() {
  const localUrl = (process.env.BOOMPLAY_LOCAL_URL || "").trim().replace(/\/+$/, "");
  const apiKey = process.env.RAPIDAPI_KEY || "";
  const host =
    process.env.BOOMPLAY_RAPIDAPI_HOST ||
    "best-boomplay-scraper-free-1000-calls.p.rapidapi.com";
  return { localUrl, apiKey, host };
}

async function bpGet<T>(pathAndQuery: string): Promise<T | null> {
  const { localUrl, apiKey, host } = getBoomplayBase();
  if (!localUrl && !apiKey) return null;

  const url = localUrl ? `${localUrl}${pathAndQuery}` : `https://${host}${pathAndQuery}`;
  const headers: Record<string, string> = localUrl
    ? {}
    : { "x-rapidapi-key": apiKey, "x-rapidapi-host": host };

  try {
    const res = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function extractPlayCount(obj: unknown): number {
  if (!obj || typeof obj !== "object") return 0;
  const o = obj as Record<string, unknown>;
  const stats = (o.stats as Record<string, unknown> | undefined) ?? o;
  for (const key of ["play_count", "playCount", "plays", "total_plays", "listen_count"]) {
    const v = Number(stats[key]);
    if (Number.isFinite(v) && v > 0) return Math.round(v);
  }
  return 0;
}

function extractImage(obj: unknown): string | null {
  if (!obj || typeof obj !== "object") return null;
  const o = obj as Record<string, unknown>;
  const imgs = o.images as Record<string, unknown> | undefined;
  if (imgs && typeof imgs === "object") {
    for (const k of ["large", "medium", "small", "url"]) {
      if (typeof imgs[k] === "string" && (imgs[k] as string).startsWith("http")) {
        return imgs[k] as string;
      }
    }
  }
  for (const k of ["image", "avatar", "cover", "artwork_url"]) {
    if (typeof o[k] === "string" && (o[k] as string).startsWith("http")) {
      return o[k] as string;
    }
  }
  return null;
}

export async function syncBoomplayFullCatalog(opts?: { maxArtists?: number }): Promise<{
  artistsScanned: number;
  artistsMatched: number;
  songsCollected: number;
  albumsCollected: number;
}> {
  const { localUrl, apiKey } = getBoomplayBase();
  if (!localUrl && !apiKey) {
    return { artistsScanned: 0, artistsMatched: 0, songsCollected: 0, albumsCollected: 0 };
  }

  const db = getDb();
  const maxArtists = opts?.maxArtists ?? 300;
  const tzArtists = db
    .prepare(
      `SELECT id, name, image_url FROM artists
       WHERE is_tanzanian = 1 AND name IS NOT NULL AND name != ''
       ORDER BY COALESCE(spotify_popularity, 0) DESC, COALESCE(spotify_followers, 0) DESC, name ASC
       LIMIT ?`
    )
    .all(maxArtists) as Array<{ id: string; name: string; image_url: string | null }>;

  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();

  const artistMap = new Map<
    string,
    { id: string; name: string; artworkUrl: string | null; totalPlays: number }
  >();
  const songMap = new Map<
    string,
    { id: string; title: string; artist: string; artworkUrl: string | null; plays: number }
  >();
  const albumMap = new Map<
    string,
    { id: string; title: string; artist: string; artworkUrl: string | null; plays: number }
  >();

  // Step 1: Pre-seed Boomplay TZ artist IDs from fast mobile-API rankings (pages 1-5)
  const bpArtistIdByName = new Map<
    string,
    { id: string; name: string; artworkUrl: string | null; plays: number }
  >();
  for (let page = 1; page <= 5; page++) {
    const rankRes = await bpGet<{
      artists?: Array<{
        id?: number | string;
        web_id?: string;
        name?: string;
        stats?: unknown;
        images?: unknown;
      }>;
    }>(`/artists/rankings?period=week&country=TZ&page=${page}`);
    const list = rankRes?.artists ?? [];
    if (list.length === 0) break;
    for (const a of list) {
      if (!a?.name || !(a.id || a.web_id)) continue;
      const norm = normalizeArtistName(a.name);
      if (!bpArtistIdByName.has(norm)) {
        bpArtistIdByName.set(norm, {
          id: String(a.id ?? a.web_id),
          name: a.name.trim(),
          artworkUrl: extractImage(a),
          plays: extractPlayCount(a),
        });
      }
    }
    await sleep(150);
  }

  let artistsMatched = 0;

  for (const artist of tzArtists) {
    const normTarget = normalizeArtistName(artist.name);
    let bpArtistId: string | null = bpArtistIdByName.get(normTarget)?.id ?? null;
    let seedMatch = bpArtistIdByName.get(normTarget) ?? null;

    if (!bpArtistId) {
      const sugRes = await bpGet<{
        artists?: Array<{ id?: number | string; web_id?: string; name?: string; stats?: unknown; images?: unknown }>;
        suggestions?: Array<{ id?: number | string; web_id?: string; name?: string; type?: string; stats?: unknown; images?: unknown }>;
      }>(`/search/suggestions?query=${encodeURIComponent(artist.name)}&country=TZ`);
      const sugCandidates = [
        ...(sugRes?.artists ?? []),
        ...(sugRes?.suggestions ?? []).filter((s) => !s.type || s.type.toLowerCase().includes("artist")),
      ];
      const m = sugCandidates.find((c) => c?.name && normalizeArtistName(c.name) === normTarget);
      if (m && (m.id || m.web_id)) {
        bpArtistId = String(m.id ?? m.web_id);
        seedMatch = {
          id: bpArtistId,
          name: m.name!.trim(),
          artworkUrl: extractImage(m),
          plays: extractPlayCount(m),
        };
      }
    }

    if (!bpArtistId) {
      await sleep(80);
      continue;
    }

    const match = seedMatch;
    artistsMatched += 1;

    const [details, songsRes, albumsRes] = await Promise.all([
      bpGet<{
        artist?: Record<string, unknown>;
        top_songs?: Array<Record<string, unknown>>;
        albums?: Array<Record<string, unknown>>;
      }>(`/artists/details?artist=${encodeURIComponent(bpArtistId)}`),
      bpGet<{ songs?: Array<Record<string, unknown>>; tracks?: Array<Record<string, unknown>> }>(
        `/artists/songs?artist=${encodeURIComponent(bpArtistId)}&page=1`
      ),
      bpGet<{ albums?: Array<Record<string, unknown>> }>(
        `/artists/albums?artist=${encodeURIComponent(bpArtistId)}&page=1`
      ),
    ]);

    const songItems =
      (songsRes?.songs?.length ? songsRes.songs : details?.top_songs) ?? [];
    let summedSongPlays = 0;

    // For top 5 songs per artist whose list item omits play_count, fetch /songs/details
    const topSongsToEnrich = songItems.slice(0, 5);
    const enrichedSongs = await Promise.all(
      topSongsToEnrich.map(async (s) => {
        const sid = String(s.web_id || s.id || "");
        let plays = extractPlayCount(s);
        if (plays === 0 && sid) {
          const sDet = await bpGet<{ song?: Record<string, unknown> } & Record<string, unknown>>(
            `/songs/details?song=${encodeURIComponent(sid)}`
          );
          plays = extractPlayCount(sDet?.song ?? sDet);
        }
        return { s, plays };
      })
    );

    for (const { s, plays } of enrichedSongs) {
      const sid = String(s.web_id || s.id || "");
      const title = String(s.name || s.title || "").trim();
      if (!sid || !title) continue;
      summedSongPlays += plays;
      if (plays > 0) {
        const existing = songMap.get(sid);
        if (!existing || plays > existing.plays) {
          songMap.set(sid, {
            id: sid,
            title,
            artist: artist.name,
            artworkUrl: extractImage(s) ?? artist.image_url,
            plays,
          });
        }
      }
    }

    const albumPages = await Promise.all([
      Promise.resolve(albumsRes),
      bpGet<{ albums?: Array<Record<string, unknown>> }>(
        `/artists/albums?artist=${encodeURIComponent(bpArtistId)}&page=2`
      ),
      bpGet<{ albums?: Array<Record<string, unknown>> }>(
        `/artists/albums?artist=${encodeURIComponent(bpArtistId)}&page=3`
      ),
    ]);
    const rawAlbumItems: Array<Record<string, unknown>> = [];
    for (const pg of albumPages) {
      if (pg?.albums?.length) rawAlbumItems.push(...pg.albums);
    }
    if (rawAlbumItems.length === 0 && details?.albums?.length) {
      rawAlbumItems.push(...details.albums);
    }

    for (const alb of rawAlbumItems) {
      const aid = String(alb.web_id || alb.id || "");
      const title = String(alb.name || alb.title || "").trim();
      if (!aid || !title) continue;

      const relType = String(alb.type || alb.albumType || "").toLowerCase();
      const songCount = Number(alb.song_count ?? alb.songCount ?? 0);
      const isExplicitSingle =
        relType === "single" || (Number.isFinite(songCount) && songCount > 0 && songCount < 3);
      const plays = extractPlayCount(alb);

      if (isExplicitSingle) {
        if (plays > 0) {
          const existingSong = songMap.get(aid);
          if (!existingSong || plays > existingSong.plays) {
            songMap.set(aid, {
              id: aid,
              title,
              artist: artist.name,
              artworkUrl: extractImage(alb) ?? artist.image_url,
              plays,
            });
          }
        }
        continue;
      }
      if (relType && relType !== "album" && relType !== "ep" && songCount < 3) continue;

      if (plays > 0) {
        const existing = albumMap.get(aid);
        if (!existing || plays > existing.plays) {
          albumMap.set(aid, {
            id: aid,
            title,
            artist: artist.name,
            artworkUrl: extractImage(alb) ?? artist.image_url,
            plays,
          });
        }
      }
    }

    const artistObj = details?.artist ?? details ?? match;
    const detailPlays = extractPlayCount(artistObj);
    const totalPlays = detailPlays > 0 ? detailPlays : (match?.plays ?? 0) > 0 ? match!.plays : summedSongPlays;
    if (totalPlays > 0) {
      artistMap.set(bpArtistId, {
        id: bpArtistId,
        name: artist.name,
        artworkUrl: artist.image_url ?? extractImage(artistObj),
        totalPlays,
      });
    }

    await sleep(100);
  }

  // Persist into `all_time_entries` (`platform = 'boomplay'`)
  const writeCategory = (
    category: "artists" | "songs" | "albums",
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
      "DELETE FROM all_time_entries WHERE platform = 'boomplay' AND category = ? AND snapshot_date = ?"
    ).run(category, today);

    const ins = db.prepare(`
      INSERT INTO all_time_entries (
        platform, category, snapshot_date, rank, previous_rank, peak_rank,
        first_entry_date, entity_key, title, artist, artwork_url,
        total_streams, streams_delta, breakdown_json
      ) VALUES ('boomplay', ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, NULL, '{}')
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
        Math.round(r.totalStreams)
      );
    });
  };

  const rankedArtists = Array.from(artistMap.values()).sort(
    (a, b) => b.totalPlays - a.totalPlays
  );
  const rankedSongs = Array.from(songMap.values())
    .sort((a, b) => b.plays - a.plays)
    .slice(0, 100);
  const rankedAlbums = Array.from(albumMap.values())
    .sort((a, b) => b.plays - a.plays)
    .slice(0, 100);

  writeCategory(
    "artists",
    rankedArtists.map((a) => ({
      entityKey: `boomplay::artists::${a.id}`,
      title: a.name,
      artist: a.name,
      artworkUrl: a.artworkUrl,
      totalStreams: a.totalPlays,
    }))
  );
  writeCategory(
    "songs",
    rankedSongs.map((s) => ({
      entityKey: `boomplay::songs::${s.id}`,
      title: s.title,
      artist: s.artist,
      artworkUrl: s.artworkUrl,
      totalStreams: s.plays,
    }))
  );
  writeCategory(
    "albums",
    rankedAlbums.map((a) => ({
      entityKey: `boomplay::albums::${a.id}`,
      title: a.title,
      artist: a.artist,
      artworkUrl: a.artworkUrl,
      totalStreams: a.plays,
    }))
  );

  // Also record snapshots in `performance_snapshots`
  const insSnap = db.prepare(`
    INSERT OR IGNORE INTO performance_snapshots (
      dsp, entity_type, entity_key, title, artist, metric_type, metric_unit,
      metric_value, previous_value, metric_delta, period_type, measurement_date,
      verification_status, source_url, ingested_at
    ) VALUES ('boomplay', ?, ?, ?, ?, 'boomplay_plays', 'plays', ?, NULL, NULL, 'all_time', ?, 'verified', NULL, ?)
  `);

  for (const a of rankedArtists) {
    insSnap.run("artist", a.id, a.name, a.name, a.totalPlays, today, now);
  }
  for (const s of rankedSongs) {
    insSnap.run("song", s.id, s.title, s.artist, s.plays, today, now);
  }
  for (const alb of rankedAlbums) {
    insSnap.run("album", alb.id, alb.title, alb.artist, alb.plays, today, now);
  }

  return {
    artistsScanned: tzArtists.length,
    artistsMatched,
    songsCollected: rankedSongs.length,
    albumsCollected: rankedAlbums.length,
  };
}
