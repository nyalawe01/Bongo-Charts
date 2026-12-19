import { getDb } from "./db";
import { fetchAudiomackArtistProfile } from "./connectors/audiomack";
import { normalizeArtistName, normalizeTitle } from "./normalize";

export type AllTimePlatform = "all_dsp" | "spotify" | "audiomack" | "youtube";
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
  "marioo",
  "mbosso",
  "rayvanny",
  "alikiba",
  "nandy",
  "ibraah",
  "itsdvoice",
  "jux",
  "jaymelody",
];

export async function syncAllTimeCharts(): Promise<{
  snapshotDate: string;
  counts: Record<string, number>;
}> {
  const db = ensureAllTimeTable();
  const snapshotDate = new Date().toISOString().slice(0, 10);
  const counts: Record<string, number> = {};

  // 1. YOUTUBE ALL-TIME (from verified TZ observations & YouTube snapshots)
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

  const ytSongs = ytSongRows.map((r) => ({
    entityKey: `song::${normalizeArtistName(r.artist_credit)}::${normalizeTitle(r.title)}`,
    title: r.title,
    artist: r.artist_credit,
    artworkUrl: r.artwork_url,
    totalStreams: Number(r.max_views) || 0,
    breakdown: { youtube: Number(r.max_views) || 0 },
  }));
  saveAllTimeSnapshot("youtube", "songs", snapshotDate, ytSongs, 50);
  counts["youtube_songs"] = Math.min(50, ytSongs.length);

  // YouTube Artists All-Time (sum of verified song views per artist)
  const ytArtistMap = new Map<
    string,
    { title: string; artworkUrl: string | null; totalStreams: number }
  >();
  for (const s of ytSongs) {
    const primary = s.artist.split(/\s+(?:feat\.|ft\.|x|&|,)\s+/i)[0].trim();
    const key = `artist::${normalizeArtistName(primary)}`;
    const prev = ytArtistMap.get(key);
    if (prev) {
      prev.totalStreams += s.totalStreams;
      if (!prev.artworkUrl && s.artworkUrl) prev.artworkUrl = s.artworkUrl;
    } else {
      ytArtistMap.set(key, {
        title: primary,
        artworkUrl: s.artworkUrl,
        totalStreams: s.totalStreams,
      });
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

  for (const slug of Array.from(slugSet).slice(0, 20)) {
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

  // 3. ALL-DSP ALL-TIME (combine verified Spotify + YouTube + Audiomack totals)
  const combinedSongs = new Map<
    string,
    {
      title: string;
      artist: string;
      artworkUrl: string | null;
      totalStreams: number;
      breakdown: Record<string, number>;
    }
  >();

  for (const s of [...ytSongs, ...amSongs]) {
    const prev = combinedSongs.get(s.entityKey);
    if (prev) {
      prev.totalStreams += s.totalStreams;
      prev.breakdown = { ...prev.breakdown, ...s.breakdown };
      if (!prev.artworkUrl && s.artworkUrl) prev.artworkUrl = s.artworkUrl;
    } else {
      combinedSongs.set(s.entityKey, { ...s, breakdown: { ...s.breakdown } });
    }
  }

  const combinedArtists = new Map<
    string,
    {
      title: string;
      artist: string;
      artworkUrl: string | null;
      totalStreams: number;
      breakdown: Record<string, number>;
    }
  >();
  for (const a of [...ytArtists, ...amArtists]) {
    const prev = combinedArtists.get(a.entityKey);
    if (prev) {
      prev.totalStreams += a.totalStreams;
      prev.breakdown = { ...prev.breakdown, ...a.breakdown };
      if (!prev.artworkUrl && a.artworkUrl) prev.artworkUrl = a.artworkUrl;
    } else {
      combinedArtists.set(a.entityKey, { ...a, breakdown: { ...a.breakdown } });
    }
  }

  saveAllTimeSnapshot(
    "all_dsp",
    "songs",
    snapshotDate,
    Array.from(combinedSongs.entries()).map(([entityKey, v]) => ({ entityKey, ...v })),
    50
  );
  saveAllTimeSnapshot("all_dsp", "albums", snapshotDate, amAlbums, 50);
  saveAllTimeSnapshot(
    "all_dsp",
    "artists",
    snapshotDate,
    Array.from(combinedArtists.entries()).map(([entityKey, v]) => ({ entityKey, ...v })),
    25
  );
  counts["all_dsp_songs"] = Math.min(50, combinedSongs.size);
  counts["all_dsp_albums"] = Math.min(50, amAlbums.length);
  counts["all_dsp_artists"] = Math.min(25, combinedArtists.size);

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
        artworkUrl: r.artwork_url,
        totalStreams: r.total_streams,
        streamsDelta: r.streams_delta,
        breakdown,
      };
    }),
  };
}
