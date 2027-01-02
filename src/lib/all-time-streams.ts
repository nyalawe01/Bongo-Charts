import { getDb } from "./db";
import { getSupabaseAdmin } from "./supabase";
import { fetchAudiomackArtistProfile } from "./connectors/audiomack";
import {
  fetchYouTubeArtistAllTimeCatalog,
  hasYouTubeApiKey,
} from "./connectors/youtube";
import {
  fetchSpotifyArtistAllTimeCatalog,
  hasApifyToken,
} from "./connectors/apify-spotify";
import { normalizeAlbumTitle, normalizeArtistName, normalizeTitle } from "./normalize";

export type AllTimePlatform = "all_dsp" | "spotify" | "audiomack" | "youtube" | "boomplay";
export type AllTimeCategory = "songs" | "albums" | "artists";

export interface AllTimeEntry {
  id: number;
  platform: AllTimePlatform;
  category: AllTimeCategory;
  snapshotDate: string;
  rank: number;
  previousRank: number | null;
  peakRank: number;
  firstEntryDate: string;
  entityKey: string;
  title: string;
  artist: string;
  artworkUrl: string | null;
  totalStreams: number;
  streamsDelta: number | null;
  breakdown: Record<string, number>;
}

export interface AllTimeChartResult {
  platform: AllTimePlatform;
  category: AllTimeCategory;
  snapshotDate: string;
  hasPriorSnapshot: boolean;
  entries: AllTimeEntry[];
}

export function ensureAllTimeTable() {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS all_time_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform TEXT NOT NULL,
      category TEXT NOT NULL,
      snapshot_date TEXT NOT NULL,
      rank INTEGER NOT NULL,
      previous_rank INTEGER,
      peak_rank INTEGER NOT NULL,
      first_entry_date TEXT NOT NULL,
      entity_key TEXT NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      artwork_url TEXT,
      total_streams INTEGER NOT NULL DEFAULT 0,
      streams_delta INTEGER,
      breakdown_json TEXT NOT NULL DEFAULT '{}',
      UNIQUE(platform, category, snapshot_date, rank)
    );
    CREATE INDEX IF NOT EXISTS idx_all_time_lookup
      ON all_time_entries(platform, category, snapshot_date);
  `);
  return db;
}

function saveAllTimeSnapshot(
  platform: AllTimePlatform,
  category: AllTimeCategory,
  snapshotDate: string,
  items: Array<{
    entityKey: string;
    title: string;
    artist: string;
    artworkUrl: string | null;
    totalStreams: number;
    breakdown: Record<string, number>;
  }>,
  cap: number
) {
  const db = ensureAllTimeTable();

  const priorDateRow = db
    .prepare(
      `SELECT MAX(snapshot_date) AS d FROM all_time_entries
       WHERE platform = ? AND category = ? AND snapshot_date < ?`
    )
    .get(platform, category, snapshotDate) as { d: string | null } | undefined;
  const priorDate = priorDateRow?.d ?? null;

  const priorRankMap = new Map<string, { rank: number; streams: number }>();
  if (priorDate) {
    const priorRows = db
      .prepare(
        `SELECT entity_key, rank, total_streams FROM all_time_entries
         WHERE platform = ? AND category = ? AND snapshot_date = ?`
      )
      .all(platform, category, priorDate) as Array<{
      entity_key: string;
      rank: number;
      total_streams: number;
    }>;
    for (const r of priorRows) {
      priorRankMap.set(r.entity_key, { rank: r.rank, streams: r.total_streams });
    }
  }

  // Historical peak & first entry date per entity
  const histRows = db
    .prepare(
      `SELECT entity_key, MIN(rank) AS best_rank, MIN(snapshot_date) AS first_date
       FROM all_time_entries
       WHERE platform = ? AND category = ? AND snapshot_date < ?
       GROUP BY entity_key`
    )
    .all(platform, category, snapshotDate) as Array<{
    entity_key: string;
    best_rank: number;
    first_date: string;
  }>;
  const histMap = new Map<string, { bestRank: number; firstDate: string }>();
  for (const h of histRows) {
    histMap.set(h.entity_key, { bestRank: h.best_rank, firstDate: h.first_date });
  }

  db.prepare(
    `DELETE FROM all_time_entries WHERE platform = ? AND category = ? AND snapshot_date = ?`
  ).run(platform, category, snapshotDate);

  const sorted = [...items]
    .filter((i) => i.totalStreams > 0)
    .sort((a, b) => b.totalStreams - a.totalStreams)
    .slice(0, cap);

  const insert = db.prepare(`
    INSERT INTO all_time_entries (
      platform, category, snapshot_date, rank, previous_rank, peak_rank,
      first_entry_date, entity_key, title, artist, artwork_url,
      total_streams, streams_delta, breakdown_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i];
    const rank = i + 1;
    const prior = priorRankMap.get(item.entityKey);
    const hist = histMap.get(item.entityKey);
    const peakRank = hist ? Math.min(hist.bestRank, rank) : rank;
    const firstEntryDate = hist ? hist.firstDate : snapshotDate;
    const streamsDelta = prior ? Math.max(0, item.totalStreams - prior.streams) : null;

    insert.run(
      platform,
      category,
      snapshotDate,
      rank,
      prior ? prior.rank : null,
      peakRank,
      firstEntryDate,
      item.entityKey,
      item.title,
      item.artist,
      item.artworkUrl,
      Math.round(item.totalStreams),
      streamsDelta,
      JSON.stringify(item.breakdown)
    );
  }
}

const DEFAULT_TZ_AUDIOMACK_SLUGS = [
  "diamondplatnumz",
  "harmonize",
  "zuchu",
  "mariootz",
  "mbosso",
  "rayvanny",
  "alikiba",
  "nandy",
  "ibraah-tz",
  "itsdvoice",
  "juma_jux",
  "realjaymelody",
  "s2kizzyzombie",
  "billnass",
  "joellwaga",
  "neemagospelchoir",
  "agapegospelband",
  "kaje_double_killer_45",
  "ibra_malume",
  "toxic-fuvu",
  "msomalivitamin",
  "mczomorfani-1",
  "tafakari-nasi",
];

const DEFAULT_TZ_YOUTUBE_CHANNELS: Array<{ handle: string; name: string }> = [
  { handle: "UCev-b-xy-p5fHK8x3zJyn1Q", name: "Diamond Platnumz" },
  { handle: "UCo7hxTE3HeKVuu4K7N0dMYQ", name: "Rayvanny" },
  { handle: "UCwIKyl0V5Cb5WRTazrhg-2A", name: "Harmonize" },
  { handle: "UCOn8zDM533kqzhIA8c3NFbQ", name: "Zuchu" },
  { handle: "UCuqG1YHwV5wLltChmEvsQPw", name: "Mbosso" },
  { handle: "UCgZGpR80Z-x5fnUsKuKM2kg", name: "Marioo" },
  { handle: "UCSlyAXLzVNfsh3geYD9Cc4A", name: "Alikiba" },
  { handle: "UCFVUvRFGEA-m6tb_I8fZgXA", name: "Jux" },
  { handle: "UCJ00BzcXtVacrZI02iClO5g", name: "Jay Melody" },
  { handle: "UCKzR_v8dQlyrZ_zRMcFsQBA", name: "Nandy" },
  { handle: "UC6jcUzSgU5iiPVOb_zjiCkA", name: "Aslay" },
  { handle: "UCxKoKHs7YwjE_6nL6U36BsQ", name: "D Voice" },
  { handle: "UC3tB6NSP16cC83ZcYJMajJQ", name: "Ibraah" },
  { handle: "UCPSAHmaJ5AipOR4HvSQBElQ", name: "Barnaba Classic" },
  { handle: "UClk71cJCZcXh5h6RxZFeIuQ", name: "Billnass" },
  { handle: "UCwq03Sbv4qPHnZ1BdrqkMOw", name: "Kusah" },
  { handle: "UCtAL_GHrSndxJw21JAP-XOw", name: "Abigail Chams" },
  { handle: "UCJDZyIgX6-eA80GWNiajXBw", name: "Lava Lava" },
  { handle: "UCKNxcv18ljRm0qJdp2DwSKA", name: "Rose Muhando" },
  { handle: "UCQ5-ELcRv0CMX9paMeJ0Icw", name: "Phina" },
  { handle: "UCxScsQvbRpMwnCrCVr4WxcQ", name: "Whozu" },
  { handle: "UCm6BWe0wB3pylgZEhO-LrQQ", name: "Platform TZ" },
  { handle: "UCJeKWvD7x32iHEhXevb5tbw", name: "Zabron Singers" },
  { handle: "UCO8YLZYLw1XMLs6bpj1mK3Q", name: "Sifaeli Mwabuka" },
  { handle: "UCf7LjDdlW2_CAWz7QLaMo-g", name: "Christopher Mwahangila" },
  { handle: "UCk4bzB__ecrC-rlYMp76qLw", name: "Martha Mwaipaja" },
  { handle: "UCPHgr5zfZppLjSePznmPQZA", name: "Joel Lwaga" },
];

export async function syncAllTimeCharts(): Promise<{
  snapshotDate: string;
  counts: Record<string, number>;
}> {
  const db = ensureAllTimeTable();
  const snapshotDate = new Date().toISOString().slice(0, 10);
  const counts: Record<string, number> = {};

  // 1. YOUTUBE ALL-TIME (Full artist catalog crawl + verified TZ chart observations)
  const ytSongMap = new Map<
    string,
    { title: string; artist: string; artworkUrl: string | null; totalStreams: number }
  >();
  const ytArtistMap = new Map<
    string,
    { title: string; artworkUrl: string | null; totalStreams: number }
  >();

  // 1a. Seed from existing verified TZ observations
  const ytSongRows = db
    .prepare(
      `SELECT s.id, s.title, s.artist_credit, s.artwork_url, MAX(o.metric_value) AS max_views
       FROM dsp_observations o
       JOIN dsp_mappings m ON m.dsp = o.dsp AND m.external_key = o.external_key
       JOIN songs s ON s.id = m.canonical_id
       WHERE o.dsp IN ('youtube_trending', 'youtube_weekly', 'youtube')
         AND o.metric_value IS NOT NULL AND o.metric_value > 0
         AND s.is_tanzanian = 1
       GROUP BY s.id
       ORDER BY max_views DESC`
    )
    .all() as Array<{
    id: string;
    title: string;
    artist_credit: string;
    artwork_url: string | null;
    max_views: number;
  }>;

  for (const r of ytSongRows) {
    const views = Number(r.max_views) || 0;
    if (views <= 0) continue;
    const key = `song::${normalizeArtistName(r.artist_credit)}::${normalizeTitle(r.title)}`;
    const prev = ytSongMap.get(key);
    if (!prev || views > prev.totalStreams) {
      ytSongMap.set(key, {
        title: r.title,
        artist: r.artist_credit,
        artworkUrl: r.artwork_url,
        totalStreams: views,
      });
    }
  }

  // 1b. Crawl full official YouTube channels (all-time classics, even if not currently charting)
  if (hasYouTubeApiKey()) {
    const channelTargets = new Map<string, string>();
    for (const def of DEFAULT_TZ_YOUTUBE_CHANNELS) {
      channelTargets.set(def.handle.trim(), def.name);
    }
    // 1. Load from Supabase master Tanzanian artist registry first
    const sb = getSupabaseAdmin();
    if (sb) {
      try {
        const { data: sbArtists } = await sb
          .from("artists")
          .select("canonical_name, youtube_channel_ids")
          .eq("is_tanzanian", true);
        if (Array.isArray(sbArtists)) {
          for (const a of sbArtists) {
            const ids = Array.isArray(a.youtube_channel_ids) ? a.youtube_channel_ids : [];
            const firstId = ids.find((id: unknown) => typeof id === "string" && id.trim());
            if (firstId) {
              channelTargets.set(String(firstId).trim(), String(a.canonical_name || "").trim());
            }
          }
        }
      } catch {
        // Non-fatal: continue with SQLite + defaults
      }
    }
    try {
      const dbArtists = db
        .prepare(
          `SELECT name, youtube_channel_id FROM artists
           WHERE is_tanzanian = 1 AND youtube_channel_id IS NOT NULL AND TRIM(youtube_channel_id) != ''`
        )
        .all() as Array<{ name: string; youtube_channel_id: string }>;
      for (const a of dbArtists) {
        channelTargets.set(a.youtube_channel_id.trim(), a.name);
      }
    } catch {
      // ignore if column not present
    }

    const MEGA_CHANNEL_IDS = new Set([
      "UCev-b-xy-p5fHK8x3zJyn1Q", // Diamond Platnumz
      "UCo7hxTE3HeKVuu4K7N0dMYQ", // Rayvanny
      "UCwIKyl0V5Cb5WRTazrhg-2A", // Harmonize
      "UCOn8zDM533kqzhIA8c3NFbQ", // Zuchu
      "UCuqG1YHwV5wLltChmEvsQPw", // Mbosso
      "UCSlyAXLzVNfsh3geYD9Cc4A", // Alikiba
      "UCgZGpR80Z-x5fnUsKuKM2kg", // Marioo
      "UCFVUvRFGEA-m6tb_I8fZgXA", // Jux
      "UCKzR_v8dQlyrZ_zRMcFsQBA", // Nandy
      "UCJDZyIgX6-eA80GWNiajXBw", // Lava Lava
    ]);

    for (const [channelInput, artistName] of Array.from(channelTargets.entries()).slice(0, 50)) {
      const depth = MEGA_CHANNEL_IDS.has(channelInput) ? 1200 : 150;
      const catalog = await fetchYouTubeArtistAllTimeCatalog(channelInput, artistName, depth);
      if (!catalog) continue;

      if (catalog.totalChannelViews > 0) {
        const aKey = `artist::${normalizeArtistName(catalog.artistName)}`;
        const prevA = ytArtistMap.get(aKey);
        if (!prevA || catalog.totalChannelViews > prevA.totalStreams) {
          ytArtistMap.set(aKey, {
            title: catalog.artistName,
            artworkUrl: catalog.avatarUrl ?? prevA?.artworkUrl ?? null,
            totalStreams: catalog.totalChannelViews,
          });
        }
      }

      for (const v of catalog.videos) {
        const key = `song::${normalizeArtistName(catalog.artistName)}::${normalizeTitle(v.cleanTitle)}`;
        const prev = ytSongMap.get(key);
        if (!prev || v.viewCount > prev.totalStreams) {
          ytSongMap.set(key, {
            title: v.cleanTitle,
            artist: catalog.artistName,
            artworkUrl: v.thumbnailUrl ?? prev?.artworkUrl ?? null,
            totalStreams: v.viewCount,
          });
        }
      }
    }
  }

  const ytSongs = Array.from(ytSongMap.entries()).map(([entityKey, v]) => ({
    entityKey,
    title: v.title,
    artist: v.artist,
    artworkUrl: v.artworkUrl,
    totalStreams: v.totalStreams,
    breakdown: { youtube: v.totalStreams },
  }));
  saveAllTimeSnapshot("youtube", "songs", snapshotDate, ytSongs, 50);
  counts["youtube_songs"] = Math.min(50, ytSongs.length);

  // Fill any remaining YouTube artists from song totals if not already populated by channel lifetime views
  const ytSongArtistTotals = new Map<
    string,
    { title: string; artworkUrl: string | null; totalStreams: number }
  >();
  for (const s of ytSongs) {
    const primary = s.artist.split(/\s+(?:feat\.|ft\.|x|&|,)\s+/i)[0].trim();
    const key = `artist::${normalizeArtistName(primary)}`;
    const prev = ytSongArtistTotals.get(key);
    if (prev) {
      prev.totalStreams += s.totalStreams;
      if (!prev.artworkUrl && s.artworkUrl) prev.artworkUrl = s.artworkUrl;
    } else {
      ytSongArtistTotals.set(key, {
        title: primary,
        artworkUrl: s.artworkUrl,
        totalStreams: s.totalStreams,
      });
    }
  }
  for (const [key, val] of ytSongArtistTotals.entries()) {
    const existing = ytArtistMap.get(key);
    if (!existing) {
      ytArtistMap.set(key, val);
    } else if (val.totalStreams > existing.totalStreams) {
      existing.totalStreams = val.totalStreams;
    }
  }
  const ytArtists = Array.from(ytArtistMap.entries()).map(([entityKey, v]) => ({
    entityKey,
    title: v.title,
    artist: "Tanzania",
    artworkUrl: v.artworkUrl,
    totalStreams: v.totalStreams,
    breakdown: { youtube: v.totalStreams },
  }));
  saveAllTimeSnapshot("youtube", "artists", snapshotDate, ytArtists, 25);
  counts["youtube_artists"] = Math.min(25, ytArtists.length);

  // 2. AUDIOMACK ALL-TIME (from tracked TZ artist profiles + default TZ artists)
  const slugSet = new Set<string>(DEFAULT_TZ_AUDIOMACK_SLUGS);
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS audiomack_tracked_artists (
        slug TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        profile_url TEXT NOT NULL,
        songs_found INTEGER NOT NULL DEFAULT 0,
        albums_found INTEGER NOT NULL DEFAULT 0,
        added_at TEXT NOT NULL
      );
    `);
    const tracked = db
      .prepare(`SELECT slug FROM audiomack_tracked_artists`)
      .all() as Array<{ slug: string }>;
    tracked.forEach((t) => slugSet.add(t.slug));
  } catch {
    // ignore
  }

  const amSongMap = new Map<
    string,
    { title: string; artist: string; artworkUrl: string | null; totalStreams: number }
  >();
  const amAlbumMap = new Map<
    string,
    { title: string; artist: string; artworkUrl: string | null; totalStreams: number }
  >();
  const amArtistMap = new Map<
    string,
    { title: string; artworkUrl: string | null; totalStreams: number }
  >();

  for (const slug of Array.from(slugSet).slice(0, 40)) {
    try {
      const catalog = await fetchAudiomackArtistProfile(slug);
      let artistTotal = 0;
      let artistArt: string | null = null;
      for (const song of catalog.songs) {
        const plays = song.plays ?? 0;
        if (!artistArt && song.artworkUrl) artistArt = song.artworkUrl;
        if (plays > 0) {
          artistTotal += plays;
          const key = `song::${normalizeArtistName(song.artist)}::${normalizeTitle(song.title)}`;
          const prev = amSongMap.get(key);
          if (!prev || plays > prev.totalStreams) {
            amSongMap.set(key, {
              title: song.title,
              artist: song.artist,
              artworkUrl: song.artworkUrl,
              totalStreams: plays,
            });
          }
        }
      }
      for (const alb of catalog.albums) {
        const plays = alb.plays ?? 0;
        if (plays > 0) {
          const key = `album::${normalizeArtistName(alb.artist)}::${normalizeTitle(alb.title)}`;
          const prev = amAlbumMap.get(key);
          if (!prev || plays > prev.totalStreams) {
            amAlbumMap.set(key, {
              title: alb.title,
              artist: alb.artist,
              artworkUrl: alb.artworkUrl,
              totalStreams: plays,
            });
          }
        }
      }
      if (artistTotal > 0) {
        const key = `artist::${normalizeArtistName(catalog.name)}`;
        amArtistMap.set(key, {
          title: catalog.name,
          artworkUrl: artistArt,
          totalStreams: artistTotal,
        });
      }
    } catch {
      // Skip any artist slug that fails to load
    }
  }

  const amSongs = Array.from(amSongMap.entries()).map(([entityKey, v]) => ({
    entityKey,
    ...v,
    breakdown: { audiomack: v.totalStreams },
  }));
  const amAlbums = Array.from(amAlbumMap.entries()).map(([entityKey, v]) => ({
    entityKey,
    ...v,
    breakdown: { audiomack: v.totalStreams },
  }));
  const amArtists = Array.from(amArtistMap.entries()).map(([entityKey, v]) => ({
    entityKey,
    title: v.title,
    artist: "Tanzania",
    artworkUrl: v.artworkUrl,
    totalStreams: v.totalStreams,
    breakdown: { audiomack: v.totalStreams },
  }));

  saveAllTimeSnapshot("audiomack", "songs", snapshotDate, amSongs, 50);
  saveAllTimeSnapshot("audiomack", "albums", snapshotDate, amAlbums, 50);
  saveAllTimeSnapshot("audiomack", "artists", snapshotDate, amArtists, 25);
  counts["audiomack_songs"] = Math.min(50, amSongs.length);
  counts["audiomack_albums"] = Math.min(50, amAlbums.length);
  counts["audiomack_artists"] = Math.min(25, amArtists.length);

  // 3. SPOTIFY ALL-TIME (Full artist catalog lifetime playcounts via Apify)
  const spSongMap = new Map<
    string,
    { title: string; artist: string; artworkUrl: string | null; totalStreams: number }
  >();
  const spAlbumMap = new Map<
    string,
    { title: string; artist: string; artworkUrl: string | null; totalStreams: number }
  >();
  const spArtistMap = new Map<
    string,
    { title: string; artworkUrl: string | null; totalStreams: number }
  >();

  if (hasApifyToken()) {
    const spTargets = new Map<string, string>();
    const defaultSpotifyArtists: Array<{ id: string; name: string }> = [
      { id: "7c4F5q9X2gL6V8kR1jN3mP", name: "Diamond Platnumz" },
      { id: "1e5x7K9v2pL4Q8wR6mT3nZ", name: "Harmonize" },
    ];
    try {
      const dbSpArtists = db
        .prepare(
          `SELECT name, spotify_id FROM artists
           WHERE is_tanzanian = 1 AND spotify_id IS NOT NULL AND TRIM(spotify_id) != ''`
        )
        .all() as Array<{ name: string; spotify_id: string }>;
      for (const a of dbSpArtists) {
        spTargets.set(a.spotify_id.trim(), a.name);
      }
    } catch {
      // ignore if column not present
    }
    if (spTargets.size === 0) {
      for (const d of defaultSpotifyArtists) {
        spTargets.set(d.id, d.name);
      }
    }

    const spResult = await fetchSpotifyArtistAllTimeCatalog(
      Array.from(spTargets.entries()).map(([spotifyIdOrUrl, name]) => ({
        spotifyIdOrUrl,
        name,
      }))
    );

    for (const s of spResult.songs) {
      const key = `song::${normalizeArtistName(s.artist)}::${normalizeTitle(s.title)}`;
      const prev = spSongMap.get(key);
      if (!prev || s.streams > prev.totalStreams) {
        spSongMap.set(key, {
          title: s.title,
          artist: s.artist,
          artworkUrl: s.artworkUrl ?? prev?.artworkUrl ?? null,
          totalStreams: s.streams,
        });
      }
    }
    for (const al of spResult.albums) {
      const key = `album::${normalizeArtistName(al.artist)}::${normalizeTitle(al.title)}`;
      const prev = spAlbumMap.get(key);
      if (!prev || al.streams > prev.totalStreams) {
        spAlbumMap.set(key, {
          title: al.title,
          artist: al.artist,
          artworkUrl: al.artworkUrl ?? prev?.artworkUrl ?? null,
          totalStreams: al.streams,
        });
      }
    }
    for (const ar of spResult.artists) {
      const key = `artist::${normalizeArtistName(ar.name)}`;
      const prev = spArtistMap.get(key);
      if (!prev || ar.streams > prev.totalStreams) {
        spArtistMap.set(key, {
          title: ar.name,
          artworkUrl: ar.artworkUrl ?? prev?.artworkUrl ?? null,
          totalStreams: ar.streams,
        });
      }
    }
  }

  const spSongs = Array.from(spSongMap.entries()).map(([entityKey, v]) => ({
    entityKey,
    ...v,
    breakdown: { spotify: v.totalStreams },
  }));
  const spAlbums = Array.from(spAlbumMap.entries()).map(([entityKey, v]) => ({
    entityKey,
    ...v,
    breakdown: { spotify: v.totalStreams },
  }));
  const spArtists = Array.from(spArtistMap.entries()).map(([entityKey, v]) => ({
    entityKey,
    title: v.title,
    artist: "Tanzania",
    artworkUrl: v.artworkUrl,
    totalStreams: v.totalStreams,
    breakdown: { spotify: v.totalStreams },
  }));

  if (spSongs.length > 0) {
    saveAllTimeSnapshot("spotify", "songs", snapshotDate, spSongs, 50);
    counts["spotify_songs"] = Math.min(50, spSongs.length);
  }
  if (spAlbums.length > 0) {
    saveAllTimeSnapshot("spotify", "albums", snapshotDate, spAlbums, 50);
    counts["spotify_albums"] = Math.min(50, spAlbums.length);
  }
  if (spArtists.length > 0) {
    saveAllTimeSnapshot("spotify", "artists", snapshotDate, spArtists, 25);
    counts["spotify_artists"] = Math.min(25, spArtists.length);
  }

  // 4. ALL-DSP ALL-TIME (combine latest verified Spotify + YouTube + Audiomack snapshots)
  const rebuilt = await rebuildAllDspAllTimeCharts(snapshotDate);
  Object.assign(counts, rebuilt.counts);

  return { snapshotDate, counts };
}

/**
 * Updates YouTube All-Time Most Viewed Songs (`all_time_entries` platform='youtube', category='songs')
 * WITHOUT overwriting `youtube | artists` (which is maintained by syncYouTubeArtistChannelViews).
 * Targets mega channels + top TZ channels from `youtube_artist_channel_snapshots`, and merges with
 * verified `dsp_observations` and `youtube_album_videos` so quota limits never wipe existing rankings.
 */
export async function syncYouTubeAllTimeSongs(opts?: {
  maxChannels?: number;
}): Promise<{
  snapshotDate: string;
  channelsScanned: number;
  songsCount: number;
  usedFallbackOnly: boolean;
}> {
  const db = ensureAllTimeTable();
  const snapshotDate = new Date().toISOString().slice(0, 10);
  const maxChannels = opts?.maxChannels ?? 50;

  const cleanYouTubeAllTimeSongTitle = (rawTitle: string): { title: string; inferredArtist?: string } => {
    let t = rawTitle
      .replace(/\s*\|\s*.*$/g, "")
      .replace(/\s*[\(\[]\s*(?:sms\s+)?skiza[^)\]]*[\)\]]/gi, "")
      .replace(
        /\s*[\(\[]\s*(?:official\s+)?(?:music\s+video|video\s+music|video(?:\s+hd)?|audio|lyric\s+video|lyrics?|visuali[sz]er|dance\s+video|performance\s+video|official)[^)\]]*[\)\]]/gi,
        ""
      )
      .replace(/\s+/g, " ")
      .trim();

    let inferredArtist: string | undefined;
    if (t.includes(" - ")) {
      const idx = t.indexOf(" - ");
      const left = t.slice(0, idx).trim();
      const right = t.slice(idx + 3).trim();
      const rightIsNoise = /^(?:official|audio|video|music\s+video|lyric|lyrics|visuali[sz]er|ep|album|single|hd|4k)$/i.test(
        right
      );
      if (right && !rightIsNoise && left.length >= 2) {
        inferredArtist = left;
        t = right;
      }
    }
    return { title: t || rawTitle.trim(), inferredArtist };
  };

  const getPrimaryArtist = (artistStr: string): string =>
    (artistStr.split(/\s+(?:feat\.?|ft\.?|featuring|x|&|,)\s+/i)[0] || artistStr).trim();

  const seenVideoIds = new Set<string>();
  const ytSongMap = new Map<
    string,
    { title: string; artist: string; artworkUrl: string | null; totalStreams: number }
  >();

  const mergeSong = (
    rawTitle: string,
    rawArtist: string,
    artworkUrl: string | null,
    views: number,
    videoId?: string | null
  ) => {
    if (!rawTitle || !rawArtist || !Number.isFinite(views) || views <= 0) return;
    if (videoId && seenVideoIds.has(videoId)) return;
    const { title: cleanTitle, inferredArtist } = cleanYouTubeAllTimeSongTitle(rawTitle);
    const artistForKey = inferredArtist ? getPrimaryArtist(inferredArtist) : getPrimaryArtist(rawArtist);
    const normArtist = normalizeArtistName(artistForKey);
    const normTitle = normalizeTitle(cleanTitle);
    if (!normArtist || !normTitle) return;
    const key = `song::${normArtist}::${normTitle}`;
    if (videoId) seenVideoIds.add(videoId);
    const prev = ytSongMap.get(key);
    const displayArtist =
      rawArtist.length >= (inferredArtist?.length ?? 0) && /feat\.|ft\.|&/i.test(rawArtist)
        ? rawArtist
        : inferredArtist
        ? inferredArtist.replace(/\bft\b\.?/gi, "feat.")
        : rawArtist;
    if (!prev || views > prev.totalStreams) {
      ytSongMap.set(key, {
        title: cleanTitle,
        artist: displayArtist,
        artworkUrl: artworkUrl ?? prev?.artworkUrl ?? null,
        totalStreams: views,
      });
    }
  };

  // Seed from latest existing YouTube all-time songs snapshot so history is never wiped
  const latestYtRow = db
    .prepare(
      `SELECT MAX(snapshot_date) AS d FROM all_time_entries
       WHERE platform = 'youtube' AND category = 'songs'`
    )
    .get() as { d: string | null } | undefined;
  if (latestYtRow?.d) {
    const existing = db
      .prepare(
        `SELECT title, artist, artwork_url, total_streams
         FROM all_time_entries
         WHERE platform = 'youtube' AND category = 'songs' AND snapshot_date = ?`
      )
      .all(latestYtRow.d) as Array<{
      title: string;
      artist: string;
      artwork_url: string | null;
      total_streams: number;
    }>;
    for (const r of existing) {
      mergeSong(r.title, r.artist, r.artwork_url, Number(r.total_streams) || 0);
    }
  }

  // Merge verified TZ YouTube observations
  const obsRows = db
    .prepare(
      `SELECT s.title, s.artist_credit, s.artwork_url, MAX(o.metric_value) AS max_views
       FROM dsp_observations o
       JOIN dsp_mappings m ON m.dsp = o.dsp AND m.external_key = o.external_key
       JOIN songs s ON s.id = m.canonical_id
       WHERE o.dsp IN ('youtube_trending', 'youtube_weekly', 'youtube')
         AND o.metric_value IS NOT NULL AND o.metric_value > 0
         AND s.is_tanzanian = 1
       GROUP BY s.id`
    )
    .all() as Array<{
    title: string;
    artist_credit: string;
    artwork_url: string | null;
    max_views: number;
  }>;
  for (const r of obsRows) {
    mergeSong(r.title, r.artist_credit, r.artwork_url, Number(r.max_views) || 0);
  }

  // Merge matched YouTube album videos (official audio, lyric, visualizer, music video)
  try {
    const albVids = db
      .prepare(
        `SELECT yv.video_id, yv.title, al.artist_credit, yv.thumbnail_url, yv.view_count
         FROM youtube_album_videos yv
         INNER JOIN albums al ON al.id = yv.album_id
         WHERE al.is_tanzanian = 1 AND yv.view_count > 0
         ORDER BY yv.view_count DESC
         LIMIT 250`
      )
      .all() as Array<{
      video_id: string | null;
      title: string;
      artist_credit: string;
      thumbnail_url: string | null;
      view_count: number;
    }>;
    for (const v of albVids) {
      mergeSong(v.title, v.artist_credit, v.thumbnail_url, Number(v.view_count) || 0, v.video_id);
    }
  } catch {
    // Non-fatal if table not present
  }

  let channelsScanned = 0;
  let usedFallbackOnly = true;

  if (hasYouTubeApiKey()) {
    const channelTargets = new Map<string, string>();
    for (const def of DEFAULT_TZ_YOUTUBE_CHANNELS) {
      channelTargets.set(def.handle.trim(), def.name);
    }
    try {
      const topSnapChannels = db
        .prepare(
          `SELECT a.youtube_channel_id, a.name, MAX(s.total_views) AS mv
           FROM youtube_artist_channel_snapshots s
           INNER JOIN artists a ON a.id = s.artist_id
           WHERE a.is_tanzanian = 1 AND a.youtube_channel_id IS NOT NULL AND TRIM(a.youtube_channel_id) != ''
           GROUP BY a.id
           ORDER BY mv DESC
           LIMIT ?`
        )
        .all(maxChannels) as Array<{ youtube_channel_id: string; name: string }>;
      for (const r of topSnapChannels) {
        channelTargets.set(r.youtube_channel_id.trim(), r.name);
      }
    } catch {
      // ignore
    }

    const MEGA_CHANNEL_IDS = new Set([
      "UCev-b-xy-p5fHK8x3zJyn1Q",
      "UCo7hxTE3HeKVuu4K7N0dMYQ",
      "UCwIKyl0V5Cb5WRTazrhg-2A",
      "UCOn8zDM533kqzhIA8c3NFbQ",
      "UCuqG1YHwV5wLltChmEvsQPw",
      "UCSlyAXLzVNfsh3geYD9Cc4A",
      "UCgZGpR80Z-x5fnUsKuKM2kg",
      "UCFVUvRFGEA-m6tb_I8fZgXA",
      "UCKzR_v8dQlyrZ_zRMcFsQBA",
      "UCJDZyIgX6-eA80GWNiajXBw",
    ]);

    for (const [channelInput, artistName] of Array.from(channelTargets.entries()).slice(0, maxChannels)) {
      try {
        const depth = MEGA_CHANNEL_IDS.has(channelInput) ? 1200 : 150;
        const catalog = await fetchYouTubeArtistAllTimeCatalog(channelInput, artistName, depth);
        if (!catalog) continue;
        channelsScanned += 1;
        usedFallbackOnly = false;
        for (const v of catalog.videos) {
          mergeSong(v.cleanTitle, catalog.artistName, v.thumbnailUrl ?? null, v.viewCount);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/quotaExceeded|403/i.test(msg)) {
          console.warn("[syncYouTubeAllTimeSongs] YouTube API quota/403 encountered; keeping merged fallback data.");
          break;
        }
      }
    }
  }

  const ytSongs = Array.from(ytSongMap.entries()).map(([entityKey, v]) => ({
    entityKey,
    title: v.title,
    artist: v.artist,
    artworkUrl: v.artworkUrl,
    totalStreams: v.totalStreams,
    breakdown: { youtube: v.totalStreams },
  }));

  if (ytSongs.length > 0) {
    saveAllTimeSnapshot("youtube", "songs", snapshotDate, ytSongs, 50);
  }

  return {
    snapshotDate,
    channelsScanned,
    songsCount: Math.min(50, ytSongs.length),
    usedFallbackOnly,
  };
}

/**
 * Rebuilds the combined All-DSP All-Time charts (Songs Top 50, Albums Top 50, Artists Top 25)
 * by reading the latest snapshot for each individual platform (`youtube`, `spotify`, `audiomack`)
 * from `all_time_entries` and merging entities by normalized key.
 */
export async function rebuildAllDspAllTimeCharts(
  snapshotDate = new Date().toISOString().slice(0, 10)
): Promise<{
  snapshotDate: string;
  counts: Record<string, number>;
}> {
  const db = ensureAllTimeTable();
  const counts: Record<string, number> = {};

  const loadLatest = (platform: "youtube" | "spotify" | "audiomack", category: AllTimeCategory) => {
    const latest = db
      .prepare(
        `SELECT MAX(snapshot_date) AS d FROM all_time_entries
         WHERE platform = ? AND category = ?`
      )
      .get(platform, category) as { d: string | null } | undefined;
    if (!latest?.d) return [];
    return db
      .prepare(
        `SELECT title, artist, artwork_url, total_streams
         FROM all_time_entries
         WHERE platform = ? AND category = ? AND snapshot_date = ? AND total_streams > 0`
      )
      .all(platform, category, latest.d) as Array<{
      title: string;
      artist: string;
      artwork_url: string | null;
      total_streams: number;
    }>;
  };

  const mergeCategory = (
    category: AllTimeCategory,
    keyFn: (title: string, artist: string) => string,
    defaultArtist?: string
  ) => {
    const map = new Map<
      string,
      {
        title: string;
        artist: string;
        artworkUrl: string | null;
        totalStreams: number;
        breakdown: Record<string, number>;
      }
    >();

    for (const platform of ["youtube", "spotify", "audiomack"] as const) {
      const rows = loadLatest(platform, category);
      // Guard against duplicate rows for the same normalized entity within one platform snapshot
      const perPlatformBest = new Map<string, (typeof rows)[number]>();
      for (const r of rows) {
        const k = keyFn(r.title, r.artist);
        const existing = perPlatformBest.get(k);
        if (!existing || r.total_streams > existing.total_streams) {
          perPlatformBest.set(k, r);
        }
      }
      for (const [key, r] of perPlatformBest.entries()) {
        const streams = Number(r.total_streams) || 0;
        if (streams <= 0) continue;
        const prev = map.get(key);
        if (prev) {
          prev.totalStreams += streams;
          prev.breakdown[platform] = streams;
          if (!prev.artworkUrl && r.artwork_url) prev.artworkUrl = r.artwork_url;
        } else {
          map.set(key, {
            title: r.title,
            artist: defaultArtist ?? r.artist,
            artworkUrl: r.artwork_url,
            totalStreams: streams,
            breakdown: { [platform]: streams },
          });
        }
      }
    }

    return Array.from(map.entries()).map(([entityKey, v]) => ({ entityKey, ...v }));
  };

  const songs = mergeCategory(
    "songs",
    (title, artist) => `song::${normalizeArtistName(artist)}::${normalizeTitle(title)}`
  );
  const albums = mergeCategory(
    "albums",
    (title, artist) => `album::${normalizeArtistName(artist)}::${normalizeAlbumTitle(title)}`
  );
  const artists = mergeCategory(
    "artists",
    (title) => `artist::${normalizeArtistName(title)}`,
    "Tanzania"
  );

  if (songs.length > 0) {
    saveAllTimeSnapshot("all_dsp", "songs", snapshotDate, songs, 50);
  }
  if (albums.length > 0) {
    saveAllTimeSnapshot("all_dsp", "albums", snapshotDate, albums, 50);
  }
  if (artists.length > 0) {
    saveAllTimeSnapshot("all_dsp", "artists", snapshotDate, artists, 25);
  }

  counts["all_dsp_songs"] = Math.min(50, songs.length);
  counts["all_dsp_albums"] = Math.min(50, albums.length);
  counts["all_dsp_artists"] = Math.min(25, artists.length);

  await persistAllTimeSnapshotsToSupabase(snapshotDate);

  return { snapshotDate, counts };
}

export function getAllTimeChart(
  platform: AllTimePlatform,
  category: AllTimeCategory
): AllTimeChartResult {
  const db = ensureAllTimeTable();
  const latestRow = db
    .prepare(
      `SELECT MAX(snapshot_date) AS d FROM all_time_entries WHERE platform = ? AND category = ?`
    )
    .get(platform, category) as { d: string | null } | undefined;

  const snapshotDate = latestRow?.d || new Date().toISOString().slice(0, 10);
  const priorCountRow = db
    .prepare(
      `SELECT COUNT(DISTINCT snapshot_date) AS cnt FROM all_time_entries
       WHERE platform = ? AND category = ? AND snapshot_date < ?`
    )
    .get(platform, category, snapshotDate) as { cnt: number } | undefined;

  const rows = db
    .prepare(
      `SELECT * FROM all_time_entries
       WHERE platform = ? AND category = ? AND snapshot_date = ?
       ORDER BY rank ASC`
    )
    .all(platform, category, snapshotDate) as Array<{
    id: number;
    platform: AllTimePlatform;
    category: AllTimeCategory;
    snapshot_date: string;
    rank: number;
    previous_rank: number | null;
    peak_rank: number;
    first_entry_date: string;
    entity_key: string;
    title: string;
    artist: string;
    artwork_url: string | null;
    total_streams: number;
    streams_delta: number | null;
    breakdown_json: string;
  }>;

  const idArtMap = new Map<string, string>();
  const titleArtMap = new Map<string, string>();
  if (category !== "artists" && rows.some((r) => !r.artwork_url)) {
    try {
      const songArts = db
        .prepare(
          "SELECT spotify_track_id, LOWER(TRIM(title)) AS norm_title, artwork_url FROM songs WHERE artwork_url IS NOT NULL AND artwork_url != ''"
        )
        .all() as Array<{
        spotify_track_id: string | null;
        norm_title: string | null;
        artwork_url: string;
      }>;
      for (const s of songArts) {
        if (s.spotify_track_id) idArtMap.set(s.spotify_track_id, s.artwork_url);
        if (s.norm_title && !titleArtMap.has(s.norm_title)) {
          titleArtMap.set(s.norm_title, s.artwork_url);
        }
      }

      const cacheArts = db
        .prepare(
          "SELECT entity_id, LOWER(TRIM(title)) AS norm_title, artwork_url FROM spotify_catalog_cache WHERE artwork_url IS NOT NULL AND artwork_url != ''"
        )
        .all() as Array<{
        entity_id: string | null;
        norm_title: string | null;
        artwork_url: string;
      }>;
      for (const c of cacheArts) {
        if (c.entity_id && !idArtMap.has(c.entity_id)) idArtMap.set(c.entity_id, c.artwork_url);
        if (c.norm_title && !titleArtMap.has(c.norm_title)) {
          titleArtMap.set(c.norm_title, c.artwork_url);
        }
      }

      const chartArts = db
        .prepare(
          "SELECT LOWER(TRIM(display_title)) AS norm_title, artwork_url FROM chart_entries WHERE artwork_url IS NOT NULL AND artwork_url != ''"
        )
        .all() as Array<{ norm_title: string | null; artwork_url: string }>;
      for (const ce of chartArts) {
        if (ce.norm_title && !titleArtMap.has(ce.norm_title)) {
          titleArtMap.set(ce.norm_title, ce.artwork_url);
        }
      }
    } catch {
      // ignore fallback lookup errors
    }
  }

  return {
    platform,
    category,
    snapshotDate,
    hasPriorSnapshot: (priorCountRow?.cnt ?? 0) > 0,
    entries: rows.map((r) => {
      let breakdown: Record<string, number> = {};
      try {
        breakdown = JSON.parse(r.breakdown_json || "{}");
      } catch {
        breakdown = {};
      }
      let artworkUrl = r.artwork_url;
      if (!artworkUrl && category !== "artists") {
        const keyParts = r.entity_key.split("::");
        const extId = keyParts[keyParts.length - 1];
        const normTitle = r.title.trim().toLowerCase();
        artworkUrl =
          (extId ? idArtMap.get(extId) : undefined) ??
          titleArtMap.get(normTitle) ??
          null;
      }
      return {
        id: r.id,
        platform: r.platform,
        category: r.category,
        snapshotDate: r.snapshot_date,
        rank: r.rank,
        previousRank: r.previous_rank,
        peakRank: r.peak_rank,
        firstEntryDate: r.first_entry_date,
        entityKey: r.entity_key,
        title: r.title,
        artist: r.artist,
        artworkUrl,
        totalStreams: r.total_streams,
        streamsDelta: r.streams_delta,
        breakdown,
      };
    }),
  };
}

const ENTITY_TYPE_MAP: Record<AllTimeCategory, "song" | "album" | "artist"> = {
  songs: "song",
  albums: "album",
  artists: "artist",
};

const METRIC_TYPE_MAP: Record<AllTimePlatform, string> = {
  all_dsp: "combined_verified_streams",
  spotify: "spotify_streams",
  audiomack: "audiomack_plays",
  youtube: "youtube_views",
  boomplay: "boomplay_plays",
};

export async function persistAllTimeSnapshotsToSupabase(snapshotDate: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;

  const platforms: AllTimePlatform[] = ["youtube", "audiomack", "spotify", "boomplay", "all_dsp"];
  const categories: AllTimeCategory[] = ["songs", "albums", "artists"];

  for (const platform of platforms) {
    for (const category of categories) {
      const chart = getAllTimeChart(platform, category);
      if (chart.entries.length === 0) continue;

      try {
        const { data: snapRow, error: snapErr } = await sb
          .from("lifetime_chart_snapshots")
          .upsert(
            {
              platform,
              category,
              scope: "tanzanian",
              snapshot_date: snapshotDate,
              publication_status: "published",
              entry_count: chart.entries.length,
              has_prior_snapshot: chart.hasPriorSnapshot,
            },
            { onConflict: "platform,category,scope,snapshot_date" }
          )
          .select("id")
          .single();

        if (snapErr || !snapRow?.id) continue;
        const snapshotId = snapRow.id as number;

        await sb.from("lifetime_chart_entries").delete().eq("snapshot_id", snapshotId);

        const payload = chart.entries.map((e) => {
          let movementStatus: "new" | "re-entry" | "up" | "down" | "same" = "same";
          if (!chart.hasPriorSnapshot) {
            movementStatus = "same";
          } else if (e.previousRank != null) {
            if (e.rank < e.previousRank) movementStatus = "up";
            else if (e.rank > e.previousRank) movementStatus = "down";
            else movementStatus = "same";
          } else if (e.firstEntryDate && e.firstEntryDate < snapshotDate) {
            movementStatus = "re-entry";
          } else {
            movementStatus = "new";
          }
          return {
            snapshot_id: snapshotId,
            rank: e.rank,
            previous_rank: e.previousRank,
            peak_rank: e.peakRank,
            weeks_on_chart: 1,
            movement_status: movementStatus,
            entity_type: ENTITY_TYPE_MAP[category],
            entity_key: e.entityKey,
            title: e.title,
            artist: e.artist,
            artwork_url: e.artworkUrl,
            metric_type: METRIC_TYPE_MAP[platform],
            lifetime_metric_total: Math.round(e.totalStreams),
            weekly_metric_increment: e.streamsDelta != null ? Math.round(e.streamsDelta) : null,
            platform_breakdown: e.breakdown ?? {},
            first_observed_date: e.firstEntryDate || snapshotDate,
            first_chart_appearance: e.firstEntryDate || snapshotDate,
          };
        });

        await sb.from("lifetime_chart_entries").insert(payload);
      } catch {
        // Non-fatal: keep SQLite copy intact
      }
    }
  }
}

export async function getAllTimeChartAsync(
  platform: AllTimePlatform,
  category: AllTimeCategory
): Promise<AllTimeChartResult> {
  const local = getAllTimeChart(platform, category);
  const localArtByKey = new Map<string, string>();
  const localArtByTitle = new Map<string, string>();
  for (const le of local.entries) {
    if (le.artworkUrl) {
      localArtByKey.set(le.entityKey, le.artworkUrl);
      localArtByTitle.set(le.title.trim().toLowerCase(), le.artworkUrl);
    }
  }

  let result: AllTimeChartResult = local;
  const sb = getSupabaseAdmin();
  if (sb) {
    try {
      const { data: snap } = await sb
        .from("lifetime_chart_snapshots")
        .select("id, snapshot_date, has_prior_snapshot")
        .eq("platform", platform)
        .eq("category", category)
        .eq("scope", "tanzanian")
        .eq("publication_status", "published")
        .order("snapshot_date", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (snap?.id) {
        const { data: rows } = await sb
          .from("lifetime_chart_entries")
          .select("*")
          .eq("snapshot_id", snap.id)
          .order("rank", { ascending: true });

        if (
          Array.isArray(rows) &&
          rows.length > 0 &&
          (local.entries.length === 0 ||
            (String(snap.snapshot_date) >= local.snapshotDate &&
              rows.length >= local.entries.length))
        ) {
          result = {
            platform,
            category,
            snapshotDate: String(snap.snapshot_date),
            hasPriorSnapshot: Boolean(snap.has_prior_snapshot),
            entries: rows.map((r) => {
              const ek = String(r.entity_key);
              const ttl = String(r.title);
              const art =
                (r.artwork_url as string | null) ||
                localArtByKey.get(ek) ||
                localArtByTitle.get(ttl.trim().toLowerCase()) ||
                null;
              return {
                id: Number(r.id),
                platform,
                category,
                snapshotDate: String(snap.snapshot_date),
                rank: Number(r.rank),
                previousRank: r.previous_rank != null ? Number(r.previous_rank) : null,
                peakRank: Number(r.peak_rank ?? r.rank),
                firstEntryDate: String(r.first_chart_appearance ?? snap.snapshot_date),
                entityKey: ek,
                title: ttl,
                artist: String(r.artist),
                artworkUrl: art,
                totalStreams: Number(r.lifetime_metric_total ?? 0),
                streamsDelta: r.weekly_metric_increment != null ? Number(r.weekly_metric_increment) : null,
                breakdown: (r.platform_breakdown as Record<string, number>) ?? {},
              };
            }),
          };
        }
      }
    } catch {
      // Fall through to SQLite
    }
  }

  // Final public Spotify oEmbed fallback for any Spotify song/album still missing cover art
  if (platform === "spotify" && category !== "artists") {
    const missing = result.entries
      .slice(0, 50)
      .filter((e) => !e.artworkUrl && e.entityKey.startsWith(`spotify::${category}::`));
    if (missing.length > 0) {
      const oembedType = category === "albums" ? "album" : "track";
      await Promise.all(
        missing.map(async (entry) => {
          const spotifyId = entry.entityKey.split("::").pop();
          if (!spotifyId) return;
          try {
            const res = await fetch(
              `https://open.spotify.com/oembed?url=https://open.spotify.com/${oembedType}/${encodeURIComponent(spotifyId)}`,
              { signal: AbortSignal.timeout(3500), next: { revalidate: 86400 } }
            );
            if (!res.ok) return;
            const data = (await res.json()) as { thumbnail_url?: string };
            if (data.thumbnail_url) {
              entry.artworkUrl = data.thumbnail_url;
            }
          } catch {
            // ignore timeout
          }
        })
      );
    }
  }

  return result;
}
