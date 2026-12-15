import { DatabaseSync } from "node:sqlite";
import { getDb } from "./db";
import {
  extractArtistsFromCredit,
  getTrackingWeekEndingThursday,
  normalizeArtistName,
  normalizeTitle,
  slugify,
  stripTitleNoise,
  tokenSimilarity,
} from "./normalize";
import { fetchAllKworbTanzaniaCharts } from "./connectors/kworb";
import {
  AppleRssItem,
  fetchAppleTanzaniaRss,
  searchItunesTanzania,
} from "./connectors/apple";
import {
  fetchSpotifyArtistCatalog,
  hasSpotifyCredentials,
} from "./connectors/spotify";
import {
  fetchYouTubeTanzaniaMostPopular,
  hasYouTubeApiKey,
} from "./connectors/youtube";

interface ArtistRow {
  id: string;
  name: string;
  normalized_name: string;
  is_tanzanian: number;
  apple_artist_id: string | null;
  spotify_id: string | null;
  image_url: string | null;
  spotify_popularity: number | null;
}

interface SongRow {
  id: string;
  title: string;
  normalized_title: string;
  primary_artist_id: string;
  album_id: string | null;
  artist_credit: string;
  featured_artist_names: string;
  is_tanzanian: number;
  apple_track_id: string | null;
  spotify_track_id: string | null;
  artwork_url: string | null;
  spotify_popularity: number | null;
}

interface AlbumRow {
  id: string;
  title: string;
  normalized_title: string;
  primary_artist_id: string;
  artist_credit: string;
  is_tanzanian: number;
  apple_collection_id: string | null;
  spotify_album_id: string | null;
  artwork_url: string | null;
  spotify_popularity: number | null;
}

const SWAHILI_HINT_WORDS = new Set([
  "wewe",
  "mimi",
  "sawa",
  "siko",
  "mvua",
  "baraka",
  "mbinguni",
  "itakuwaje",
  "itakuaje",
  "bwana",
  "upande",
  "wangu",
  "kucheza",
  "unajua",
  "nikumbuke",
  "mapenzi",
  "upendo",
  "moyo",
  "kwetu",
  "nyumbani",
  "asante",
  "pole",
  "sikukuu",
  "makofi",
  "usela",
  "hapo",
  "kwaya",
  "choir",
  "injili",
  "yesu",
  "mungu",
  "neema",
  "utukufu",
  "furaha",
  "machozi",
  "acheze",
  "nakupenda",
  "nenda",
  "rudi",
  "bado",
  "pekee",
  "wimbo",
  "nawe",
  "kwako",
]);

function inferSwahiliOrTzHint(artistName: string, title: string): boolean {
  const combined = `${artistName} ${title}`.toLowerCase();
  const tokens = combined.split(/[^a-z0-9]+/).filter(Boolean);
  for (const t of tokens) {
    if (SWAHILI_HINT_WORDS.has(t)) return true;
  }
  if (/\bkwaya\b|\bchoir\b.*\btz\b|\bgospel\b.*\btz\b/i.test(combined)) {
    return true;
  }
  return false;
}

function findOrCreateArtist(
  db: DatabaseSync,
  rawName: string,
  opts: {
    appleArtistId?: string | null;
    artworkUrl?: string | null;
    hintTanzanian?: boolean;
  } = {}
): ArtistRow {
  const cleanName = rawName.trim() || "Unknown Artist";
  const norm = normalizeArtistName(cleanName) || "unknown artist";
  const now = new Date().toISOString();

  if (opts.appleArtistId) {
    const byApple = db
      .prepare("SELECT * FROM artists WHERE apple_artist_id = ? LIMIT 1")
      .get(opts.appleArtistId) as unknown as ArtistRow | undefined;
    if (byApple) return byApple;
  }

  const existing = db
    .prepare("SELECT * FROM artists WHERE normalized_name = ? LIMIT 1")
    .get(norm) as unknown as ArtistRow | undefined;

  if (existing) {
    if (opts.appleArtistId && !existing.apple_artist_id) {
      db.prepare("UPDATE artists SET apple_artist_id = ?, updated_at = ? WHERE id = ?").run(
        opts.appleArtistId,
        now,
        existing.id
      );
      existing.apple_artist_id = opts.appleArtistId;
    }
    if (opts.artworkUrl && !existing.image_url) {
      db.prepare("UPDATE artists SET image_url = ?, updated_at = ? WHERE id = ?").run(
        opts.artworkUrl,
        now,
        existing.id
      );
      existing.image_url = opts.artworkUrl;
    }
    return existing;
  }

  const id = `art_${slugify(cleanName) || "unknown"}_${Math.random().toString(36).slice(2, 6)}`;
  const inferredTz = opts.hintTanzanian ? 1 : 0;
  db.prepare(
    `INSERT INTO artists (
      id, name, normalized_name, is_tanzanian, country_code,
      apple_artist_id, image_url, genres, verified_by_admin, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', 0, ?, ?)`
  ).run(
    id,
    cleanName,
    norm,
    inferredTz,
    inferredTz ? "TZ" : "UNK",
    opts.appleArtistId ?? null,
    opts.artworkUrl ?? null,
    now,
    now
  );

  return db.prepare("SELECT * FROM artists WHERE id = ?").get(id) as unknown as ArtistRow;
}

function resolveSongCandidate(
  db: DatabaseSync,
  rawArtist: string,
  rawTitle: string,
  opts: {
    appleTrackId?: string | null;
    appleArtistId?: string | null;
    artworkUrl?: string | null;
    releaseDate?: string | null;
  } = {}
): { song: SongRow; confidence: number; reason: string } {
  const now = new Date().toISOString();
  const { leadArtist, featuredArtists, allArtists } = extractArtistsFromCredit(
    rawArtist,
    rawTitle
  );
  const cleanTitle = stripTitleNoise(rawTitle) || rawTitle.trim();
  const normTitle = normalizeTitle(cleanTitle) || slugify(rawTitle) || "untitled";

  // 1. Direct Apple Track ID match
  if (opts.appleTrackId) {
    const byAppleId = db
      .prepare("SELECT * FROM songs WHERE apple_track_id = ? LIMIT 1")
      .get(opts.appleTrackId) as unknown as SongRow | undefined;
    if (byAppleId) {
      return {
        song: byAppleId,
        confidence: 0.99,
        reason: "Exact Apple Music TZ trackId match",
      };
    }
  }

  const swahiliHint = inferSwahiliOrTzHint(rawArtist, rawTitle);
  const leadRow = findOrCreateArtist(db, leadArtist, {
    appleArtistId: opts.appleArtistId,
    artworkUrl: opts.artworkUrl,
    hintTanzanian: swahiliHint,
  });

  const featRows = featuredArtists.map((fa) =>
    findOrCreateArtist(db, fa, { hintTanzanian: false })
  );

  const anyTzArtist =
    leadRow.is_tanzanian === 1 || featRows.some((r) => r.is_tanzanian === 1);
  const isTz = anyTzArtist ? 1 : 0;

  // 2. Exact (primary_artist_id, normalized_title)
  const exact = db
    .prepare(
      "SELECT * FROM songs WHERE primary_artist_id = ? AND normalized_title = ? LIMIT 1"
    )
    .get(leadRow.id, normTitle) as unknown as SongRow | undefined;

  if (exact) {
    if (opts.artworkUrl && !exact.artwork_url) {
      db.prepare("UPDATE songs SET artwork_url = ?, updated_at = ? WHERE id = ?").run(
        opts.artworkUrl,
        now,
        exact.id
      );
      exact.artwork_url = opts.artworkUrl;
    }
    if (opts.appleTrackId && !exact.apple_track_id) {
      db.prepare("UPDATE songs SET apple_track_id = ?, updated_at = ? WHERE id = ?").run(
        opts.appleTrackId,
        now,
        exact.id
      );
      exact.apple_track_id = opts.appleTrackId;
    }
    if (isTz === 1 && exact.is_tanzanian === 0) {
      db.prepare("UPDATE songs SET is_tanzanian = 1, updated_at = ? WHERE id = ?").run(
        now,
        exact.id
      );
      exact.is_tanzanian = 1;
    }
    const strippedChanged = cleanTitle.toLowerCase() !== rawTitle.trim().toLowerCase();
    return {
      song: exact,
      confidence: strippedChanged ? 0.91 : 0.97,
      reason: strippedChanged
        ? "Normalized title match (stripped video/feat suffix)"
        : "Exact artist + normalized song title match",
    };
  }

  // 3. Fuzzy cross-artist / featured artist match (e.g. YouTube order differs from Apple/Spotify)
  const allArtistNorms = new Set(allArtists.map(normalizeArtistName));
  const sameTitleCandidates = db
    .prepare("SELECT * FROM songs WHERE normalized_title = ? LIMIT 10")
    .all(normTitle) as unknown as SongRow[];

  for (const cand of sameTitleCandidates) {
    const candArtists = extractArtistsFromCredit(cand.artist_credit, cand.title).allArtists.map(
      normalizeArtistName
    );
    const overlap = candArtists.some((ca) => allArtistNorms.has(ca));
    if (overlap) {
      if (opts.artworkUrl && !cand.artwork_url) {
        db.prepare("UPDATE songs SET artwork_url = ?, updated_at = ? WHERE id = ?").run(
          opts.artworkUrl,
          now,
          cand.id
        );
        cand.artwork_url = opts.artworkUrl;
      }
      return {
        song: cand,
        confidence: 0.89,
        reason: "Shared title + overlapping collaboration artist credit",
      };
    }
  }

  // 4. Token similarity scan within the same primary artist's catalog
  const artistCatalog = db
    .prepare("SELECT * FROM songs WHERE primary_artist_id = ?")
    .all(leadRow.id) as unknown as SongRow[];
  let bestCand: SongRow | null = null;
  let bestSim = 0;
  for (const cand of artistCatalog) {
    const sim = tokenSimilarity(cand.normalized_title, normTitle);
    if (sim > bestSim) {
      bestSim = sim;
      bestCand = cand;
    }
  }
  if (bestCand && bestSim >= 0.86) {
    return {
      song: bestCand,
      confidence: Number((0.75 + bestSim * 0.18).toFixed(2)),
      reason: `Fuzzy artist catalog match (${Math.round(bestSim * 100)}% title similarity)`,
    };
  }

  // 5. Create new canonical song entry
  const songId = `sng_${slugify(leadRow.name)}_${slugify(cleanTitle)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  const creditDisplay =
    featuredArtists.length > 0
      ? `${leadRow.name} feat. ${featuredArtists.join(", ")}`
      : leadRow.name;

  db.prepare(
    `INSERT INTO songs (
      id, title, normalized_title, primary_artist_id, artist_credit,
      featured_artist_names, is_tanzanian, apple_track_id, release_date,
      artwork_url, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    songId,
    cleanTitle,
    normTitle,
    leadRow.id,
    creditDisplay,
    JSON.stringify(featuredArtists),
    isTz,
    opts.appleTrackId ?? null,
    opts.releaseDate ?? null,
    opts.artworkUrl ?? null,
    now,
    now
  );

  const created = db
    .prepare("SELECT * FROM songs WHERE id = ?")
    .get(songId) as unknown as SongRow;

  return {
    song: created,
    confidence: opts.appleTrackId ? 0.96 : 0.84,
    reason: opts.appleTrackId
      ? "Seeded canonical track from Apple Music TZ feed"
      : "Created canonical track from DSP chart entry (awaiting admin verification)",
  };
}

function resolveAlbumCandidate(
  db: DatabaseSync,
  rawArtist: string,
  rawTitle: string,
  opts: {
    appleCollectionId?: string | null;
    appleArtistId?: string | null;
    artworkUrl?: string | null;
    releaseDate?: string | null;
  } = {}
): { album: AlbumRow; confidence: number; reason: string } {
  const now = new Date().toISOString();
  const { leadArtist, featuredArtists } = extractArtistsFromCredit(rawArtist, rawTitle);
  const cleanTitle = stripTitleNoise(rawTitle) || rawTitle.trim();
  const normTitle = normalizeTitle(cleanTitle) || slugify(rawTitle) || "untitled";

  if (opts.appleCollectionId) {
    const byApple = db
      .prepare("SELECT * FROM albums WHERE apple_collection_id = ? LIMIT 1")
      .get(opts.appleCollectionId) as unknown as AlbumRow | undefined;
    if (byApple) {
      return {
        album: byApple,
        confidence: 0.99,
        reason: "Exact Apple Music TZ collectionId match",
      };
    }
  }

  const swahiliHint = inferSwahiliOrTzHint(rawArtist, rawTitle);
  const leadRow = findOrCreateArtist(db, leadArtist, {
    appleArtistId: opts.appleArtistId,
    artworkUrl: opts.artworkUrl,
    hintTanzanian: swahiliHint,
  });
  const featRows = featuredArtists.map((fa) =>
    findOrCreateArtist(db, fa, { hintTanzanian: false })
  );
  const isTz =
    leadRow.is_tanzanian === 1 || featRows.some((r) => r.is_tanzanian === 1) ? 1 : 0;

  const exact = db
    .prepare(
      "SELECT * FROM albums WHERE primary_artist_id = ? AND normalized_title = ? LIMIT 1"
    )
    .get(leadRow.id, normTitle) as unknown as AlbumRow | undefined;

  if (exact) {
    if (opts.artworkUrl && !exact.artwork_url) {
      db.prepare("UPDATE albums SET artwork_url = ?, updated_at = ? WHERE id = ?").run(
        opts.artworkUrl,
        now,
        exact.id
      );
      exact.artwork_url = opts.artworkUrl;
    }
    if (opts.appleCollectionId && !exact.apple_collection_id) {
      db.prepare(
        "UPDATE albums SET apple_collection_id = ?, updated_at = ? WHERE id = ?"
      ).run(opts.appleCollectionId, now, exact.id);
      exact.apple_collection_id = opts.appleCollectionId;
    }
    return {
      album: exact,
      confidence: 0.96,
      reason: "Exact artist + normalized album title match",
    };
  }

  const albumId = `alb_${slugify(leadRow.name)}_${slugify(cleanTitle)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  db.prepare(
    `INSERT INTO albums (
      id, title, normalized_title, primary_artist_id, artist_credit,
      is_tanzanian, apple_collection_id, release_date, artwork_url, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    albumId,
    cleanTitle,
    normTitle,
    leadRow.id,
    leadRow.name,
    isTz,
    opts.appleCollectionId ?? null,
    opts.releaseDate ?? null,
    opts.artworkUrl ?? null,
    now,
    now
  );

  const created = db
    .prepare("SELECT * FROM albums WHERE id = ?")
    .get(albumId) as unknown as AlbumRow;

  return {
    album: created,
    confidence: opts.appleCollectionId ? 0.96 : 0.85,
    reason: opts.appleCollectionId
      ? "Seeded canonical album from Apple Music TZ feed"
      : "Created canonical album from Kworb Apple Music TZ Top 200",
  };
}

function upsertDspMapping(
  db: DatabaseSync,
  params: {
    dsp: string;
    entityType: "song" | "album";
    externalKey: string;
    externalId?: string | null;
    externalTitle: string;
    externalArtist: string;
    externalUrl?: string | null;
    artworkUrl?: string | null;
    canonicalId: string;
    confidence: number;
    reason: string;
  }
): { isNew: boolean } {
  const now = new Date().toISOString();
  const existing = db
    .prepare(
      "SELECT id, status, canonical_id FROM dsp_mappings WHERE dsp = ? AND entity_type = ? AND external_key = ? LIMIT 1"
    )
    .get(params.dsp, params.entityType, params.externalKey) as
    | { id: string; status: string; canonical_id: string | null }
    | undefined;

  if (existing) {
    // Never overwrite admin-approved or admin-rejected decision
    if (existing.status === "approved" || existing.status === "rejected") {
      if (params.artworkUrl) {
        db.prepare(
          "UPDATE dsp_mappings SET artwork_url = COALESCE(artwork_url, ?), updated_at = ? WHERE id = ?"
        ).run(params.artworkUrl, now, existing.id);
      }
      return { isNew: false };
    }

    db.prepare(
      `UPDATE dsp_mappings
       SET canonical_id = ?, confidence = ?, match_reason = ?,
           artwork_url = COALESCE(?, artwork_url),
           external_url = COALESCE(?, external_url),
           updated_at = ?
       WHERE id = ?`
    ).run(
      params.canonicalId,
      params.confidence,
      params.reason,
      params.artworkUrl ?? null,
      params.externalUrl ?? null,
      now,
      existing.id
    );
    return { isNew: false };
  }

  const id = `map_${params.dsp}_${Math.random().toString(36).slice(2, 10)}`;
  db.prepare(
    `INSERT INTO dsp_mappings (
      id, dsp, entity_type, external_key, external_id, external_title,
      external_artist, external_url, artwork_url, canonical_id,
      confidence, match_reason, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
  ).run(
    id,
    params.dsp,
    params.entityType,
    params.externalKey,
    params.externalId ?? null,
    params.externalTitle,
    params.externalArtist,
    params.externalUrl ?? null,
    params.artworkUrl ?? null,
    params.canonicalId,
    params.confidence,
    params.reason,
    now,
    now
  );

  return { isNew: true };
}

export interface SyncSummary {
  trackingWeek: string;
  observedDate: string;
  itemsIngested: number;
  newMatchesQueued: number;
  sources: Array<{
    name: string;
    count: number;
    note: string;
    isStaleWarning?: boolean;
  }>;
}

/**
 * Full Tanzania Multi-DSP Sync:
 * 1. Optional Spotify catalog sync for verified Tanzanian artists (if SPOTIFY_CLIENT_ID is set)
 * 2. Official Apple Music TZ Top 50 Songs & Albums RSS JSON (rich IDs + 600px artwork)
 * 3. Polite Kworb.net TZ scrape (Apple Music Top 120 Songs/Albums, Shazam Top 120, YouTube Trending & Weekly Top 100)
 * 4. Optional YouTube Data API v3 TZ Music Most Popular (if YOUTUBE_API_KEY is set)
 * 5. Targeted iTunes TZ Artwork enrichment for top un-illustrated tracks
 * 6. Recomputes all Individual DSP + Combined Billboard-Style Weekly Charts
 */
export async function runFullTanzaniaSync(): Promise<SyncSummary> {
  const db = getDb();
  const startedAt = new Date().toISOString();
  const observedDate = startedAt.slice(0, 10);
  const trackingWeek = getTrackingWeekEndingThursday(new Date());

  const runRes = db
    .prepare(
      "INSERT INTO sync_runs (started_at, status, sources_json) VALUES (?, 'running', '[]')"
    )
    .run(startedAt);
  const runId = Number(runRes.lastInsertRowid);

  let itemsIngested = 0;
  let newMatchesQueued = 0;
  const sources: SyncSummary["sources"] = [];

  try {
    // A. Optional Spotify Web API catalog pull for verified Tanzanian artists
    if (hasSpotifyCredentials()) {
      const tzArtists = db
        .prepare(
          "SELECT id, name, spotify_id FROM artists WHERE is_tanzanian = 1 ORDER BY verified_by_admin DESC LIMIT 15"
        )
        .all() as Array<{ id: string; name: string; spotify_id: string | null }>;
      let spTracksCount = 0;
      for (const art of tzArtists) {
        const cat = await fetchSpotifyArtistCatalog(art.spotify_id || art.name);
        if (!cat) continue;
        const now = new Date().toISOString();
        db.prepare(
          `UPDATE artists
           SET spotify_id = ?, spotify_followers = ?, spotify_popularity = ?,
               image_url = COALESCE(?, image_url), updated_at = ?
           WHERE id = ?`
        ).run(
          cat.artist.spotifyId,
          cat.artist.followers,
          cat.artist.popularity,
          cat.artist.imageUrl,
          now,
          art.id
        );
        for (const tr of cat.topTracks) {
          const { song } = resolveSongCandidate(db, tr.artistNames.join(", "), tr.title, {
            artworkUrl: tr.artworkUrl,
            releaseDate: tr.releaseDate,
          });
          db.prepare(
            `UPDATE songs
             SET spotify_track_id = ?, isrc = COALESCE(?, isrc),
                 duration_ms = COALESCE(?, duration_ms),
                 spotify_popularity = ?, artwork_url = COALESCE(?, artwork_url),
                 updated_at = ?
             WHERE id = ?`
          ).run(
            tr.spotifyTrackId,
            tr.isrc,
            tr.durationMs,
            tr.popularity,
            tr.artworkUrl,
            now,
            song.id
          );
          const extKey = `spotify::track::${tr.spotifyTrackId}`;
          upsertDspMapping(db, {
            dsp: "spotify",
            entityType: "song",
            externalKey: extKey,
            externalId: tr.spotifyTrackId,
            externalTitle: tr.title,
            externalArtist: tr.artistNames.join(", "),
            externalUrl: `https://open.spotify.com/track/${tr.spotifyTrackId}`,
            artworkUrl: tr.artworkUrl,
            canonicalId: song.id,
            confidence: 1.0,
            reason: "Canonical Spotify Web API ISRC/Track seed",
          });
          db.prepare(
            `INSERT OR REPLACE INTO dsp_observations (
              observed_date, tracking_week, dsp, chart_kind, external_key,
              rank, movement, metric_value, raw_artist, raw_title,
              artwork_url, external_url, source_url, source_updated_note, fetched_at
            ) VALUES (?, ?, 'spotify', 'songs', ?, NULL, '=', ?, ?, ?, ?, ?, 'https://api.spotify.com', 'Spotify Web API TZ', ?)`
          ).run(
            observedDate,
            trackingWeek,
            extKey,
            tr.popularity,
            tr.artistNames.join(", "),
            tr.title,
            tr.artworkUrl,
            `https://open.spotify.com/track/${tr.spotifyTrackId}`,
            now
          );
          spTracksCount++;
          itemsIngested++;
        }
      }
      sources.push({
        name: "Spotify Web API (TZ Catalog)",
        count: spTracksCount,
        note: "Live Spotify artist catalog & popularity scores",
      });
    }

    // B. Fetch Apple Music TZ Official Top 50 JSON RSS (Songs & Albums) for IDs + HD artwork lookup map
    const [appleRssSongs, appleRssAlbums] = await Promise.all([
      fetchAppleTanzaniaRss("songs"),
      fetchAppleTanzaniaRss("albums"),
    ]);

    const appleSongMetaMap = new Map<string, AppleRssItem>();
    for (const item of appleRssSongs) {
      const key = `${normalizeArtistName(item.artistName)}::${normalizeTitle(item.name)}`;
      appleSongMetaMap.set(key, item);
      // Also index by title alone as fallback for slight credit formatting differences
      if (!appleSongMetaMap.has(`title::${normalizeTitle(item.name)}`)) {
        appleSongMetaMap.set(`title::${normalizeTitle(item.name)}`, item);
      }
    }

    const appleAlbumMetaMap = new Map<string, AppleRssItem>();
    for (const item of appleRssAlbums) {
      const key = `${normalizeArtistName(item.artistName)}::${normalizeTitle(item.name)}`;
      appleAlbumMetaMap.set(key, item);
      if (!appleAlbumMetaMap.has(`title::${normalizeTitle(item.name)}`)) {
        appleAlbumMetaMap.set(`title::${normalizeTitle(item.name)}`, item);
      }
    }

    // C. Scrape Kworb.net Tanzania charts politely
    const kworbCharts = await fetchAllKworbTanzaniaCharts();
    const insertObs = db.prepare(`
      INSERT OR REPLACE INTO dsp_observations (
        observed_date, tracking_week, dsp, chart_kind, external_key,
        rank, movement, metric_value, metric_delta, raw_artist, raw_title,
        artwork_url, external_url, source_url, source_updated_note, fetched_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const chart of kworbCharts) {
      const fetchedAt = new Date().toISOString();
      for (const row of chart.rows) {
        const normKey = `${normalizeArtistName(row.rawArtist)}::${normalizeTitle(row.rawTitle)}`;
        const externalKey = `${chart.dsp}::${chart.chartKind}::${normKey}`;

        if (chart.chartKind === "songs") {
          const rssMeta =
            chart.dsp === "apple_music"
              ? appleSongMetaMap.get(normKey) ??
                appleSongMetaMap.get(`title::${normalizeTitle(row.rawTitle)}`)
              : appleSongMetaMap.get(normKey);

          const { song, confidence, reason } = resolveSongCandidate(
            db,
            row.rawArtist,
            row.rawTitle,
            {
              appleTrackId: chart.dsp === "apple_music" ? rssMeta?.id : undefined,
              appleArtistId: rssMeta?.artistId,
              artworkUrl: rssMeta?.artworkUrl,
              releaseDate: rssMeta?.releaseDate,
            }
          );

          const mapRes = upsertDspMapping(db, {
            dsp: chart.dsp,
            entityType: "song",
            externalKey,
            externalId: rssMeta?.id ?? null,
            externalTitle: row.rawTitle,
            externalArtist: row.rawArtist,
            externalUrl: rssMeta?.url ?? chart.sourceUrl,
            artworkUrl: rssMeta?.artworkUrl ?? song.artwork_url,
            canonicalId: song.id,
            confidence,
            reason,
          });
          if (mapRes.isNew) newMatchesQueued++;

          insertObs.run(
            observedDate,
            trackingWeek,
            chart.dsp,
            "songs",
            externalKey,
            row.rank,
            row.movement,
            row.metricValue ?? null,
            row.metricDelta ?? null,
            row.rawArtist,
            row.rawTitle,
            rssMeta?.artworkUrl ?? song.artwork_url ?? null,
            rssMeta?.url ?? null,
            chart.sourceUrl,
            chart.inPageNote,
            fetchedAt
          );
          itemsIngested++;
        } else {
          // Albums
          const rssMeta =
            appleAlbumMetaMap.get(normKey) ??
            appleAlbumMetaMap.get(`title::${normalizeTitle(row.rawTitle)}`);

          const { album, confidence, reason } = resolveAlbumCandidate(
            db,
            row.rawArtist,
            row.rawTitle,
            {
              appleCollectionId: rssMeta?.id,
              appleArtistId: rssMeta?.artistId,
              artworkUrl: rssMeta?.artworkUrl,
              releaseDate: rssMeta?.releaseDate,
            }
          );

          const mapRes = upsertDspMapping(db, {
            dsp: chart.dsp,
            entityType: "album",
            externalKey,
            externalId: rssMeta?.id ?? null,
            externalTitle: row.rawTitle,
            externalArtist: row.rawArtist,
            externalUrl: rssMeta?.url ?? chart.sourceUrl,
            artworkUrl: rssMeta?.artworkUrl ?? album.artwork_url,
            canonicalId: album.id,
            confidence,
            reason,
          });
          if (mapRes.isNew) newMatchesQueued++;

          insertObs.run(
            observedDate,
            trackingWeek,
            chart.dsp,
            "albums",
            externalKey,
            row.rank,
            row.movement,
            null,
            null,
            row.rawArtist,
            row.rawTitle,
            rssMeta?.artworkUrl ?? album.artwork_url ?? null,
            rssMeta?.url ?? null,
            chart.sourceUrl,
            chart.inPageNote,
            fetchedAt
          );
          itemsIngested++;
        }
      }

      sources.push({
        name: chart.inPageNote || `${chart.dsp} (${chart.chartKind})`,
        count: chart.rows.length,
        note: chart.lastModifiedHeader
          ? `Server Last-Modified: ${chart.lastModifiedHeader}`
          : "Fetched live",
        isStaleWarning: chart.isStaleWarning,
      });
    }

    // D. Optional YouTube Data API v3 live TZ Most Popular Music Videos
    if (hasYouTubeApiKey()) {
      const ytVideos = await fetchYouTubeTanzaniaMostPopular();
      const fetchedAt = new Date().toISOString();
      for (const vid of ytVideos) {
        const dashIdx = vid.title.indexOf(" - ");
        const rawArtist =
          dashIdx !== -1 ? vid.title.slice(0, dashIdx).trim() : vid.channelTitle;
        const rawTitle =
          dashIdx !== -1 ? vid.title.slice(dashIdx + 3).trim() : vid.title;
        const externalKey = `youtube_api::songs::${vid.videoId}`;

        const { song, confidence, reason } = resolveSongCandidate(db, rawArtist, rawTitle, {
          artworkUrl: vid.thumbnailUrl,
        });
        const mapRes = upsertDspMapping(db, {
          dsp: "youtube_trending",
          entityType: "song",
          externalKey,
          externalId: vid.videoId,
          externalTitle: rawTitle,
          externalArtist: rawArtist,
          externalUrl: `https://www.youtube.com/watch?v=${vid.videoId}`,
          artworkUrl: vid.thumbnailUrl,
          canonicalId: song.id,
          confidence,
          reason,
        });
        if (mapRes.isNew) newMatchesQueued++;

        insertObs.run(
          observedDate,
          trackingWeek,
          "youtube_trending",
          "songs",
          externalKey,
          vid.rank ?? null,
          "=",
          vid.viewCount,
          null,
          rawArtist,
          rawTitle,
          vid.thumbnailUrl,
          `https://www.youtube.com/watch?v=${vid.videoId}`,
          "https://www.googleapis.com/youtube/v3/videos?regionCode=TZ",
          "YouTube Data API v3 TZ Music",
          fetchedAt
        );
        itemsIngested++;
      }
      sources.push({
        name: "YouTube Data API v3 (TZ Music)",
        count: ytVideos.length,
        note: "Live regionCode=TZ Most Popular Music",
      });
    }

    // E. Artwork enrichment via iTunes TZ Search API for top Tanzanian songs & albums missing cover art
    const missingArtSongs = db
      .prepare(
        `SELECT id, title, artist_credit FROM songs
         WHERE artwork_url IS NULL AND is_tanzanian = 1
         LIMIT 20`
      )
      .all() as Array<{ id: string; title: string; artist_credit: string }>;

    for (const s of missingArtSongs) {
      const hits = await searchItunesTanzania(`${s.artist_credit} ${s.title}`, "song", 1);
      if (hits[0]?.artworkUrl) {
        db.prepare(
          `UPDATE songs
           SET artwork_url = ?, apple_track_id = COALESCE(apple_track_id, ?),
               duration_ms = COALESCE(duration_ms, ?),
               release_date = COALESCE(release_date, ?),
               updated_at = ?
           WHERE id = ?`
        ).run(
          hits[0].artworkUrl,
          hits[0].trackId ? String(hits[0].trackId) : null,
          hits[0].trackTimeMillis ?? null,
          hits[0].releaseDate ?? null,
          new Date().toISOString(),
          s.id
        );
      }
    }

    const missingArtAlbums = db
      .prepare(
        `SELECT id, title, artist_credit FROM albums
         WHERE artwork_url IS NULL
         LIMIT 25`
      )
      .all() as Array<{ id: string; title: string; artist_credit: string }>;

    for (const al of missingArtAlbums) {
      let hits = await searchItunesTanzania(`${al.artist_credit} ${al.title}`, "album", 1);
      if (!hits[0]?.artworkUrl) {
        hits = await searchItunesTanzania(`${al.artist_credit} ${al.title}`, "song", 1);
      }
      if (hits[0]?.artworkUrl) {
        db.prepare(
          `UPDATE albums
           SET artwork_url = ?, apple_collection_id = COALESCE(apple_collection_id, ?),
               release_date = COALESCE(release_date, ?),
               updated_at = ?
           WHERE id = ?`
        ).run(
          hits[0].artworkUrl,
          hits[0].collectionId ? String(hits[0].collectionId) : null,
          hits[0].releaseDate ?? null,
          new Date().toISOString(),
          al.id
        );
      }
    }

    // F. Recompute weekly charts for both scopes
    recomputeChartsForWeek(db, trackingWeek);

    db.prepare(
      `UPDATE sync_runs
       SET finished_at = ?, status = 'success', sources_json = ?,
           items_ingested = ?, new_matches_queued = ?
       WHERE id = ?`
    ).run(
      new Date().toISOString(),
      JSON.stringify(sources),
      itemsIngested,
      newMatchesQueued,
      runId
    );

    return {
      trackingWeek,
      observedDate,
      itemsIngested,
      newMatchesQueued,
      sources,
    };
  } catch (err) {
    db.prepare(
      `UPDATE sync_runs SET finished_at = ?, status = 'failed', notes = ? WHERE id = ?`
    ).run(
      new Date().toISOString(),
      err instanceof Error ? err.message : String(err),
      runId
    );
    throw err;
  }
}

function rankDecayPoints(rank: number, maxPoints: number, maxRank = 120): number {
  if (!rank || rank < 1 || rank > maxRank) return 0;
  return Math.round(maxPoints * Math.pow((maxRank + 1 - rank) / maxRank, 1.65));
}

export interface DspScoreDetail {
  apple_music?: { rank: number; points: number };
  shazam?: { rank: number; points: number };
  youtube?: {
    trendingRank?: number;
    weeklyRank?: number;
    streams?: number;
    points: number;
    lagDampened?: boolean;
  };
  spotify?: { popularity: number; points: number };
}

/**
 * Recomputes all Individual DSP Charts and Combined Overall Billboard-Style Charts
 * for the specified Friday–Thursday `trackingWeek` across both scopes:
 * - `tanzanian`: Songs/Albums/Artists where a Tanzanian artist is lead or featured
 * - `all_tz`: All music charting in Tanzania regardless of artist nationality
 */
export function recomputeChartsForWeek(
  db: DatabaseSync = getDb(),
  trackingWeek = getTrackingWeekEndingThursday(new Date())
): void {
  const now = new Date().toISOString();

  // Latest observations within this trackingWeek (take best/latest observation per external_key)
  const latestObs = db
    .prepare(
      `SELECT o.*, m.canonical_id, m.status as mapping_status, m.entity_type
       FROM dsp_observations o
       INNER JOIN dsp_mappings m
         ON m.dsp = CASE WHEN o.dsp IN ('youtube_trending', 'youtube_weekly') THEN o.dsp ELSE o.dsp END
        AND m.external_key = o.external_key
       WHERE o.tracking_week = ?
         AND m.status != 'rejected'
         AND m.canonical_id IS NOT NULL
       ORDER BY o.observed_date DESC`
    )
    .all(trackingWeek) as Array<{
    dsp: string;
    chart_kind: string;
    external_key: string;
    rank: number | null;
    metric_value: number | null;
    source_updated_note: string | null;
    canonical_id: string;
    mapping_status: string;
    entity_type: string;
  }>;

  // Deduplicate by (dsp, chart_kind, external_key) taking most recent date in week
  const seenObs = new Set<string>();
  const dedupedObs = latestObs.filter((row) => {
    const k = `${row.dsp}|${row.chart_kind}|${row.external_key}`;
    if (seenObs.has(k)) return false;
    seenObs.add(k);
    return true;
  });

  // Aggregate per canonical SONG
  const songScores = new Map<
    string,
    {
      breakdown: DspScoreDetail;
      allApproved: boolean;
      hasAnyApproved: boolean;
    }
  >();

  for (const obs of dedupedObs) {
    if (obs.entity_type !== "song") continue;
    let entry = songScores.get(obs.canonical_id);
    if (!entry) {
      entry = { breakdown: {}, allApproved: true, hasAnyApproved: false };
      songScores.set(obs.canonical_id, entry);
    }
    if (obs.mapping_status === "approved") {
      entry.hasAnyApproved = true;
    } else {
      entry.allApproved = false;
    }

    if (obs.dsp === "apple_music" && obs.rank) {
      const pts = rankDecayPoints(obs.rank, 500, 120);
      if (!entry.breakdown.apple_music || pts > entry.breakdown.apple_music.points) {
        entry.breakdown.apple_music = { rank: obs.rank, points: pts };
      }
    } else if (obs.dsp === "shazam" && obs.rank) {
      const pts = rankDecayPoints(obs.rank, 280, 120);
      if (!entry.breakdown.shazam || pts > entry.breakdown.shazam.points) {
        entry.breakdown.shazam = { rank: obs.rank, points: pts };
      }
    } else if (obs.dsp === "youtube_trending" && obs.rank) {
      const trendPts = rankDecayPoints(obs.rank, 260, 50);
      const prev = entry.breakdown.youtube ?? { points: 0 };
      prev.trendingRank = obs.rank;
      prev.points = Math.min(420, prev.points + trendPts);
      entry.breakdown.youtube = prev;
    } else if (obs.dsp === "youtube_weekly" && obs.rank) {
      const isLagging = Boolean(obs.source_updated_note?.includes("upstream lag"));
      const dampener = isLagging ? 0.6 : 1.0;
      const basePts = rankDecayPoints(obs.rank, 240, 100);
      const streamBonus = obs.metric_value
        ? Math.min(80, Math.round(Math.log10(Math.max(1, obs.metric_value)) * 13))
        : 0;
      const wkPts = Math.round((basePts + streamBonus) * dampener);
      const prev = entry.breakdown.youtube ?? { points: 0 };
      prev.weeklyRank = obs.rank;
      prev.streams = obs.metric_value ?? prev.streams;
      prev.lagDampened = isLagging;
      prev.points = Math.min(420, prev.points + wkPts);
      entry.breakdown.youtube = prev;
    } else if (obs.dsp === "spotify" && obs.metric_value != null) {
      const pts = Math.round(obs.metric_value * 3.0);
      entry.breakdown.spotify = { popularity: obs.metric_value, points: pts };
    }
  }

  // Load canonical song metadata
  const allSongs = db.prepare("SELECT * FROM songs").all() as unknown as SongRow[];
  const songById = new Map(allSongs.map((s) => [s.id, s]));

  // Also include Spotify popularity stored directly on song if synced
  for (const [songId, score] of songScores.entries()) {
    const song = songById.get(songId);
    if (song?.spotify_popularity && !score.breakdown.spotify) {
      score.breakdown.spotify = {
        popularity: song.spotify_popularity,
        points: Math.round(song.spotify_popularity * 3.0),
      };
    }
  }

  // Aggregate per canonical ALBUM
  const albumScores = new Map<
    string,
    {
      breakdown: DspScoreDetail;
      allApproved: boolean;
    }
  >();

  for (const obs of dedupedObs) {
    if (obs.entity_type !== "album") continue;
    let entry = albumScores.get(obs.canonical_id);
    if (!entry) {
      entry = { breakdown: {}, allApproved: true };
      albumScores.set(obs.canonical_id, entry);
    }
    if (obs.mapping_status !== "approved") entry.allApproved = false;

    if (obs.dsp === "apple_music" && obs.rank) {
      const pts = rankDecayPoints(obs.rank, 500, 120);
      if (!entry.breakdown.apple_music || pts > entry.breakdown.apple_music.points) {
        entry.breakdown.apple_music = { rank: obs.rank, points: pts };
      }
    }
  }

  const allAlbums = db.prepare("SELECT * FROM albums").all() as unknown as AlbumRow[];
  const albumById = new Map(allAlbums.map((a) => [a.id, a]));

  const allArtists = db.prepare("SELECT * FROM artists").all() as unknown as ArtistRow[];
  const artistById = new Map(allArtists.map((a) => [a.id, a]));
  const artistByNorm = new Map(allArtists.map((a) => [a.normalized_name, a]));

  // Helper to persist a ranked chart list with LW / Peak / Wks calculation
  const saveChart = (
    chartSlug: string,
    scope: "tanzanian" | "all_tz",
    entityType: "song" | "album" | "artist",
    items: Array<{
      canonicalId: string;
      displayTitle: string;
      displayArtist: string;
      artworkUrl: string | null;
      isTanzanian: number;
      verifiedMatch: number;
      dspCount: number;
      totalPoints: number;
      breakdown: Record<string, unknown>;
    }>
  ) => {
    // Load prior weeks history for this chartSlug + scope
    const priorRows = db
      .prepare(
        `SELECT canonical_id, tracking_week, rank, peak_rank, weeks_on_chart
         FROM chart_entries
         WHERE chart_slug = ? AND scope = ? AND tracking_week < ?
         ORDER BY tracking_week DESC`
      )
      .all(chartSlug, scope, trackingWeek) as Array<{
      canonical_id: string;
      tracking_week: string;
      rank: number;
      peak_rank: number;
      weeks_on_chart: number;
    }>;

    const latestPriorWeek = priorRows[0]?.tracking_week ?? null;
    const historyByEntity = new Map<
      string,
      { lastWeekRank: number | null; bestPeak: number; totalWeeks: number }
    >();

    for (const r of priorRows) {
      let h = historyByEntity.get(r.canonical_id);
      if (!h) {
        h = {
          lastWeekRank: r.tracking_week === latestPriorWeek ? r.rank : null,
          bestPeak: r.peak_rank,
          totalWeeks: 0,
        };
        historyByEntity.set(r.canonical_id, h);
      }
      h.bestPeak = Math.min(h.bestPeak, r.rank, r.peak_rank);
      h.totalWeeks += 1;
    }

    db.prepare(
      "DELETE FROM chart_entries WHERE tracking_week = ? AND chart_slug = ? AND scope = ?"
    ).run(trackingWeek, chartSlug, scope);

    const insertEntry = db.prepare(`
      INSERT INTO chart_entries (
        tracking_week, chart_slug, scope, rank, last_week_rank, peak_rank,
        weeks_on_chart, movement_type, movement_delta, entity_type,
        canonical_id, display_title, display_artist, artwork_url,
        is_tanzanian, verified_match, dsp_count, total_points,
        dsp_breakdown_json, computed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const top100 = items.slice(0, 100);
    top100.forEach((item, index) => {
      const rank = index + 1;
      const hist = historyByEntity.get(item.canonicalId);
      const lastWeekRank = hist?.lastWeekRank ?? null;
      const peakRank = hist ? Math.min(hist.bestPeak, rank) : rank;
      const weeksOnChart = (hist?.totalWeeks ?? 0) + 1;

      let movementType = "new";
      let movementDelta: number | null = null;
      if (lastWeekRank !== null) {
        const diff = lastWeekRank - rank;
        movementDelta = diff;
        if (diff > 0) movementType = "up";
        else if (diff < 0) movementType = "down";
        else movementType = "same";
      } else if (hist && hist.totalWeeks > 0) {
        movementType = "re-entry";
      }

      insertEntry.run(
        trackingWeek,
        chartSlug,
        scope,
        rank,
        lastWeekRank,
        peakRank,
        weeksOnChart,
        movementType,
        movementDelta,
        entityType,
        item.canonicalId,
        item.displayTitle,
        item.displayArtist,
        item.artworkUrl,
        item.isTanzanian,
        item.verifiedMatch,
        item.dspCount,
        Number(item.totalPoints.toFixed(1)),
        JSON.stringify(item.breakdown),
        now
      );
    });
  };

  for (const scope of ["tanzanian", "all_tz"] as const) {
    // 1. Build song rows
    const songCandidates = [];
    for (const [songId, score] of songScores.entries()) {
      const song = songById.get(songId);
      if (!song) continue;
      if (scope === "tanzanian" && song.is_tanzanian !== 1) continue;

      const b = score.breakdown;
      const dspCount =
        (b.apple_music ? 1 : 0) +
        (b.shazam ? 1 : 0) +
        (b.youtube ? 1 : 0) +
        (b.spotify ? 1 : 0);
      const totalPoints =
        (b.apple_music?.points ?? 0) +
        (b.shazam?.points ?? 0) +
        (b.youtube?.points ?? 0) +
        (b.spotify?.points ?? 0);

      if (totalPoints <= 0) continue;

      songCandidates.push({
        song,
        canonicalId: song.id,
        displayTitle: song.title,
        displayArtist: song.artist_credit,
        artworkUrl: song.artwork_url,
        isTanzanian: song.is_tanzanian,
        verifiedMatch: score.allApproved ? 1 : 0,
        dspCount,
        totalPoints,
        breakdown: b as Record<string, unknown>,
      });
    }

    // Overall Hot 100 Songs
    const overallSongs = [...songCandidates].sort(
      (a, b) => b.totalPoints - a.totalPoints || b.dspCount - a.dspCount
    );
    saveChart("overall_songs", scope, "song", overallSongs);

    // Individual DSP Song Charts
    const appleSongs = songCandidates
      .filter((c) => Boolean((c.breakdown as DspScoreDetail).apple_music))
      .sort(
        (a, b) =>
          ((a.breakdown as DspScoreDetail).apple_music?.rank ?? 999) -
          ((b.breakdown as DspScoreDetail).apple_music?.rank ?? 999)
      )
      .map((c) => ({
        ...c,
        totalPoints: (c.breakdown as DspScoreDetail).apple_music?.points ?? 0,
      }));
    saveChart("apple_music_songs", scope, "song", appleSongs);

    const shazamSongs = songCandidates
      .filter((c) => Boolean((c.breakdown as DspScoreDetail).shazam))
      .sort(
        (a, b) =>
          ((a.breakdown as DspScoreDetail).shazam?.rank ?? 999) -
          ((b.breakdown as DspScoreDetail).shazam?.rank ?? 999)
      )
      .map((c) => ({
        ...c,
        totalPoints: (c.breakdown as DspScoreDetail).shazam?.points ?? 0,
      }));
    saveChart("shazam_songs", scope, "song", shazamSongs);

    const ytSongs = songCandidates
      .filter((c) => Boolean((c.breakdown as DspScoreDetail).youtube))
      .sort(
        (a, b) =>
          ((b.breakdown as DspScoreDetail).youtube?.points ?? 0) -
          ((a.breakdown as DspScoreDetail).youtube?.points ?? 0)
      )
      .map((c) => ({
        ...c,
        totalPoints: (c.breakdown as DspScoreDetail).youtube?.points ?? 0,
      }));
    saveChart("youtube_songs", scope, "song", ytSongs);

    const spSongs = songCandidates
      .filter((c) => Boolean((c.breakdown as DspScoreDetail).spotify))
      .sort(
        (a, b) =>
          ((b.breakdown as DspScoreDetail).spotify?.points ?? 0) -
          ((a.breakdown as DspScoreDetail).spotify?.points ?? 0)
      )
      .map((c) => ({
        ...c,
        totalPoints: (c.breakdown as DspScoreDetail).spotify?.points ?? 0,
      }));
    saveChart("spotify_songs", scope, "song", spSongs);

    // 2. Overall & Apple Music Albums 100
    const albumCandidates = [];
    for (const [albumId, score] of albumScores.entries()) {
      const album = albumById.get(albumId);
      if (!album) continue;
      if (scope === "tanzanian" && album.is_tanzanian !== 1) continue;

      const pts = score.breakdown.apple_music?.points ?? 0;
      if (pts <= 0) continue;

      albumCandidates.push({
        album,
        canonicalId: album.id,
        displayTitle: album.title,
        displayArtist: album.artist_credit,
        artworkUrl: album.artwork_url,
        isTanzanian: album.is_tanzanian,
        verifiedMatch: score.allApproved ? 1 : 0,
        dspCount: 1,
        totalPoints: pts,
        breakdown: score.breakdown as Record<string, unknown>,
      });
    }
    albumCandidates.sort((a, b) => b.totalPoints - a.totalPoints);
    saveChart("overall_albums", scope, "album", albumCandidates);
    saveChart("apple_music_albums", scope, "album", albumCandidates);

    // 3. Tanzania Artist 100 (Combined across all charting songs + albums + Spotify profile)
    const artistAggregator = new Map<
      string,
      {
        artist: ArtistRow;
        songPoints: number;
        albumPoints: number;
        chartingSongs: number;
        chartingAlbums: number;
        dsps: Set<string>;
        bestArtwork: string | null;
        allVerified: boolean;
      }
    >();

    const creditArtist = (
      art: ArtistRow,
      pts: number,
      kind: "song" | "album",
      dsps: string[],
      artwork: string | null,
      verified: boolean
    ) => {
      if (scope === "tanzanian" && art.is_tanzanian !== 1) return;
      let agg = artistAggregator.get(art.id);
      if (!agg) {
        agg = {
          artist: art,
          songPoints: 0,
          albumPoints: 0,
          chartingSongs: 0,
          chartingAlbums: 0,
          dsps: new Set(),
          bestArtwork: art.image_url ?? artwork,
          allVerified: true,
        };
        artistAggregator.set(art.id, agg);
      }
      if (kind === "song") {
        agg.songPoints += pts;
        agg.chartingSongs += 1;
      } else {
        agg.albumPoints += pts;
        agg.chartingAlbums += 1;
      }
      for (const d of dsps) agg.dsps.add(d);
      if (!agg.bestArtwork && artwork) agg.bestArtwork = artwork;
      if (!verified) agg.allVerified = false;
    };

    // Roll up all songs (using complete deduped song pool so featured TZ artists on international songs also earn points!)
    for (const [songId, score] of songScores.entries()) {
      const song = songById.get(songId);
      if (!song) continue;
      const b = score.breakdown;
      const activeDsps = Object.keys(b);
      const pts =
        (b.apple_music?.points ?? 0) +
        (b.shazam?.points ?? 0) +
        (b.youtube?.points ?? 0) +
        (b.spotify?.points ?? 0);
      if (pts <= 0) continue;

      const lead = artistById.get(song.primary_artist_id);
      if (lead) {
        creditArtist(lead, pts, "song", activeDsps, song.artwork_url, score.allApproved);
      }

      let featNames: string[] = [];
      try {
        featNames = JSON.parse(song.featured_artist_names) as string[];
      } catch {
        featNames = [];
      }
      for (const fn of featNames) {
        const fa = artistByNorm.get(normalizeArtistName(fn));
        if (fa && fa.id !== song.primary_artist_id) {
          creditArtist(
            fa,
            pts * 0.45,
            "song",
            activeDsps,
            song.artwork_url,
            score.allApproved
          );
        }
      }
    }

    for (const [albumId, score] of albumScores.entries()) {
      const album = albumById.get(albumId);
      if (!album) continue;
      const pts = score.breakdown.apple_music?.points ?? 0;
      if (pts <= 0) continue;
      const lead = artistById.get(album.primary_artist_id);
      if (lead) {
        creditArtist(
          lead,
          pts * 0.65,
          "album",
          ["apple_music"],
          album.artwork_url,
          score.allApproved
        );
      }
    }

    const artistCandidates = Array.from(artistAggregator.values())
      .map((agg) => {
        const spotifyBonus = agg.artist.spotify_popularity
          ? agg.artist.spotify_popularity * 2
          : 0;
        if (spotifyBonus > 0) agg.dsps.add("spotify");
        const total = agg.songPoints + agg.albumPoints + spotifyBonus;
        return {
          canonicalId: agg.artist.id,
          displayTitle: agg.artist.name,
          displayArtist: `${agg.chartingSongs} charting song${
            agg.chartingSongs === 1 ? "" : "s"
          }${
            agg.chartingAlbums > 0
              ? ` · ${agg.chartingAlbums} album${agg.chartingAlbums === 1 ? "" : "s"}`
              : ""
          }`,
          artworkUrl: agg.bestArtwork,
          isTanzanian: agg.artist.is_tanzanian,
          verifiedMatch: agg.allVerified ? 1 : 0,
          dspCount: Math.max(1, agg.dsps.size),
          totalPoints: total,
          breakdown: {
            songPoints: Math.round(agg.songPoints),
            albumPoints: Math.round(agg.albumPoints),
            spotifyBonus,
            chartingSongs: agg.chartingSongs,
            chartingAlbums: agg.chartingAlbums,
            dsps: Array.from(agg.dsps),
          },
        };
      })
      .sort((a, b) => b.totalPoints - a.totalPoints);

    saveChart("overall_artists", scope, "artist", artistCandidates);
  }
}
