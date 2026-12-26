import { getDb } from "./db";
import { normalizeAlbumTitle, normalizeArtistName, normalizeTitle } from "./normalize";
import {
  fetchAudiomackArtistCatalogV1,
  type AudiomackFullArtistCatalog,
} from "./connectors/audiomack";

/**
 * Verified canonical Tanzanian Audiomack slugs used alongside dynamic slugs
 * discovered daily from `dsp_observations` (official audiomack.com/top/artists TZ)
 * and admin-curated `audiomack_tracked_artists`.
 */
export const VERIFIED_TZ_AUDIOMACK_SLUGS = [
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
  "djmushizo",
  "heistawa",
  "sonmrfashion05",
  "babalevoba",
];

function ensureAllTimeTable() {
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

function saveAudiomackAllTime(
  category: "songs" | "albums" | "artists",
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
       WHERE platform = 'audiomack' AND category = ? AND snapshot_date < ?`
    )
    .get(category, snapshotDate) as { d: string | null } | undefined;
  const priorDate = priorDateRow?.d ?? null;

  const priorMap = new Map<string, { rank: number; streams: number }>();
  if (priorDate) {
    const priorRows = db
      .prepare(
        `SELECT entity_key, rank, total_streams FROM all_time_entries
         WHERE platform = 'audiomack' AND category = ? AND snapshot_date = ?`
      )
      .all(category, priorDate) as Array<{
      entity_key: string;
      rank: number;
      total_streams: number;
    }>;
    for (const r of priorRows) {
      priorMap.set(r.entity_key, { rank: r.rank, streams: r.total_streams });
    }
  }

  const peakMap = new Map<string, { peak: number; firstDate: string }>();
  const histRows = db
    .prepare(
      `SELECT entity_key, MIN(rank) AS peak_rank, MIN(snapshot_date) AS first_date
       FROM all_time_entries
       WHERE platform = 'audiomack' AND category = ? AND snapshot_date < ?
       GROUP BY entity_key`
    )
    .all(category, snapshotDate) as Array<{
    entity_key: string;
    peak_rank: number;
    first_date: string;
  }>;
  for (const h of histRows) {
    peakMap.set(h.entity_key, { peak: h.peak_rank, firstDate: h.first_date });
  }

  const sorted = [...items]
    .filter((i) => i.totalStreams > 0)
    .sort((a, b) => b.totalStreams - a.totalStreams)
    .slice(0, cap);

  db.prepare(
    `DELETE FROM all_time_entries WHERE platform = 'audiomack' AND category = ? AND snapshot_date = ?`
  ).run(category, snapshotDate);

  const ins = db.prepare(`
    INSERT INTO all_time_entries (
      platform, category, snapshot_date, rank, previous_rank, peak_rank,
      first_entry_date, entity_key, title, artist, artwork_url,
      total_streams, streams_delta, breakdown_json
    ) VALUES ('audiomack', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  sorted.forEach((item, idx) => {
    const rank = idx + 1;
    const prev = priorMap.get(item.entityKey);
    const hist = peakMap.get(item.entityKey);
    const peakRank = hist ? Math.min(hist.peak, rank) : rank;
    const firstDate = hist ? hist.firstDate : snapshotDate;
    const delta = prev ? item.totalStreams - prev.streams : null;

    ins.run(
      category,
      snapshotDate,
      rank,
      prev?.rank ?? null,
      peakRank,
      firstDate,
      item.entityKey,
      item.title,
      item.artist,
      item.artworkUrl,
      item.totalStreams,
      delta,
      JSON.stringify(item.breakdown)
    );
  });

  return sorted.length;
}

function recordPerformanceSnapshot(
  db: ReturnType<typeof getDb>,
  params: {
    entityType: "song" | "album" | "artist";
    entityKey: string;
    title: string;
    artist: string;
    metricType: string;
    metricValue: number;
    measurementDate: string;
    sourceUrl: string | null;
    ingestedAt: string;
  }
) {
  const prevDaily = db
    .prepare(
      `SELECT metric_value FROM performance_snapshots
       WHERE dsp = 'audiomack' AND entity_type = ? AND entity_key = ?
         AND metric_type = ? AND period_type = 'daily' AND measurement_date < ?
       ORDER BY measurement_date DESC LIMIT 1`
    )
    .get(
      params.entityType,
      params.entityKey,
      params.metricType,
      params.measurementDate
    ) as { metric_value: number | null } | undefined;

  const prevVal = prevDaily?.metric_value ?? null;
  const deltaDaily =
    prevVal !== null ? Math.max(0, params.metricValue - prevVal) : null;

  db.prepare(
    `INSERT OR REPLACE INTO performance_snapshots (
       dsp, entity_type, entity_key, title, artist, metric_type, metric_unit,
       metric_value, previous_value, metric_delta, period_type, measurement_date,
       verification_status, source_url, ingested_at
     ) VALUES ('audiomack', ?, ?, ?, ?, ?, 'plays', ?, ?, ?, 'daily', ?, 'verified', ?, ?)`
  ).run(
    params.entityType,
    params.entityKey,
    params.title,
    params.artist,
    params.metricType,
    params.metricValue,
    prevVal,
    deltaDaily,
    params.measurementDate,
    params.sourceUrl,
    params.ingestedAt
  );

  // Also maintain a weekly delta snapshot against the closest reading >= 6 days ago
  const weekCutoff = new Date(
    new Date(`${params.measurementDate}T12:00:00Z`).getTime() - 6 * 86400 * 1000
  )
    .toISOString()
    .slice(0, 10);
  const prevWeekly = db
    .prepare(
      `SELECT metric_value FROM performance_snapshots
       WHERE dsp = 'audiomack' AND entity_type = ? AND entity_key = ?
         AND metric_type = ? AND period_type = 'daily' AND measurement_date <= ?
       ORDER BY measurement_date DESC LIMIT 1`
    )
    .get(
      params.entityType,
      params.entityKey,
      params.metricType,
      weekCutoff
    ) as { metric_value: number | null } | undefined;

  if (prevWeekly && prevWeekly.metric_value !== null) {
    const weeklyDelta = Math.max(0, params.metricValue - prevWeekly.metric_value);
    db.prepare(
      `INSERT OR REPLACE INTO performance_snapshots (
         dsp, entity_type, entity_key, title, artist, metric_type, metric_unit,
         metric_value, previous_value, metric_delta, period_type, measurement_date,
         verification_status, source_url, ingested_at
       ) VALUES ('audiomack', ?, ?, ?, ?, ?, 'plays', ?, ?, ?, 'weekly', ?, 'verified', ?, ?)`
    ).run(
      params.entityType,
      params.entityKey,
      params.title,
      params.artist,
      params.metricType,
      params.metricValue,
      prevWeekly.metric_value,
      weeklyDelta,
      params.measurementDate,
      params.sourceUrl,
      params.ingestedAt
    );
  }
}

export async function syncAudiomackAllTimeAndSnapshots(opts?: {
  maxArtists?: number;
}): Promise<{
  artistsSynced: number;
  allTimeSongs: number;
  allTimeAlbums: number;
  allTimeArtists: number;
  snapshotsRecorded: number;
}> {
  const db = getDb();
  const maxArtists = opts?.maxArtists ?? 40;
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  // 1. Build verified Tanzanian artist slug list dynamically
  const slugSet = new Set<string>(VERIFIED_TZ_AUDIOMACK_SLUGS);

  const tzArtistRows = db
    .prepare("SELECT name, normalized_name FROM artists WHERE is_tanzanian = 1")
    .all() as Array<{ name: string; normalized_name: string }>;
  const tzNormSet = new Set(tzArtistRows.map((a) => a.normalized_name));
  const knownArtistNames = tzArtistRows.map((a) => a.name);

  try {
    const chartArtistSlugs = db
      .prepare(
        `SELECT DISTINCT raw_artist, external_url
         FROM dsp_observations
         WHERE dsp = 'audiomack' AND chart_kind = 'artists'
           AND observed_date = (SELECT MAX(observed_date) FROM dsp_observations WHERE dsp = 'audiomack' AND chart_kind = 'artists')`
      )
      .all() as Array<{ raw_artist: string; external_url: string | null }>;
    for (const row of chartArtistSlugs) {
      if (!tzNormSet.has(normalizeArtistName(row.raw_artist))) continue;
      const m = (row.external_url || "").match(/audiomack\.com\/([a-zA-Z0-9._-]+)/i);
      if (m?.[1]) slugSet.add(m[1].toLowerCase());
    }
  } catch {
    // ignore if table empty
  }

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
      .prepare("SELECT slug FROM audiomack_tracked_artists")
      .all() as Array<{ slug: string }>;
    for (const t of tracked) slugSet.add(t.slug.toLowerCase());
  } catch {
    // ignore
  }

  const slugs = Array.from(slugSet).slice(0, maxArtists);
  const catalogs: AudiomackFullArtistCatalog[] = [];

  // 2. Fetch full catalogs with gentle concurrency (3 at a time)
  const batchSize = 3;
  for (let i = 0; i < slugs.length; i += batchSize) {
    const batch = slugs.slice(i, i + batchSize);
    const settled = await Promise.allSettled(
      batch.map((slug) =>
        fetchAudiomackArtistCatalogV1(slug, {
          maxUploadPages: 4,
          includeFeatured: true,
          knownArtistNames,
        })
      )
    );
    for (const res of settled) {
      if (res.status === "fulfilled") catalogs.push(res.value);
    }
  }

  const songMap = new Map<
    string,
    { title: string; artist: string; artworkUrl: string | null; totalStreams: number; sourceUrl: string | null }
  >();
  const albumMap = new Map<
    string,
    { title: string; artist: string; artworkUrl: string | null; totalStreams: number; sourceUrl: string | null }
  >();
  const artistMap = new Map<
    string,
    {
      title: string;
      artworkUrl: string | null;
      totalStreams: number;
      accountPlays: number;
      featuredPlays: number;
      albumPlays: number;
      sourceUrl: string;
    }
  >();

  let snapshotsRecorded = 0;

  for (const cat of catalogs) {
    // Songs: solo, lead, AND featured (deduplicated by track id — remixes stay distinct!)
    for (const song of cat.songs) {
      const plays = song.plays ?? 0;
      if (plays <= 0) continue;
      const artistCredit = song.featuring
        ? `${song.artist} feat. ${song.featuring}`
        : song.artist;
      const key = `audiomack::song::${song.id}`;
      const prev = songMap.get(key);
      if (!prev || plays > prev.totalStreams) {
        songMap.set(key, {
          title: song.title,
          artist: artistCredit,
          artworkUrl: song.artworkUrl,
          totalStreams: plays,
          sourceUrl: song.urlSlug
            ? `https://audiomack.com/song/${song.urlSlug}`
            : cat.profileUrl,
        });
      }
    }

    // Albums: ONLY albums owned directly by this Tanzanian artist (Standard vs Deluxe stay distinct by id!)
    for (const alb of cat.albums) {
      const plays = alb.plays ?? 0;
      if (plays <= 0) continue;
      const key = `audiomack::album::${normalizeArtistName(alb.artist)}::${normalizeAlbumTitle(alb.title)}`;
      const prev = albumMap.get(key);
      if (!prev || plays > prev.totalStreams) {
        albumMap.set(key, {
          title: alb.title,
          artist: alb.artist,
          artworkUrl: alb.artworkUrl,
          totalStreams: plays,
          sourceUrl: alb.urlSlug
            ? `https://audiomack.com/album/${alb.urlSlug}`
            : cat.profileUrl,
        });
      }
    }

    // Artist overall total: solo + lead (accountPlays) + verified featured songs (no double counting!)
    if (cat.overallSongPlays > 0) {
      const normName = normalizeArtistName(cat.name) || normalizeTitle(cat.name);
      const aKey = `audiomack::artist::${normName}`;
      const prevA = artistMap.get(aKey);
      if (!prevA || cat.overallSongPlays > prevA.totalStreams) {
        artistMap.set(aKey, {
          title: cat.name,
          artworkUrl: cat.avatarUrl,
          totalStreams: cat.overallSongPlays,
          accountPlays: cat.accountPlays,
          featuredPlays: cat.featuredSongPlays,
          albumPlays: cat.albumPlaysTotal,
          sourceUrl: cat.profileUrl,
        });
      }

      // Persist artist-level daily + weekly delta snapshots (admin-only intelligence)
      for (const [metricType, val] of [
        ["audiomack_overall_plays", cat.overallSongPlays],
        ["audiomack_account_plays", cat.accountPlays],
        ["audiomack_featured_plays", cat.featuredSongPlays],
        ["audiomack_album_plays", cat.albumPlaysTotal],
      ] as const) {
        if (val <= 0 && metricType !== "audiomack_featured_plays") continue;
        recordPerformanceSnapshot(db, {
          entityType: "artist",
          entityKey: aKey,
          title: cat.name,
          artist: cat.name,
          metricType,
          metricValue: val,
          measurementDate: today,
          sourceUrl: cat.profileUrl,
          ingestedAt: now,
        });
        snapshotsRecorded++;
      }
    }
  }

  // Persist song & album daily/weekly delta snapshots (top 120 songs + top 80 albums to keep DB compact)
  const topSongsForSnap = Array.from(songMap.entries())
    .sort((a, b) => b[1].totalStreams - a[1].totalStreams)
    .slice(0, 120);
  for (const [entityKey, s] of topSongsForSnap) {
    recordPerformanceSnapshot(db, {
      entityType: "song",
      entityKey,
      title: s.title,
      artist: s.artist,
      metricType: "audiomack_plays",
      metricValue: s.totalStreams,
      measurementDate: today,
      sourceUrl: s.sourceUrl,
      ingestedAt: now,
    });
    snapshotsRecorded++;
  }

  const topAlbumsForSnap = Array.from(albumMap.entries())
    .sort((a, b) => b[1].totalStreams - a[1].totalStreams)
    .slice(0, 80);
  for (const [entityKey, alb] of topAlbumsForSnap) {
    recordPerformanceSnapshot(db, {
      entityType: "album",
      entityKey,
      title: alb.title,
      artist: alb.artist,
      metricType: "audiomack_plays",
      metricValue: alb.totalStreams,
      measurementDate: today,
      sourceUrl: alb.sourceUrl,
      ingestedAt: now,
    });
    snapshotsRecorded++;
  }

  // Also record today's live Top 100 songs chart plays so brand-new rising tracks get day-1 deltas!
  const chartSongObs = db
    .prepare(
      `SELECT external_key, raw_title, raw_artist, metric_value, external_url
       FROM dsp_observations
       WHERE dsp = 'audiomack' AND chart_kind = 'songs'
         AND observed_date = ? AND metric_value IS NOT NULL AND metric_value > 0`
    )
    .all(today) as Array<{
    external_key: string;
    raw_title: string;
    raw_artist: string;
    metric_value: number;
    external_url: string | null;
  }>;
  for (const row of chartSongObs) {
    const id = row.external_key.split("::").pop() || row.external_key;
    const entityKey = `audiomack::song::${id}`;
    if (topSongsForSnap.some(([k]) => k === entityKey)) continue;
    recordPerformanceSnapshot(db, {
      entityType: "song",
      entityKey,
      title: row.raw_title,
      artist: row.raw_artist,
      metricType: "audiomack_plays",
      metricValue: row.metric_value,
      measurementDate: today,
      sourceUrl: row.external_url,
      ingestedAt: now,
    });
    snapshotsRecorded++;
  }

  // 3. Save All-Time Audiomack snapshots (raw counts remain strictly private/admin-only!)
  const allTimeSongs = saveAudiomackAllTime(
    "songs",
    today,
    Array.from(songMap.entries()).map(([entityKey, v]) => ({
      entityKey,
      title: v.title,
      artist: v.artist,
      artworkUrl: v.artworkUrl,
      totalStreams: v.totalStreams,
      breakdown: { audiomack: v.totalStreams },
    })),
    50
  );

  const allTimeAlbums = saveAudiomackAllTime(
    "albums",
    today,
    Array.from(albumMap.entries()).map(([entityKey, v]) => ({
      entityKey,
      title: v.title,
      artist: v.artist,
      artworkUrl: v.artworkUrl,
      totalStreams: v.totalStreams,
      breakdown: { audiomack: v.totalStreams },
    })),
    50
  );

  const allTimeArtists = saveAudiomackAllTime(
    "artists",
    today,
    Array.from(artistMap.entries()).map(([entityKey, v]) => ({
      entityKey,
      title: v.title,
      artist: "Tanzania",
      artworkUrl: v.artworkUrl,
      totalStreams: v.totalStreams,
      breakdown: {
        audiomack: v.totalStreams,
        accountPlays: v.accountPlays,
        featuredPlays: v.featuredPlays,
        albumPlays: v.albumPlays,
      },
    })),
    25
  );

  return {
    artistsSynced: catalogs.length,
    allTimeSongs,
    allTimeAlbums,
    allTimeArtists,
    snapshotsRecorded,
  };
}
