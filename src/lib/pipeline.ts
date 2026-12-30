import { DatabaseSync } from "node:sqlite";
import { getDb } from "./db";
import {
  cleanAlbumDisplayTitle,
  extractAlbumEditionTag,
  extractArtistsFromCredit,
  getMonthBounds,
  getMonthlyPeriodKey,
  getTrackingWeekEndingThursday,
  getWeekStartFriday,
  inferAlbumFormat,
  normalizeAlbumTitle,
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
  fetchAudiomackTanzaniaTopAlbums,
  fetchAudiomackTanzaniaTopArtists,
  fetchAudiomackTanzaniaWeekly100,
} from "./connectors/audiomack";
import {
  fetchSpotifyArtistCatalog,
  hasSpotifyCredentials,
} from "./connectors/spotify";
import {
  fetchYouTubeTanzaniaMostPopular,
  hasYouTubeApiKey,
} from "./connectors/youtube";
import {
  fetchAlbumTracklistEnrichment,
  fetchArtistPhotoEnrichment,
} from "./connectors/catalog-enrichment";
import { fetchYouTubeOfficialTanzaniaPlaylist } from "./connectors/youtube-playlist";
import { fetchDirectYouTubeMusicTanzaniaChart } from "./connectors/youtube-music-charts";
import { SEED_ARTISTS } from "./seed-artists";

interface ArtistRow {
  id: string;
  name: string;
  normalized_name: string;
  is_tanzanian: number;
  country_code: string;
  apple_artist_id: string | null;
  spotify_id: string | null;
  youtube_handle: string | null;
  deezer_artist_id: string | null;
  deezer_fans: number | null;
  image_url: string | null;
  bio: string | null;
  genres: string;
  spotify_popularity: number | null;
  spotify_followers: number | null;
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
  featured_artist_names: string;
  edition_tag: string | null;
  album_type: string;
  track_count: number | null;
  tracks_json: string;
  is_tanzanian: number;
  apple_collection_id: string | null;
  spotify_album_id: string | null;
  release_date: string | null;
  artwork_url: string | null;
  spotify_popularity: number | null;
}

interface DspConfigRow {
  dsp_slug: string;
  platform_weight: number;
  is_discovery_platform: number;
  include_in_aggregate: number;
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

function inferSwahiliOrTzHint(_artistName: string, _title: string): boolean {
  // Disabled intentionally: Tanzanian status must come strictly from verified DB flags
  // (seed-artists.ts, approved /submit requests, or admin review), never from title keywords.
  return false;
}

export function findOrCreateArtist(
  db: DatabaseSync,
  rawName: string,
  opts: {
    appleArtistId?: string | null;
    artistPhotoUrl?: string | null;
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
    if (opts.artistPhotoUrl && !existing.image_url) {
      db.prepare("UPDATE artists SET image_url = ?, updated_at = ? WHERE id = ?").run(
        opts.artistPhotoUrl,
        now,
        existing.id
      );
      existing.image_url = opts.artistPhotoUrl;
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
    opts.artistPhotoUrl ?? null,
    now,
    now
  );

  return db.prepare("SELECT * FROM artists WHERE id = ?").get(id) as unknown as ArtistRow;
}

export function resolveSongCandidate(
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
    hintTanzanian: swahiliHint,
  });

  const featRows = featuredArtists.map((fa) =>
    findOrCreateArtist(db, fa, { hintTanzanian: false })
  );

  const anyTzArtist =
    leadRow.is_tanzanian === 1 || featRows.some((r) => r.is_tanzanian === 1);
  const isTz = anyTzArtist ? 1 : 0;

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

export function resolveAlbumCandidate(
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
  const cleanTitle = cleanAlbumDisplayTitle(rawTitle) || rawTitle.trim();
  const editionTag = extractAlbumEditionTag(rawTitle);
  const albumFormat = inferAlbumFormat(rawTitle);
  const normAlbumKey = normalizeAlbumTitle(rawTitle) || slugify(rawTitle) || "untitled";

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
    hintTanzanian: swahiliHint,
  });
  featuredArtists.forEach((fa) =>
    findOrCreateArtist(db, fa, { hintTanzanian: false })
  );
  const isTz = leadRow.is_tanzanian === 1 ? 1 : 0;

  const exact = db
    .prepare(
      "SELECT * FROM albums WHERE primary_artist_id = ? AND normalized_title = ? LIMIT 1"
    )
    .get(leadRow.id, normAlbumKey) as unknown as AlbumRow | undefined;

  if (exact) {
    if (isTz === 1 && exact.is_tanzanian === 0) {
      db.prepare("UPDATE albums SET is_tanzanian = 1, updated_at = ? WHERE id = ?").run(
        now,
        exact.id
      );
      exact.is_tanzanian = 1;
    }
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
      reason: editionTag
        ? `Edition-preserving album match (${editionTag})`
        : "Exact artist + normalized album title match",
    };
  }

  const albumId = `alb_${slugify(leadRow.name)}_${slugify(cleanTitle)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  const creditDisplay =
    featuredArtists.length > 0
      ? `${leadRow.name} feat. ${featuredArtists.join(", ")}`
      : leadRow.name;

  db.prepare(
    `INSERT INTO albums (
      id, title, normalized_title, primary_artist_id, artist_credit,
      featured_artist_names, edition_tag, album_type,
      is_tanzanian, apple_collection_id, release_date, artwork_url, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    albumId,
    cleanTitle,
    normAlbumKey,
    leadRow.id,
    creditDisplay,
    JSON.stringify(featuredArtists),
    editionTag,
    albumFormat,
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
      : "Created canonical album from Apple Music TZ chart",
  };
}

export function upsertDspMapping(
  db: DatabaseSync,
  params: {
    dsp: string;
    entityType: "song" | "album" | "artist";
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
 * Enriches top charting artists with real 1000x1000 press photographs and top charting
 * albums with verified tracklists using official unauthenticated Apple iTunes TZ + Deezer
 * catalog metadata endpoints.
 */
export async function enrichCatalogProfiles(
  db: DatabaseSync = getDb(),
  opts: { artistLimit?: number; albumLimit?: number } = {}
): Promise<{ artistsEnriched: number; albumsEnriched: number }> {
  const artistLimit = opts.artistLimit ?? 30;
  const albumLimit = opts.albumLimit ?? 20;
  const now = new Date().toISOString();
  let artistsEnriched = 0;
  let albumsEnriched = 0;

  // 1. Enrich charting artists that are missing a dedicated artist photograph (or using mzstatic album square)
  const artistsToEnrich = db
    .prepare(
      `SELECT DISTINCT a.id, a.name, a.image_url
       FROM artists a
       LEFT JOIN chart_entries ce ON ce.entity_type = 'artist' AND ce.canonical_id = a.id
       WHERE a.deezer_artist_id IS NULL
       ORDER BY CASE WHEN ce.rank IS NOT NULL THEN 0 ELSE 1 END, COALESCE(ce.rank, 999) ASC, a.is_tanzanian DESC
       LIMIT ?`
    )
    .all(artistLimit) as Array<{ id: string; name: string; image_url: string | null }>;

  for (const art of artistsToEnrich) {
    const info = await fetchArtistPhotoEnrichment(art.name);
    if (info) {
      db.prepare(
        `UPDATE artists
         SET deezer_artist_id = ?,
             deezer_fans = COALESCE(?, deezer_fans),
             image_url = COALESCE(?, image_url),
             updated_at = ?
         WHERE id = ?`
      ).run(info.deezerArtistId, info.fans, info.imageUrl, now, art.id);
      if (info.imageUrl) artistsEnriched++;
    } else {
      db.prepare("UPDATE artists SET deezer_artist_id = 'none' WHERE id = ?").run(art.id);
    }
  }

  // 2. Enrich top charting albums missing tracklists
  const albumsToEnrich = db
    .prepare(
      `SELECT DISTINCT al.id, al.title, al.artist_credit, al.tracks_json
       FROM albums al
       LEFT JOIN chart_entries ce ON ce.entity_type = 'album' AND ce.canonical_id = al.id
       WHERE (al.tracks_json IS NULL OR al.tracks_json = '[]')
       ORDER BY CASE WHEN ce.rank IS NOT NULL THEN 0 ELSE 1 END, COALESCE(ce.rank, 999) ASC, al.is_tanzanian DESC
       LIMIT ?`
    )
    .all(albumLimit) as Array<{
    id: string;
    title: string;
    artist_credit: string;
    tracks_json: string;
  }>;

  for (const alb of albumsToEnrich) {
    const leadName = extractArtistsFromCredit(alb.artist_credit).leadArtist;
    const enriched = await fetchAlbumTracklistEnrichment(leadName, alb.title);
    if (enriched && enriched.tracks.length > 0) {
      const format =
        enriched.recordType?.toLowerCase() === "ep"
          ? "EP"
          : inferAlbumFormat(alb.title, enriched.tracks.length);
      db.prepare(
        `UPDATE albums
         SET tracks_json = ?,
             track_count = ?,
             album_type = ?,
             release_date = COALESCE(release_date, ?),
             artwork_url = COALESCE(artwork_url, ?),
             updated_at = ?
         WHERE id = ?`
      ).run(
        JSON.stringify(enriched.tracks),
        enriched.tracks.length,
        format,
        enriched.releaseDate,
        enriched.artworkUrl,
        now,
        alb.id
      );
      albumsEnriched++;
    }
  }

  return { artistsEnriched, albumsEnriched };
}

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
    // 0. Ensure canonical Tanzanian SEED_ARTISTS exist and are flagged is_tanzanian = 1
    const insSeedArtist = db.prepare(`
      INSERT OR IGNORE INTO artists (
        id, name, normalized_name, is_tanzanian, country_code,
        genres, verified_by_admin, created_at, updated_at
      ) VALUES (?, ?, ?, 1, 'TZ', ?, 1, ?, ?)
    `);
    const promoteSeedArtist = db.prepare(`
      UPDATE artists
      SET is_tanzanian = 1, country_code = 'TZ', verified_by_admin = 1, updated_at = ?
      WHERE normalized_name = ? AND is_tanzanian = 0
    `);
    for (const sa of SEED_ARTISTS) {
      if (sa.is_tanzanian !== 1) continue;
      const norm = normalizeArtistName(sa.name);
      if (!norm) continue;
      promoteSeedArtist.run(startedAt, norm);
      insSeedArtist.run(
        `art_${slugify(sa.name)}`,
        sa.name,
        norm,
        JSON.stringify(sa.genres || []),
        startedAt,
        startedAt
      );
    }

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
      if (spTracksCount > 0) {
        db.prepare(
          "UPDATE dsp_integrations SET status = 'operational', last_sync_at = ?, error_status = NULL WHERE dsp_slug = 'spotify'"
        ).run(new Date().toISOString());
      }
      sources.push({
        name: "Spotify Web API (TZ Catalog)",
        count: spTracksCount,
        note: "Live Spotify artist catalog & popularity scores",
      });
    }

    // B. Official Apple Music TZ RSS JSON (Top 50 Songs & Top 25 Albums)
    const [appleRssSongs, appleRssAlbums] = await Promise.all([
      fetchAppleTanzaniaRss("songs"),
      fetchAppleTanzaniaRss("albums"),
    ]);

    const appleSongMetaMap = new Map<string, AppleRssItem>();
    for (const item of appleRssSongs) {
      const key = `${normalizeArtistName(item.artistName)}::${normalizeTitle(item.name)}`;
      appleSongMetaMap.set(key, item);
      if (!appleSongMetaMap.has(`title::${normalizeTitle(item.name)}`)) {
        appleSongMetaMap.set(`title::${normalizeTitle(item.name)}`, item);
      }
    }

    const appleAlbumMetaMap = new Map<string, AppleRssItem>();
    for (const item of appleRssAlbums) {
      const key = `${normalizeArtistName(item.artistName)}::${normalizeAlbumTitle(item.name)}`;
      appleAlbumMetaMap.set(key, item);
      if (!appleAlbumMetaMap.has(`title::${normalizeAlbumTitle(item.name)}`)) {
        appleAlbumMetaMap.set(`title::${normalizeAlbumTitle(item.name)}`, item);
      }
    }

    const insertObs = db.prepare(`
      INSERT OR REPLACE INTO dsp_observations (
        observed_date, tracking_week, dsp, chart_kind, external_key,
        rank, movement, metric_value, metric_delta, upstream_peak, upstream_weeks,
        raw_artist, raw_title, artwork_url, external_url, source_url,
        source_updated_note, fetched_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // B2. Ingest official Apple Music Tanzania RSS v2 Top 50 Songs & Top 25 Albums directly
    const appleRssFetchedAt = new Date().toISOString();
    for (let i = 0; i < appleRssSongs.length; i++) {
      const item = appleRssSongs[i];
      const externalKey = `apple_rss::songs::${item.id}`;
      const { song, confidence, reason } = resolveSongCandidate(db, item.artistName, item.name, {
        appleTrackId: item.id,
        appleArtistId: item.artistId,
        artworkUrl: item.artworkUrl,
        releaseDate: item.releaseDate,
      });
      const mapRes = upsertDspMapping(db, {
        dsp: "apple_music",
        entityType: "song",
        externalKey,
        externalId: item.id,
        externalTitle: item.name,
        externalArtist: item.artistName,
        externalUrl: item.url,
        artworkUrl: item.artworkUrl,
        canonicalId: song.id,
        confidence,
        reason,
      });
      if (mapRes.isNew) newMatchesQueued++;
      insertObs.run(
        observedDate,
        trackingWeek,
        "apple_music",
        "songs",
        externalKey,
        i + 1,
        null,
        null,
        null,
        null,
        null,
        item.artistName,
        item.name,
        item.artworkUrl,
        item.url,
        "https://rss.marketingtools.apple.com/api/v2/tz/music/most-played/50/songs.json",
        "Official Apple Music Tanzania RSS v2",
        appleRssFetchedAt
      );
      itemsIngested++;
    }

    for (let i = 0; i < appleRssAlbums.length; i++) {
      const item = appleRssAlbums[i];
      const externalKey = `apple_rss::albums::${item.id}`;
      const { album, confidence, reason } = resolveAlbumCandidate(db, item.artistName, item.name, {
        appleCollectionId: item.id,
        appleArtistId: item.artistId,
        artworkUrl: item.artworkUrl,
        releaseDate: item.releaseDate,
      });
      const mapRes = upsertDspMapping(db, {
        dsp: "apple_music",
        entityType: "album",
        externalKey,
        externalId: item.id,
        externalTitle: item.name,
        externalArtist: item.artistName,
        externalUrl: item.url,
        artworkUrl: item.artworkUrl,
        canonicalId: album.id,
        confidence,
        reason,
      });
      if (mapRes.isNew) newMatchesQueued++;
      insertObs.run(
        observedDate,
        trackingWeek,
        "apple_music",
        "albums",
        externalKey,
        i + 1,
        null,
        null,
        null,
        null,
        null,
        item.artistName,
        item.name,
        item.artworkUrl,
        item.url,
        "https://rss.marketingtools.apple.com/api/v2/tz/music/most-played/25/albums.json",
        "Official Apple Music Tanzania RSS v2",
        appleRssFetchedAt
      );
      itemsIngested++;
    }

    db.prepare("UPDATE dsp_integrations SET status = 'operational', last_sync_at = ?, error_status = NULL WHERE dsp_slug = 'apple_music'").run(appleRssFetchedAt);
    sources.push({ name: "Official Apple Music Tanzania RSS v2 (Top 50 Songs)", count: appleRssSongs.length, note: "Fetched directly from Apple", isStaleWarning: false });
    sources.push({ name: "Official Apple Music Tanzania RSS v2 (Top 25 Albums)", count: appleRssAlbums.length, note: "Fetched directly from Apple", isStaleWarning: false });

    // C. Official Audiomack Top 100 Songs: Tanzania (https://audiomack.com/top/songs, Direct $0)
    try {
      const amTracks = await fetchAudiomackTanzaniaWeekly100();
      const amFetchedAt = new Date().toISOString();
      for (let i = 0; i < amTracks.length; i++) {
        const item = amTracks[i];
        const featAlreadyIncluded =
          Boolean(item.featuring) &&
          item.artist.toLowerCase().includes(item.featuring!.toLowerCase());
        const artistCredit =
          item.featuring && !featAlreadyIncluded
            ? `${item.artist} feat. ${item.featuring}`
            : item.artist;
        const externalKey = `audiomack::songs::${item.id}`;
        const { song, confidence, reason } = resolveSongCandidate(db, artistCredit, item.title, {
          artworkUrl: item.artworkUrl,
        });
        upsertDspMapping(db, {
          dsp: "audiomack",
          entityType: "song",
          externalKey,
          externalId: item.id,
          externalTitle: item.title,
          externalArtist: artistCredit,
          externalUrl: item.urlSlug ? `https://audiomack.com/song/${item.urlSlug}` : "https://audiomack.com/top/songs",
          artworkUrl: item.artworkUrl,
          canonicalId: song.id,
          confidence,
          reason,
        });

        db.prepare(
          `INSERT OR REPLACE INTO dsp_observations (
            observed_date, tracking_week, dsp, chart_kind, external_key,
            rank, movement, metric_value, raw_artist, raw_title,
            artwork_url, external_url, source_url, source_updated_note, fetched_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          observedDate,
          trackingWeek,
          "audiomack",
          "songs",
          externalKey,
          item.rank || i + 1,
          item.movement ?? null,
          item.plays,
          artistCredit,
          item.title,
          item.artworkUrl,
          item.urlSlug ? `https://audiomack.com/song/${item.urlSlug}` : "https://audiomack.com/top/songs",
          "https://audiomack.com/top/songs",
          "Official Audiomack Top 100 Songs: Tanzania",
          amFetchedAt
        );
        itemsIngested++;
      }

      if (amTracks.length > 0) {
        db.prepare(
          `UPDATE dsp_integrations
           SET status = 'operational',
               supported_categories_json = '["songs","albums","artists"]',
               include_in_aggregate = 1,
               update_frequency = 'Daily',
               last_sync_at = ?,
               error_status = NULL
           WHERE dsp_slug = 'audiomack'`
        ).run(amFetchedAt);
      }
      sources.push({
        name: "Official Audiomack Top 100 Songs: Tanzania",
        count: amTracks.length,
        note: "Fetched directly from Audiomack API (country=TZ)",
        isStaleWarning: false,
      });
    } catch (amErr) {
      console.error("[pipeline] Audiomack Top Songs TZ sync warning:", amErr);
    }

    // C2. Official Audiomack Top 50 Albums: Tanzania (https://audiomack.com/top/albums, Direct $0)
    try {
      const amAlbums = await fetchAudiomackTanzaniaTopAlbums(50);
      const amAlbFetchedAt = new Date().toISOString();
      for (let i = 0; i < amAlbums.length; i++) {
        const item = amAlbums[i];
        const externalKey = `audiomack::albums::${item.id}`;
        const { album, confidence, reason } = resolveAlbumCandidate(
          db,
          item.artist,
          item.title,
          { artworkUrl: item.artworkUrl }
        );
        upsertDspMapping(db, {
          dsp: "audiomack",
          entityType: "album",
          externalKey,
          externalId: item.id,
          externalTitle: item.title,
          externalArtist: item.artist,
          externalUrl: item.urlSlug
            ? `https://audiomack.com/album/${item.urlSlug}`
            : "https://audiomack.com/top/albums",
          artworkUrl: item.artworkUrl,
          canonicalId: album.id,
          confidence,
          reason,
        });

        db.prepare(
          `INSERT OR REPLACE INTO dsp_observations (
            observed_date, tracking_week, dsp, chart_kind, external_key,
            rank, movement, metric_value, raw_artist, raw_title,
            artwork_url, external_url, source_url, source_updated_note, fetched_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          observedDate,
          trackingWeek,
          "audiomack",
          "albums",
          externalKey,
          item.rank || i + 1,
          item.movement ?? null,
          item.plays,
          item.artist,
          item.title,
          item.artworkUrl,
          item.urlSlug
            ? `https://audiomack.com/album/${item.urlSlug}`
            : "https://audiomack.com/top/albums",
          "https://audiomack.com/top/albums",
          "Official Audiomack Top 50 Albums: Tanzania",
          amAlbFetchedAt
        );
        itemsIngested++;
      }

      if (amAlbums.length > 0) {
        db.prepare(
          `UPDATE dsp_integrations
           SET status = 'operational',
               supported_categories_json = '["songs","albums","artists"]',
               update_frequency = 'Daily',
               last_sync_at = ?,
               error_status = NULL
           WHERE dsp_slug = 'audiomack'`
        ).run(amAlbFetchedAt);
      }
      sources.push({
        name: "Official Audiomack Top 50 Albums: Tanzania",
        count: amAlbums.length,
        note: "Fetched directly from Audiomack API (country=TZ)",
        isStaleWarning: false,
      });
    } catch (amAlbErr) {
      console.error("[pipeline] Audiomack Top Albums TZ sync warning:", amAlbErr);
    }

    // C3. Official Audiomack Top 50 Artists: Tanzania (https://audiomack.com/top/artists, Direct $0)
    try {
      const amArtists = await fetchAudiomackTanzaniaTopArtists(50);
      const amArtFetchedAt = new Date().toISOString();
      for (let i = 0; i < amArtists.length; i++) {
        const item = amArtists[i];
        const artistRow = findOrCreateArtist(db, item.name, {
          hintTanzanian: inferSwahiliOrTzHint(item.name, ""),
        });
        if (item.avatarUrl && !artistRow.image_url) {
          db.prepare("UPDATE artists SET image_url = ?, updated_at = ? WHERE id = ?").run(
            item.avatarUrl,
            amArtFetchedAt,
            artistRow.id
          );
          artistRow.image_url = item.avatarUrl;
        }
        const externalKey = `audiomack::artists::${item.id}`;
        upsertDspMapping(db, {
          dsp: "audiomack",
          entityType: "artist",
          externalKey,
          externalId: item.id,
          externalTitle: item.name,
          externalArtist: item.name,
          externalUrl: item.urlSlug
            ? `https://audiomack.com/${item.urlSlug}`
            : "https://audiomack.com/top/artists",
          artworkUrl: item.avatarUrl || artistRow.image_url,
          canonicalId: artistRow.id,
          confidence: 0.99,
          reason: "Official Audiomack Top Artists Tanzania chart",
        });

        db.prepare(
          `INSERT OR REPLACE INTO dsp_observations (
            observed_date, tracking_week, dsp, chart_kind, external_key,
            rank, movement, metric_value, raw_artist, raw_title,
            artwork_url, external_url, source_url, source_updated_note, fetched_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          observedDate,
          trackingWeek,
          "audiomack",
          "artists",
          externalKey,
          item.rank || i + 1,
          item.movement ?? null,
          item.followersCount,
          item.name,
          item.name,
          item.avatarUrl || artistRow.image_url,
          item.urlSlug
            ? `https://audiomack.com/${item.urlSlug}`
            : "https://audiomack.com/top/artists",
          "https://audiomack.com/top/artists",
          "Official Audiomack Top 50 Artists: Tanzania",
          amArtFetchedAt
        );
        itemsIngested++;
      }

      if (amArtists.length > 0) {
        db.prepare(
          `UPDATE dsp_integrations
           SET last_sync_at = ?, error_status = NULL
           WHERE dsp_slug = 'audiomack'`
        ).run(amArtFetchedAt);
      }
      sources.push({
        name: "Official Audiomack Top 50 Artists: Tanzania",
        count: amArtists.length,
        note: "Fetched directly from Audiomack API (country=TZ)",
        isStaleWarning: false,
      });
    } catch (amArtErr) {
      console.error("[pipeline] Audiomack Top Artists TZ sync warning:", amArtErr);
    }

    // D. Official YouTube Music Top 100 Music Videos Daily (Tanzania) — replaces noisy general mostPopular feed
    try {
      const ytDailyChart = await fetchDirectYouTubeMusicTanzaniaChart("youtube_videos_daily_tz");
      if (ytDailyChart.entries.length > 0) {
        const fetchedAt = new Date().toISOString();
        for (const item of ytDailyChart.entries) {
          const baseLow = item.artist.toLowerCase();
          const extraFeats = item.featuredArtists.filter(
            (f) => f && !baseLow.includes(f.toLowerCase())
          );
          const artistCredit =
            extraFeats.length > 0 ? `${item.artist} feat. ${extraFeats.join(", ")}` : item.artist;
          const externalKey = `youtube_daily_tz::songs::${item.videoId || item.rank}`;

          const { song, confidence, reason } = resolveSongCandidate(db, artistCredit, item.title, {
            artworkUrl: item.thumbnailUrl,
          });
          const mapRes = upsertDspMapping(db, {
            dsp: "youtube_trending",
            entityType: "song",
            externalKey,
            externalId: item.videoId || String(item.rank),
            externalTitle: item.title,
            externalArtist: artistCredit,
            externalUrl: item.videoUrl,
            artworkUrl: item.thumbnailUrl,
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
            item.rank,
            "=",
            item.views,
            null,
            null,
            null,
            artistCredit,
            item.title,
            item.thumbnailUrl,
            item.videoUrl,
            "https://charts.youtube.com/charts/TopVideos/tz/daily",
            "YouTube Top 100 Music Videos Daily TZ (Live)",
            fetchedAt
          );
          itemsIngested++;
        }
        db.prepare(
          "UPDATE dsp_integrations SET status = 'operational', last_sync_at = ?, error_status = NULL WHERE dsp_slug = 'youtube'"
        ).run(fetchedAt);
        sources.push({
          name: "YouTube Top 100 Music Videos Daily TZ (Live)",
          count: ytDailyChart.entries.length,
          note: "Fetched directly from YouTube Music Tanzania charts",
          isStaleWarning: false,
        });
      }
    } catch (ytDailyErr) {
      console.error("[pipeline] YouTube Daily Videos TZ sync warning:", ytDailyErr);
    }

    // D1. Official YouTube Music Top Artists Weekly (Tanzania) -> feeds Flagship Artists official standing
    try {
      const ytArtistsChart = await fetchDirectYouTubeMusicTanzaniaChart("youtube_artists_weekly_tz");
      if (ytArtistsChart.entries.length > 0) {
        const fetchedAt = new Date().toISOString();
        for (const item of ytArtistsChart.entries) {
          const artistRow = findOrCreateArtist(db, item.artist || item.title, {
            hintTanzanian: false,
          });
          const externalKey = `youtube_artists_tz::artists::${item.channelId || item.kgmid || slugify(item.artist || item.title)}`;
          upsertDspMapping(db, {
            dsp: "youtube",
            entityType: "artist",
            externalKey,
            externalId: item.channelId || item.kgmid || slugify(item.artist || item.title),
            externalTitle: item.artist || item.title,
            externalArtist: item.artist || item.title,
            externalUrl: item.videoUrl || "https://charts.youtube.com/charts/TopArtists/tz/weekly",
            artworkUrl: item.thumbnailUrl || artistRow.image_url,
            canonicalId: artistRow.id,
            confidence: 0.96,
            reason: "Official YouTube Music Top Artists Tanzania chart",
          });
          insertObs.run(
            observedDate,
            trackingWeek,
            "youtube",
            "artists",
            externalKey,
            item.rank,
            "=",
            item.views,
            null,
            null,
            null,
            item.artist || item.title,
            item.artist || item.title,
            item.thumbnailUrl || artistRow.image_url,
            item.videoUrl || "https://charts.youtube.com/charts/TopArtists/tz/weekly",
            "https://charts.youtube.com/charts/TopArtists/tz/weekly",
            "Official YouTube Music Top Artists Tanzania",
            fetchedAt
          );
          itemsIngested++;
        }
        sources.push({
          name: "Official YouTube Music Top Artists Tanzania",
          count: ytArtistsChart.entries.length,
          note: "Fetched directly from YouTube Music Tanzania charts",
          isStaleWarning: false,
        });
      }
    } catch (ytArtErr) {
      console.error("[pipeline] YouTube Top Artists TZ sync warning:", ytArtErr);
    }

    // D2. Direct YouTube Official "Trending 20 Tanzania" Playlist (live today's chart + views)
    const ytPlaylistItems = await fetchYouTubeOfficialTanzaniaPlaylist();
    if (ytPlaylistItems.length > 0) {
      const fetchedAt = new Date().toISOString();
      for (const item of ytPlaylistItems) {
        const externalKey = `youtube_official_tz::songs::${item.videoId}`;
        const { song, confidence, reason } = resolveSongCandidate(db, item.artist, item.title, {
          artworkUrl: item.artworkUrl,
        });
        const mapRes = upsertDspMapping(db, {
          dsp: "youtube_trending",
          entityType: "song",
          externalKey,
          externalId: item.videoId,
          externalTitle: item.title,
          externalArtist: item.artist,
          externalUrl: item.externalUrl,
          artworkUrl: item.artworkUrl,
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
          item.rank,
          "=",
          item.views,
          null,
          null,
          null,
          item.artist,
          item.title,
          item.artworkUrl,
          item.externalUrl,
          "https://www.youtube.com/playlist?list=OLAK5uy_lC2yo7wWtJy0Cq1WFPuApx-1Qb2KVTHUg",
          "YouTube Official Trending 20 Tanzania (Live)",
          fetchedAt
        );
        itemsIngested++;
      }
      db.prepare(
        "UPDATE dsp_integrations SET status = 'operational', last_sync_at = ?, error_status = NULL WHERE dsp_slug = 'youtube'"
      ).run(fetchedAt);
      sources.push({
        name: "YouTube Official Trending 20 Tanzania (Live)",
        count: ytPlaylistItems.length,
        note: "Fetched directly from YouTube",
        isStaleWarning: false,
      });
    }

    // D3. Direct YouTube Music Top 100 Songs Tanzania (weekly chart feed)
    try {
      const ytSongsChart = await fetchDirectYouTubeMusicTanzaniaChart("youtube_songs_weekly_tz");
      if (ytSongsChart.entries.length > 0) {
        const fetchedAt = new Date().toISOString();
        for (const item of ytSongsChart.entries) {
          const baseLow = item.artist.toLowerCase();
          const extraFeats = item.featuredArtists.filter(
            (f) => f && !baseLow.includes(f.toLowerCase())
          );
          const artistCredit =
            extraFeats.length > 0 ? `${item.artist} feat. ${extraFeats.join(", ")}` : item.artist;
          const externalKey = `youtube_weekly_tz::songs::${item.videoId || item.rank}`;

          const { song, confidence, reason } = resolveSongCandidate(db, artistCredit, item.title, {
            artworkUrl: item.thumbnailUrl,
          });
          const mapRes = upsertDspMapping(db, {
            dsp: "youtube_weekly",
            entityType: "song",
            externalKey,
            externalId: item.videoId || String(item.rank),
            externalTitle: item.title,
            externalArtist: artistCredit,
            externalUrl: item.videoUrl,
            artworkUrl: item.thumbnailUrl,
            canonicalId: song.id,
            confidence,
            reason,
          });
          if (mapRes.isNew) newMatchesQueued++;

          insertObs.run(
            observedDate,
            trackingWeek,
            "youtube_weekly",
            "songs",
            externalKey,
            item.rank,
            "=",
            item.views,
            null,
            null,
            null,
            artistCredit,
            item.title,
            item.thumbnailUrl,
            item.videoUrl,
            "https://charts.youtube.com/charts/TopSongs/tz/weekly",
            "YouTube Top 100 Songs Tanzania (Live)",
            fetchedAt
          );
          itemsIngested++;
        }
        db.prepare(
          "UPDATE dsp_integrations SET status = 'operational', last_sync_at = ?, error_status = NULL WHERE dsp_slug = 'youtube'"
        ).run(fetchedAt);
        sources.push({
          name: "YouTube Top 100 Songs Tanzania (Live)",
          count: ytSongsChart.entries.length,
          note: "Fetched directly from YouTube Music Tanzania charts",
          isStaleWarning: false,
        });
      }
    } catch (ytSongsErr) {
      console.error("[pipeline] YouTube Top 100 Songs TZ sync warning:", ytSongsErr);
    }

    // E. Artwork enrichment via iTunes TZ Search API
    const missingArtSongs = db
      .prepare(
        `SELECT id, title, artist_credit FROM songs
         WHERE artwork_url IS NULL
         ORDER BY is_tanzanian DESC
         LIMIT 25`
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

    // F. Recompute Weekly and Monthly editions across all charts
    recomputeChartsForWeek(db, trackingWeek);

    // G. Enrich top charting artists & albums with press photos and tracklists
    await enrichCatalogProfiles(db, { artistLimit: 35, albumLimit: 20 });

    // Re-run quick recompute so newly fetched artist photos & album art reflect in chart_entries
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

/**
 * Official Bongo Charts Normalized Platform Ranking Formula (Power Decay Curve):
 * For a DSP chart containing N entries:
 *   Normalized Ranking Points = 100 * (((N + 1 - Rank) / N) ^ 1.8)
 */
export function normalizedRankingPoints(rank: number, totalEntriesN: number): number {
  if (!rank || rank < 1 || totalEntriesN < 1 || rank > totalEntriesN) return 0;
  return Number((100 * Math.pow((totalEntriesN + 1 - rank) / totalEntriesN, 1.8)).toFixed(2));
}

export interface DspScoreDetail {
  apple_music?: {
    rank: number;
    chartSize: number;
    normPoints: number;
    weight: number;
    points: number;
    upstreamMove?: string;
  };
  audiomack?: {
    rank: number;
    chartSize: number;
    normPoints: number;
    weight: number;
    points: number;
    upstreamMove?: string;
  };
  shazam?: {
    rank: number;
    chartSize: number;
    normPoints: number;
    weight: number;
    points: number;
    includedInAggregate: boolean;
    upstreamMove?: string;
  };
  youtube?: {
    rank: number;
    trendingRank?: number;
    weeklyRank?: number;
    streams?: number;
    upstreamPeak?: number;
    upstreamWeeks?: number;
    chartSize: number;
    normPoints: number;
    weight: number;
    freshnessFactor: number;
    points: number;
    lagDampened?: boolean;
  };
  spotify?: {
    rank?: number;
    chartSize?: number;
    popularity?: number;
    normPoints: number;
    weight: number;
    points: number;
  };
}

function parseJsonStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

/**
 * Recomputes Weekly (`period_type = 'weekly'`) and Monthly (`period_type = 'monthly'`)
 * chart editions using the Normalized Platform Ranking Engine.
 */
export function recomputeChartsForWeek(
  db: DatabaseSync = getDb(),
  trackingWeek = getTrackingWeekEndingThursday(new Date()),
  observedDate = new Date().toISOString().slice(0, 10)
): void {
  recomputeChartEdition(db, "daily", observedDate);
  recomputeChartEdition(db, "weekly", trackingWeek);
  const monthKey = trackingWeek.slice(0, 7) || getMonthlyPeriodKey(new Date());
  recomputeChartEdition(db, "monthly", monthKey);
}

export function recomputeAllEditions(db: DatabaseSync = getDb()): void {
  const days = db
    .prepare("SELECT DISTINCT observed_date FROM dsp_observations ORDER BY observed_date ASC")
    .all() as Array<{ observed_date: string }>;
  const weeks = db
    .prepare("SELECT DISTINCT tracking_week FROM dsp_observations ORDER BY tracking_week ASC")
    .all() as Array<{ tracking_week: string }>;

  if (weeks.length === 0) {
    recomputeChartsForWeek(db);
    return;
  }

  for (const d of days) {
    recomputeChartEdition(db, "daily", d.observed_date);
  }

  const months = new Set<string>();
  for (const w of weeks) {
    recomputeChartEdition(db, "weekly", w.tracking_week);
    months.add(w.tracking_week.slice(0, 7));
  }
  for (const m of Array.from(months).sort()) {
    recomputeChartEdition(db, "monthly", m);
  }
}

export function recomputeChartEdition(
  db: DatabaseSync,
  periodType: "daily" | "weekly" | "monthly",
  periodKey: string
): void {
  const now = new Date().toISOString();

  // Load configurable DSP weights and discovery inclusion flags
  const dspConfigs = db
    .prepare(
      "SELECT dsp_slug, platform_weight, is_discovery_platform, include_in_aggregate FROM dsp_integrations"
    )
    .all() as unknown as DspConfigRow[];
  const cfgMap = new Map(dspConfigs.map((c) => [c.dsp_slug, c]));

  const wApple = cfgMap.get("apple_music")?.platform_weight ?? 0.9;
  const incApple = (cfgMap.get("apple_music")?.include_in_aggregate ?? 1) === 1;

  const wYoutube = cfgMap.get("youtube")?.platform_weight ?? 1.0;
  const incYoutube = (cfgMap.get("youtube")?.include_in_aggregate ?? 1) === 1;

  const wShazam = cfgMap.get("shazam")?.platform_weight ?? 0.45;
  const incShazam = (cfgMap.get("shazam")?.include_in_aggregate ?? 1) === 1;

  const wSpotify = cfgMap.get("spotify")?.platform_weight ?? 0.9;
  const incSpotify = (cfgMap.get("spotify")?.include_in_aggregate ?? 1) === 1;

  const wAudiomack = cfgMap.get("audiomack")?.platform_weight ?? 0.8;
  const incAudiomack = (cfgMap.get("audiomack")?.include_in_aggregate ?? 1) === 1;

  const obsQuery =
    periodType === "daily"
      ? `SELECT o.*, m.canonical_id, m.status as mapping_status, m.entity_type
         FROM dsp_observations o
         INNER JOIN dsp_mappings m
           ON m.dsp = o.dsp AND m.external_key = o.external_key
         WHERE o.observed_date = ?
           AND m.status != 'rejected'
           AND m.canonical_id IS NOT NULL
         ORDER BY CASE WHEN o.source_url LIKE '%rss.marketingtools.apple.com%' THEN 0 ELSE 1 END ASC, o.fetched_at DESC`
      : periodType === "weekly"
      ? `SELECT o.*, m.canonical_id, m.status as mapping_status, m.entity_type
         FROM dsp_observations o
         INNER JOIN dsp_mappings m
           ON m.dsp = o.dsp AND m.external_key = o.external_key
         WHERE o.tracking_week = ?
           AND m.status != 'rejected'
           AND m.canonical_id IS NOT NULL
         ORDER BY o.observed_date DESC`
      : `SELECT o.*, m.canonical_id, m.status as mapping_status, m.entity_type
         FROM dsp_observations o
         INNER JOIN dsp_mappings m
           ON m.dsp = o.dsp AND m.external_key = o.external_key
         WHERE SUBSTR(o.observed_date, 1, 7) = ?
           AND m.status != 'rejected'
           AND m.canonical_id IS NOT NULL
         ORDER BY o.observed_date DESC`;

  const rawObs = db.prepare(obsQuery).all(periodKey) as Array<{
    dsp: string;
    chart_kind: string;
    external_key: string;
    rank: number | null;
    movement: string | null;
    metric_value: number | null;
    upstream_peak: number | null;
    upstream_weeks: number | null;
    source_updated_note: string | null;
    canonical_id: string;
    mapping_status: string;
    entity_type: string;
  }>;

  // Deduplicate observations by (dsp, chart_kind, external_key), keeping best/latest observation in period
  const dedupedByKey = new Map<string, (typeof rawObs)[number]>();
  for (const row of rawObs) {
    const k = `${row.dsp}|${row.chart_kind}|${row.external_key}`;
    const prev = dedupedByKey.get(k);
    if (!prev) {
      dedupedByKey.set(k, row);
    } else if (periodType !== "daily" && row.rank && (!prev.rank || row.rank < prev.rank)) {
      // For weekly/monthly aggregation, best peak rank achieved in the period represents standing
      dedupedByKey.set(k, row);
    }
  }
  const dedupedObs = Array.from(dedupedByKey.values());

  // Determine actual chart depth N per DSP source so Normalized Ranking Points = 100 * ((N + 1 - Rank) / N)
  const maxRankBySource = new Map<string, number>();
  for (const row of dedupedObs) {
    if (!row.rank) continue;
    const sk = `${row.dsp}:${row.chart_kind}`;
    maxRankBySource.set(sk, Math.max(maxRankBySource.get(sk) ?? 0, row.rank));
  }
  const nAppleSongs = Math.max(100, maxRankBySource.get("apple_music:songs") ?? 120);
  const nAppleAlbums = Math.max(50, maxRankBySource.get("apple_music:albums") ?? 120);
  const nShazamSongs = Math.max(100, maxRankBySource.get("shazam:songs") ?? 120);
  const nYtTrending = Math.max(30, maxRankBySource.get("youtube_trending:songs") ?? 30);
  const nYtWeekly = Math.max(100, maxRankBySource.get("youtube_weekly:songs") ?? 100);
  const nSpotifySongs = Math.max(50, maxRankBySource.get("spotify:songs") ?? 50);
  const nSpotifyAlbums = Math.max(50, maxRankBySource.get("spotify:albums") ?? 50);

  // 1. Aggregate per canonical SONG (deduplicating multiple entries on the same DSP)
  const songScores = new Map<
    string,
    {
      breakdown: DspScoreDetail;
      allApproved: boolean;
    }
  >();

  for (const obs of dedupedObs) {
    if (obs.entity_type !== "song") continue;
    let entry = songScores.get(obs.canonical_id);
    if (!entry) {
      entry = { breakdown: {}, allApproved: true };
      songScores.set(obs.canonical_id, entry);
    }
    if (obs.mapping_status !== "approved") {
      entry.allApproved = false;
    }

    if (obs.dsp === "apple_music" && obs.rank) {
      const normPts = normalizedRankingPoints(obs.rank, nAppleSongs);
      const weighted = Number((wApple * normPts).toFixed(2));
      if (
        !entry.breakdown.apple_music ||
        (periodType !== "daily" && obs.rank < entry.breakdown.apple_music.rank)
      ) {
        entry.breakdown.apple_music = {
          rank: obs.rank,
          chartSize: nAppleSongs,
          normPoints: normPts,
          weight: wApple,
          points: weighted,
          upstreamMove: obs.movement ?? undefined,
        };
      }
    } else if (obs.dsp === "audiomack" && obs.rank && incAudiomack) {
      const normPts = normalizedRankingPoints(obs.rank, 100);
      const weighted = Number((wAudiomack * normPts).toFixed(2));
      if (
        !entry.breakdown.audiomack ||
        (periodType !== "daily" && obs.rank < entry.breakdown.audiomack.rank)
      ) {
        entry.breakdown.audiomack = {
          rank: obs.rank,
          chartSize: 100,
          normPoints: normPts,
          weight: wAudiomack,
          points: weighted,
        };
      }
    } else if (obs.dsp === "shazam" && obs.rank) {
      const normPts = normalizedRankingPoints(obs.rank, nShazamSongs);
      const weighted = Number((wShazam * normPts).toFixed(2));
      if (
        !entry.breakdown.shazam ||
        (periodType !== "daily" && obs.rank < entry.breakdown.shazam.rank)
      ) {
        entry.breakdown.shazam = {
          rank: obs.rank,
          chartSize: nShazamSongs,
          normPoints: normPts,
          weight: wShazam,
          points: weighted,
          includedInAggregate: incShazam,
          upstreamMove: obs.movement ?? undefined,
        };
      }
    } else if (obs.dsp === "youtube_trending" && obs.rank) {
      const normPts = normalizedRankingPoints(obs.rank, nYtTrending);
      const weighted = Number((wYoutube * normPts).toFixed(2));
      const prev = entry.breakdown.youtube;
      if (!prev) {
        entry.breakdown.youtube = {
          rank: obs.rank,
          trendingRank: obs.rank,
          streams: obs.metric_value ?? undefined,
          chartSize: nYtTrending,
          normPoints: normPts,
          weight: wYoutube,
          freshnessFactor: 1.0,
          points: weighted,
          lagDampened: false,
        };
      } else {
        prev.trendingRank = prev.trendingRank ? Math.min(prev.trendingRank, obs.rank) : obs.rank;
        if (weighted > prev.points) {
          prev.rank = obs.rank;
          prev.chartSize = nYtTrending;
          prev.normPoints = normPts;
          prev.freshnessFactor = 1.0;
          prev.points = weighted;
        }
      }
    } else if (obs.dsp === "youtube_weekly" && obs.rank) {
      const isLagging = Boolean(obs.source_updated_note?.includes("upstream lag"));
      const freshness = isLagging ? 0.6 : 1.0;
      const normPts = normalizedRankingPoints(obs.rank, nYtWeekly);
      const weighted = Number((wYoutube * normPts * freshness).toFixed(2));
      const prev = entry.breakdown.youtube;
      if (!prev) {
        entry.breakdown.youtube = {
          rank: obs.rank,
          weeklyRank: obs.rank,
          streams: obs.metric_value ?? undefined,
          upstreamPeak: obs.upstream_peak ?? undefined,
          upstreamWeeks: obs.upstream_weeks ?? undefined,
          chartSize: nYtWeekly,
          normPoints: normPts,
          weight: wYoutube,
          freshnessFactor: freshness,
          points: weighted,
          lagDampened: isLagging,
        };
      } else {
        prev.weeklyRank = prev.weeklyRank ? Math.min(prev.weeklyRank, obs.rank) : obs.rank;
        prev.streams = obs.metric_value ?? prev.streams;
        prev.upstreamPeak = obs.upstream_peak ?? prev.upstreamPeak;
        prev.upstreamWeeks = obs.upstream_weeks ?? prev.upstreamWeeks;
        prev.lagDampened = prev.lagDampened || isLagging;
        if (weighted > prev.points) {
          prev.rank = obs.rank;
          prev.chartSize = nYtWeekly;
          prev.normPoints = normPts;
          prev.freshnessFactor = freshness;
          prev.points = weighted;
        }
      }
    } else if (obs.dsp === "spotify" && obs.rank && obs.chart_kind === "songs") {
      const normPts = normalizedRankingPoints(obs.rank, nSpotifySongs);
      const weighted = Number((wSpotify * normPts).toFixed(2));
      if (
        !entry.breakdown.spotify ||
        entry.breakdown.spotify.rank == null ||
        obs.rank < entry.breakdown.spotify.rank
      ) {
        entry.breakdown.spotify = {
          rank: obs.rank,
          chartSize: nSpotifySongs,
          normPoints: normPts,
          weight: wSpotify,
          points: weighted,
        };
      }
    } else if (obs.dsp === "spotify" && obs.metric_value != null) {
      const normPts = Math.min(100, Math.max(0, Number(obs.metric_value)));
      const weighted = Number((wSpotify * normPts).toFixed(2));
      if (
        !entry.breakdown.spotify ||
        (entry.breakdown.spotify.rank == null && weighted > entry.breakdown.spotify.points)
      ) {
        entry.breakdown.spotify = {
          popularity: normPts,
          normPoints: normPts,
          weight: wSpotify,
          points: weighted,
        };
      }
    }
  }

  const allSongs = db.prepare("SELECT * FROM songs").all() as unknown as SongRow[];
  const songById = new Map(allSongs.map((s) => [s.id, s]));

  for (const [songId, score] of songScores.entries()) {
    const song = songById.get(songId);
    if (song?.spotify_popularity && !score.breakdown.spotify) {
      const normPts = Math.min(100, Math.max(0, song.spotify_popularity));
      score.breakdown.spotify = {
        popularity: normPts,
        normPoints: normPts,
        weight: wSpotify,
        points: Number((wSpotify * normPts).toFixed(2)),
      };
    }
  }

  // 2. Aggregate per canonical ALBUM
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
      const normPts = normalizedRankingPoints(obs.rank, nAppleAlbums);
      const weighted = Number((wApple * normPts).toFixed(2));
      if (!entry.breakdown.apple_music || obs.rank < entry.breakdown.apple_music.rank) {
        entry.breakdown.apple_music = {
          rank: obs.rank,
          chartSize: nAppleAlbums,
          normPoints: normPts,
          weight: wApple,
          points: weighted,
          upstreamMove: obs.movement ?? undefined,
        };
      }
    } else if (obs.dsp === "audiomack" && obs.rank && incAudiomack) {
      const nAudiomackAlbums = Math.max(50, maxRankBySource.get("audiomack:albums") ?? 50);
      const normPts = normalizedRankingPoints(obs.rank, nAudiomackAlbums);
      const weighted = Number((wAudiomack * normPts).toFixed(2));
      if (!entry.breakdown.audiomack || obs.rank < entry.breakdown.audiomack.rank) {
        entry.breakdown.audiomack = {
          rank: obs.rank,
          chartSize: nAudiomackAlbums,
          normPoints: normPts,
          weight: wAudiomack,
          points: weighted,
          upstreamMove: obs.movement ?? undefined,
        };
      }
    } else if (obs.dsp === "spotify" && obs.rank && obs.chart_kind === "albums" && incSpotify) {
      const normPts = normalizedRankingPoints(obs.rank, nSpotifyAlbums);
      const weighted = Number((wSpotify * normPts).toFixed(2));
      if (
        !entry.breakdown.spotify ||
        entry.breakdown.spotify.rank == null ||
        obs.rank < entry.breakdown.spotify.rank
      ) {
        entry.breakdown.spotify = {
          rank: obs.rank,
          chartSize: nSpotifyAlbums,
          normPoints: normPts,
          weight: wSpotify,
          points: weighted,
        };
      }
    }
  }

  const allAlbums = db.prepare("SELECT * FROM albums").all() as unknown as AlbumRow[];
  const albumById = new Map(allAlbums.map((a) => [a.id, a]));

  const allArtists = db.prepare("SELECT * FROM artists").all() as unknown as ArtistRow[];
  const artistById = new Map(allArtists.map((a) => [a.id, a]));
  const artistByNorm = new Map(allArtists.map((a) => [a.normalized_name, a]));

  // Check if a prior edition exists for this periodType
  const priorEditionRow = db
    .prepare(
      `SELECT DISTINCT tracking_week
       FROM chart_entries
       WHERE period_type = ? AND tracking_week < ?
       ORDER BY tracking_week DESC
       LIMIT 1`
    )
    .get(periodType, periodKey) as { tracking_week: string } | undefined;
  const globalHasPrior = Boolean(priorEditionRow);

  // Upsert chart_editions metadata
  const bounds =
    periodType === "daily"
      ? { start: periodKey, end: periodKey }
      : periodType === "weekly"
      ? { start: getWeekStartFriday(periodKey), end: periodKey }
      : getMonthBounds(periodKey);
  const publicationDate =
    periodType === "daily"
      ? periodKey
      : periodType === "weekly"
      ? bounds.start
      : bounds.end;
  const todayIso = now.slice(0, 10);
  const existingEdition = db
    .prepare("SELECT edition_status FROM chart_editions WHERE period_type = ? AND period_key = ?")
    .get(periodType, periodKey) as { edition_status: string } | undefined;
  const defaultStatus =
    existingEdition?.edition_status === "finalized"
      ? "finalized"
      : todayIso > bounds.end
      ? "finalized"
      : "preliminary";

  db.prepare(
    `INSERT INTO chart_editions (
      id, period_type, period_key, reporting_start, reporting_end,
      publication_date, last_updated_at, edition_status, has_prior_edition
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(period_type, period_key) DO UPDATE SET
      reporting_start = excluded.reporting_start,
      reporting_end = excluded.reporting_end,
      publication_date = excluded.publication_date,
      last_updated_at = excluded.last_updated_at,
      has_prior_edition = excluded.has_prior_edition`
  ).run(
    `${periodType}::${periodKey}`,
    periodType,
    periodKey,
    bounds.start,
    bounds.end,
    publicationDate,
    now,
    defaultStatus,
    globalHasPrior ? 1 : 0
  );

  // Helper to persist a ranked chart list with strict historical integrity and category cap (100 Songs, 50 Albums, 50 Artists)
  const saveChart = (
    chartSlug: string,
    scope: "tanzanian" | "all_tz",
    entityType: "song" | "album" | "artist",
    maxLimit: 100 | 50 | 25,
    items: Array<{
      canonicalId: string;
      primaryArtistId: string | null;
      displayTitle: string;
      displayArtist: string;
      mainArtist: string;
      featuredArtists: string[];
      artworkUrl: string | null;
      isTanzanian: number;
      verifiedMatch: number;
      dspCount: number;
      totalPoints: number;
      breakdown: Record<string, unknown>;
    }>
  ) => {
    const priorRows = db
      .prepare(
        `SELECT canonical_id, tracking_week, rank, peak_rank, weeks_on_chart
         FROM chart_entries
         WHERE period_type = ? AND chart_slug = ? AND scope = ? AND tracking_week < ?
         ORDER BY tracking_week DESC`
      )
      .all(periodType, chartSlug, scope, periodKey) as Array<{
      canonical_id: string;
      tracking_week: string;
      rank: number;
      peak_rank: number;
      weeks_on_chart: number;
    }>;

    const hasPriorForChart = priorRows.length > 0;
    const latestPriorKey = priorRows[0]?.tracking_week ?? null;
    const historyByEntity = new Map<
      string,
      { lastRank: number | null; bestPeak: number; totalPeriods: number }
    >();

    for (const r of priorRows) {
      let h = historyByEntity.get(r.canonical_id);
      if (!h) {
        h = {
          lastRank: r.tracking_week === latestPriorKey ? r.rank : null,
          bestPeak: r.peak_rank,
          totalPeriods: 0,
        };
        historyByEntity.set(r.canonical_id, h);
      }
      h.bestPeak = Math.min(h.bestPeak, r.rank, r.peak_rank);
      h.totalPeriods += 1;
    }

    db.prepare(
      "DELETE FROM chart_entries WHERE period_type = ? AND tracking_week = ? AND chart_slug = ? AND scope = ?"
    ).run(periodType, periodKey, chartSlug, scope);

    const insertEntry = db.prepare(`
      INSERT INTO chart_entries (
        period_type, tracking_week, chart_slug, scope, rank, last_week_rank, peak_rank,
        weeks_on_chart, movement_type, movement_delta, has_history, entity_type,
        canonical_id, primary_artist_id, display_title, display_artist,
        main_artist, featured_artists_json, artwork_url,
        is_tanzanian, verified_match, dsp_count, total_points,
        dsp_breakdown_json, computed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const capped = items.slice(0, maxLimit);
    capped.forEach((item, index) => {
      const rank = index + 1;
      const hist = historyByEntity.get(item.canonicalId);
      const lastRank = hasPriorForChart ? hist?.lastRank ?? null : null;
      const peakRank = hist ? Math.min(hist.bestPeak, rank) : rank;
      const periodsOnChart = (hist?.totalPeriods ?? 0) + 1;

      let movementType = hasPriorForChart ? "new" : "inaugural";
      let movementDelta: number | null = null;

      if (hasPriorForChart) {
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

      insertEntry.run(
        periodType,
        periodKey,
        chartSlug,
        scope,
        rank,
        lastRank,
        peakRank,
        periodsOnChart,
        movementType,
        movementDelta,
        hasPriorForChart ? 1 : 0,
        entityType,
        item.canonicalId,
        item.primaryArtistId,
        item.displayTitle,
        item.displayArtist,
        item.mainArtist,
        JSON.stringify(item.featuredArtists),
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

  for (const scope of ["all_tz", "tanzanian"] as const) {
    // --- A. SONGS (Top 100) ---
    const songCandidates = [];
    for (const [songId, score] of songScores.entries()) {
      const song = songById.get(songId);
      if (!song) continue;
      if (scope === "tanzanian" && song.is_tanzanian !== 1) continue;

      const b = score.breakdown;
      const leadArtist = artistById.get(song.primary_artist_id);
      const mainArtistName =
        leadArtist?.name || extractArtistsFromCredit(song.artist_credit).leadArtist;
      const featuredNames = parseJsonStringArray(song.featured_artist_names);

      const eligiblePoints =
        (incApple ? b.apple_music?.points ?? 0 : 0) +
        (incAudiomack ? b.audiomack?.points ?? 0 : 0) +
        (incYoutube ? b.youtube?.points ?? 0 : 0) +
        (incShazam ? b.shazam?.points ?? 0 : 0) +
        (incSpotify ? b.spotify?.points ?? 0 : 0);

      const activeDspCount =
        (b.apple_music ? 1 : 0) +
        (b.audiomack ? 1 : 0) +
        (b.youtube ? 1 : 0) +
        (b.shazam ? 1 : 0) +
        (b.spotify ? 1 : 0);

      if (activeDspCount === 0) continue;

      songCandidates.push({
        song,
        canonicalId: song.id,
        primaryArtistId: song.primary_artist_id,
        displayTitle: song.title,
        displayArtist: song.artist_credit,
        mainArtist: mainArtistName,
        featuredArtists: featuredNames,
        artworkUrl: song.artwork_url,
        isTanzanian: song.is_tanzanian,
        verifiedMatch: score.allApproved ? 1 : 0,
        dspCount: activeDspCount,
        totalPoints: eligiblePoints,
        breakdown: b as Record<string, unknown>,
      });
    }

    const allDspSongs = songCandidates
      .filter((c) => c.totalPoints > 0)
      .sort((a, b) => b.totalPoints - a.totalPoints || b.dspCount - a.dspCount);

    saveChart("all_dsp_songs", scope, "song", 50, allDspSongs);
    saveChart("overall_songs", scope, "song", 50, allDspSongs);

    // Individual DSP Song Charts (Top 100)
    const appleSongs = songCandidates
      .filter((c) => Boolean((c.breakdown as DspScoreDetail).apple_music))
      .sort(
        (a, b) =>
          ((a.breakdown as DspScoreDetail).apple_music?.rank ?? 999) -
          ((b.breakdown as DspScoreDetail).apple_music?.rank ?? 999)
      )
      .map((c) => ({
        ...c,
        dspCount: 1,
        totalPoints: (c.breakdown as DspScoreDetail).apple_music?.normPoints ?? 0,
      }));
    saveChart("apple_music_songs", scope, "song", 50, appleSongs);

    const ytRaw = songCandidates.filter((c) => Boolean((c.breakdown as DspScoreDetail).youtube));
    const ytSeenKeys = new Set<string>();
    const ytSongs = ytRaw
      .sort((a, b) => {
        const aYt = (a.breakdown as DspScoreDetail).youtube;
        const bYt = (b.breakdown as DspScoreDetail).youtube;
        if (periodType === "daily") {
          const aHasTrend = aYt?.trendingRank != null ? 1 : 0;
          const bHasTrend = bYt?.trendingRank != null ? 1 : 0;
          if (bHasTrend !== aHasTrend) return bHasTrend - aHasTrend;
          if (aHasTrend && bHasTrend) {
            return (aYt?.trendingRank ?? 999) - (bYt?.trendingRank ?? 999);
          }
          const aHasWk = aYt?.weeklyRank != null ? 1 : 0;
          const bHasWk = bYt?.weeklyRank != null ? 1 : 0;
          if (bHasWk !== aHasWk) return bHasWk - aHasWk;
          if (aHasWk && bHasWk && (aYt?.weeklyRank ?? 999) !== (bYt?.weeklyRank ?? 999)) {
            return (aYt?.weeklyRank ?? 999) - (bYt?.weeklyRank ?? 999);
          }
        } else {
          const aHasWk = aYt?.weeklyRank != null ? 1 : 0;
          const bHasWk = bYt?.weeklyRank != null ? 1 : 0;
          if (bHasWk !== aHasWk) return bHasWk - aHasWk;
          if (aHasWk && bHasWk && (aYt?.weeklyRank ?? 999) !== (bYt?.weeklyRank ?? 999)) {
            return (aYt?.weeklyRank ?? 999) - (bYt?.weeklyRank ?? 999);
          }
          const aHasTrend = aYt?.trendingRank != null ? 1 : 0;
          const bHasTrend = bYt?.trendingRank != null ? 1 : 0;
          if (bHasTrend !== aHasTrend) return bHasTrend - aHasTrend;
          if (aHasTrend && bHasTrend) {
            return (aYt?.trendingRank ?? 999) - (bYt?.trendingRank ?? 999);
          }
        }
        const aViews = aYt?.streams ?? 0;
        const bViews = bYt?.streams ?? 0;
        if (bViews !== aViews) return bViews - aViews;
        return (bYt?.points ?? 0) - (aYt?.points ?? 0);
      })
      .filter((c) => {
        const key = `${normalizeTitle(c.displayTitle)}::${normalizeArtistName(c.displayArtist.split(/feat\.|ft\.|,/i)[0] || c.displayArtist)}`;
        if (ytSeenKeys.has(key)) return false;
        ytSeenKeys.add(key);
        return true;
      })
      .map((c) => ({
        ...c,
        dspCount: 1,
        totalPoints: (c.breakdown as DspScoreDetail).youtube?.normPoints ?? 0,
      }));
    saveChart("youtube_songs", scope, "song", 50, ytSongs);

    const shazamSongs = songCandidates
      .filter((c) => Boolean((c.breakdown as DspScoreDetail).shazam))
      .sort(
        (a, b) =>
          ((a.breakdown as DspScoreDetail).shazam?.rank ?? 999) -
          ((b.breakdown as DspScoreDetail).shazam?.rank ?? 999)
      )
      .map((c) => ({
        ...c,
        dspCount: 1,
        totalPoints: (c.breakdown as DspScoreDetail).shazam?.normPoints ?? 0,
      }));
    if (shazamSongs.length > 0) {
      saveChart("shazam_songs", scope, "song", 50, shazamSongs);
    }

    const spSongs = songCandidates
      .filter((c) => Boolean((c.breakdown as DspScoreDetail).spotify))
      .sort((a, b) => {
        const aSp = (a.breakdown as DspScoreDetail).spotify;
        const bSp = (b.breakdown as DspScoreDetail).spotify;
        const aHasRank = aSp?.rank != null;
        const bHasRank = bSp?.rank != null;
        if (aHasRank !== bHasRank) return aHasRank ? -1 : 1;
        if (aHasRank && bHasRank) return (aSp!.rank ?? 999) - (bSp!.rank ?? 999);
        return (bSp?.popularity ?? 0) - (aSp?.popularity ?? 0);
      })
      .map((c) => ({
        ...c,
        dspCount: 1,
        totalPoints: (c.breakdown as DspScoreDetail).spotify?.normPoints ?? 0,
      }));
    if (spSongs.length > 0) {
      saveChart("spotify_songs", scope, "song", 50, spSongs);
    }

    const audiomackSongs = songCandidates
      .filter((c) => Boolean((c.breakdown as DspScoreDetail).audiomack))
      .sort(
        (a, b) =>
          ((a.breakdown as DspScoreDetail).audiomack?.rank ?? 999) -
          ((b.breakdown as DspScoreDetail).audiomack?.rank ?? 999)
      )
      .map((c) => ({
        ...c,
        dspCount: 1,
        totalPoints: (c.breakdown as DspScoreDetail).audiomack?.normPoints ?? 0,
      }));
    if (audiomackSongs.length > 0) {
      saveChart("audiomack_songs", scope, "song", 50, audiomackSongs);
    }

    // --- B. ALBUMS / EPs (Top 50) ---
    const albumCandidates = [];
    for (const [albumId, score] of albumScores.entries()) {
      const album = albumById.get(albumId);
      if (!album) continue;
      if (scope === "tanzanian" && album.is_tanzanian !== 1) continue;

      const appleScore = incApple ? score.breakdown.apple_music?.points ?? 0 : 0;
      const appleNorm = score.breakdown.apple_music?.normPoints ?? 0;
      const audiomackScore = incAudiomack ? score.breakdown.audiomack?.points ?? 0 : 0;
      const audiomackNorm = score.breakdown.audiomack?.normPoints ?? 0;
      const spotifyScore = incSpotify ? score.breakdown.spotify?.points ?? 0 : 0;
      const spotifyNorm = score.breakdown.spotify?.normPoints ?? 0;
      const activeAlbumDsps =
        (score.breakdown.apple_music ? 1 : 0) +
        (score.breakdown.audiomack ? 1 : 0) +
        (score.breakdown.spotify ? 1 : 0);
      if (activeAlbumDsps === 0) continue;

      const leadArtist = artistById.get(album.primary_artist_id);
      const mainArtistName =
        leadArtist?.name || extractArtistsFromCredit(album.artist_credit).leadArtist;
      const featuredNames = parseJsonStringArray(album.featured_artist_names);

      albumCandidates.push({
        album,
        canonicalId: album.id,
        primaryArtistId: album.primary_artist_id,
        displayTitle: album.title,
        displayArtist: album.artist_credit,
        mainArtist: mainArtistName,
        featuredArtists: featuredNames,
        artworkUrl: album.artwork_url,
        isTanzanian: album.is_tanzanian,
        verifiedMatch: score.allApproved ? 1 : 0,
        dspCount: activeAlbumDsps,
        totalPoints: Number((appleScore + audiomackScore + spotifyScore).toFixed(2)),
        appleNormPoints: appleNorm,
        appleRank: score.breakdown.apple_music?.rank ?? 999,
        audiomackNormPoints: audiomackNorm,
        audiomackRank: score.breakdown.audiomack?.rank ?? 999,
        spotifyNormPoints: spotifyNorm,
        spotifyRank: score.breakdown.spotify?.rank ?? 999,
        breakdown: {
          ...score.breakdown,
          albumType: album.album_type || "Album",
          editionTag: album.edition_tag,
        } as Record<string, unknown>,
      });
    }

    const flagshipAlbums = [...albumCandidates].sort(
      (a, b) =>
        b.totalPoints - a.totalPoints ||
        b.dspCount - a.dspCount ||
        Math.min(a.appleRank, a.audiomackRank, a.spotifyRank) -
          Math.min(b.appleRank, b.audiomackRank, b.spotifyRank)
    );
    saveChart("all_dsp_albums", scope, "album", 50, flagshipAlbums);
    saveChart("overall_albums", scope, "album", 50, flagshipAlbums);

    const appleAlbums = albumCandidates
      .filter((c) => Boolean((c.breakdown as DspScoreDetail).apple_music))
      .sort((a, b) => a.appleRank - b.appleRank)
      .map((c) => ({ ...c, dspCount: 1, totalPoints: c.appleNormPoints }));
    saveChart("apple_music_albums", scope, "album", 50, appleAlbums);

    const audiomackAlbums = albumCandidates
      .filter((c) => Boolean((c.breakdown as DspScoreDetail).audiomack))
      .sort((a, b) => a.audiomackRank - b.audiomackRank)
      .map((c) => ({ ...c, dspCount: 1, totalPoints: c.audiomackNormPoints }));
    if (audiomackAlbums.length > 0) {
      saveChart("audiomack_albums", scope, "album", 50, audiomackAlbums);
    }

    const spotifyAlbums = albumCandidates
      .filter((c) => Boolean((c.breakdown as DspScoreDetail).spotify))
      .sort((a, b) => a.spotifyRank - b.spotifyRank)
      .map((c) => ({ ...c, dspCount: 1, totalPoints: c.spotifyNormPoints }));
    if (spotifyAlbums.length > 0) {
      saveChart("spotify_albums", scope, "album", 50, spotifyAlbums);
    }

    // --- C. ARTISTS (All-DSP Top 50 + Individual DSP Top 50) ---
    const buildArtistChart = (
      mode: "all_dsp" | "apple_music" | "audiomack" | "youtube" | "shazam" | "spotify"
    ) => {
      const artistAgg = new Map<
        string,
        {
          artist: ArtistRow;
          songScoreList: number[];
          albumScoreList: number[];
          standingPoints: number;
          standingByDsp: Record<string, { rank: number; points: number }>;
          chartingSongs: number;
          chartingAlbums: number;
          dsps: Set<string>;
          fallbackArtwork: string | null;
          allVerified: boolean;
          youtubeViews: number;
          bestRankOnDsp: number;
        }
      >();

      const ensureAgg = (art: ArtistRow, artwork: string | null) => {
        let agg = artistAgg.get(art.id);
        if (!agg) {
          agg = {
            artist: art,
            songScoreList: [],
            albumScoreList: [],
            standingPoints: 0,
            standingByDsp: {},
            chartingSongs: 0,
            chartingAlbums: 0,
            dsps: new Set(),
            fallbackArtwork: artwork,
            allVerified: true,
            youtubeViews: 0,
            bestRankOnDsp: 999,
          };
          artistAgg.set(art.id, agg);
        }
        return agg;
      };

      const credit = (
        art: ArtistRow,
        pts: number,
        kind: "song" | "album",
        dsps: string[],
        artwork: string | null,
        verified: boolean,
        extra: { ytViews?: number; dspRank?: number } = {}
      ) => {
        if (pts <= 0) return;
        if (scope === "tanzanian" && art.is_tanzanian !== 1) return;
        const agg = ensureAgg(art, artwork);
        if (kind === "song") {
          agg.songScoreList.push(pts);
          agg.chartingSongs += 1;
        } else {
          agg.albumScoreList.push(pts);
          agg.chartingAlbums += 1;
        }
        for (const d of dsps) agg.dsps.add(d);
        if (!agg.fallbackArtwork && artwork) agg.fallbackArtwork = artwork;
        if (!verified) agg.allVerified = false;
        if (extra.ytViews) agg.youtubeViews += extra.ytViews;
        if (extra.dspRank && extra.dspRank < agg.bestRankOnDsp) {
          agg.bestRankOnDsp = extra.dspRank;
        }
      };

      for (const [songId, score] of songScores.entries()) {
        const song = songById.get(songId);
        if (!song) continue;
        const b = score.breakdown;

        let pts = 0;
        let dsps: string[] = [];
        let dspRank: number | undefined;
        const ytViews = b.youtube?.streams ?? 0;

        if (mode === "all_dsp") {
          pts =
            (incApple ? b.apple_music?.points ?? 0 : 0) +
            (incAudiomack ? b.audiomack?.points ?? 0 : 0) +
            (incYoutube ? b.youtube?.points ?? 0 : 0) +
            (incShazam ? b.shazam?.points ?? 0 : 0) +
            (incSpotify ? b.spotify?.points ?? 0 : 0);
          dsps = Object.keys(b);
        } else if (mode === "apple_music" && b.apple_music) {
          pts = b.apple_music.normPoints;
          dsps = ["apple_music"];
          dspRank = b.apple_music.rank;
        } else if (mode === "youtube" && b.youtube) {
          pts = b.youtube.normPoints;
          dsps = ["youtube"];
          dspRank = b.youtube.rank;
        } else if (mode === "shazam" && b.shazam) {
          pts = b.shazam.normPoints;
          dsps = ["shazam"];
          dspRank = b.shazam.rank;
        } else if (mode === "audiomack" && b.audiomack) {
          pts = b.audiomack.normPoints;
          dsps = ["audiomack"];
          dspRank = b.audiomack.rank;
        } else if (mode === "spotify" && b.spotify) {
          pts = b.spotify.normPoints;
          dsps = ["spotify"];
          dspRank = b.spotify.rank;
        }

        if (pts <= 0) continue;

        const lead = artistById.get(song.primary_artist_id);
        if (lead) {
          credit(lead, pts, "song", dsps, song.artwork_url, score.allApproved, {
            ytViews,
            dspRank,
          });
        }

        const featNames = parseJsonStringArray(song.featured_artist_names);
        for (const fn of featNames) {
          const fa = artistByNorm.get(normalizeArtistName(fn));
          if (fa && fa.id !== song.primary_artist_id) {
            credit(fa, pts * 0.35, "song", dsps, song.artwork_url, score.allApproved, {
              ytViews: Math.round(ytViews * 0.35),
              dspRank,
            });
          }
        }
      }

      if (mode === "all_dsp" || mode === "apple_music" || mode === "spotify" || mode === "audiomack") {
        for (const [albumId, score] of albumScores.entries()) {
          const album = albumById.get(albumId);
          if (!album) continue;
          const b = score.breakdown;
          let pts = 0;
          let dsps: string[] = [];
          let dspRank: number | undefined;

          if (mode === "all_dsp") {
            pts =
              ((incApple ? b.apple_music?.points ?? 0 : 0) +
                (incAudiomack ? b.audiomack?.points ?? 0 : 0) +
                (incSpotify ? b.spotify?.points ?? 0 : 0)) *
              0.5;
            dsps = Object.keys(b);
          } else if (mode === "apple_music" && b.apple_music) {
            pts = b.apple_music.normPoints * 0.5;
            dsps = ["apple_music"];
            dspRank = b.apple_music.rank;
          } else if (mode === "spotify" && b.spotify) {
            pts = b.spotify.normPoints * 0.5;
            dsps = ["spotify"];
            dspRank = b.spotify.rank;
          } else if (mode === "audiomack" && b.audiomack) {
            pts = b.audiomack.normPoints * 0.5;
            dsps = ["audiomack"];
            dspRank = b.audiomack.rank;
          }

          if (pts <= 0) continue;

          const lead = artistById.get(album.primary_artist_id);
          if (lead) {
            credit(lead, pts, "album", dsps, album.artwork_url, score.allApproved, { dspRank });
          }

          const featNames = parseJsonStringArray(album.featured_artist_names);
          for (const fn of featNames) {
            const fa = artistByNorm.get(normalizeArtistName(fn));
            if (fa && fa.id !== album.primary_artist_id) {
              credit(fa, pts * 0.3, "album", dsps, album.artwork_url, score.allApproved);
            }
          }
        }
      }

      // Official Platform Artist Chart Standing bonus (Flagship only: youtube, spotify, audiomack scaled x 2.5)
      if (mode === "all_dsp") {
        const standingWeights: Record<string, { enabled: boolean; weight: number; chartSize: number }> = {
          youtube: {
            enabled: incYoutube,
            weight: wYoutube,
            chartSize: Math.max(50, maxRankBySource.get("youtube:artists") ?? 50),
          },
          spotify: {
            enabled: incSpotify,
            weight: wSpotify,
            chartSize: Math.max(50, maxRankBySource.get("spotify:artists") ?? 50),
          },
          audiomack: {
            enabled: incAudiomack,
            weight: wAudiomack,
            chartSize: Math.max(50, maxRankBySource.get("audiomack:artists") ?? 50),
          },
        };

        for (const obs of dedupedObs) {
          if (obs.entity_type !== "artist" || obs.chart_kind !== "artists" || !obs.rank) continue;
          const sw = standingWeights[obs.dsp];
          if (!sw || !sw.enabled) continue;
          const art = artistById.get(obs.canonical_id);
          if (!art) continue;
          if (scope === "tanzanian" && art.is_tanzanian !== 1) continue;
          const normPts = normalizedRankingPoints(obs.rank, sw.chartSize);
          const pts = Number((sw.weight * normPts * 2.5).toFixed(2));
          const agg = ensureAgg(art, art.image_url);
          const prevDsp = agg.standingByDsp[obs.dsp];
          if (!prevDsp || obs.rank < prevDsp.rank) {
            agg.standingByDsp[obs.dsp] = { rank: obs.rank, points: pts };
          }
          agg.dsps.add(obs.dsp);
          if (obs.rank < agg.bestRankOnDsp) agg.bestRankOnDsp = obs.rank;
        }
        for (const agg of artistAgg.values()) {
          agg.standingPoints = Object.values(agg.standingByDsp).reduce((s, d) => s + d.points, 0);
        }
      }

      return Array.from(artistAgg.values())
        .map((agg) => {
          const sortedSongs = [...agg.songScoreList].sort((a, b) => b - a);
          const sortedAlbums = [...agg.albumScoreList].sort((a, b) => b - a);
          const songPoints = (mode === "all_dsp" ? sortedSongs.slice(0, 8) : sortedSongs).reduce(
            (s, v) => s + v,
            0
          );
          const albumPoints = (mode === "all_dsp" ? sortedAlbums.slice(0, 2) : sortedAlbums).reduce(
            (s, v) => s + v,
            0
          );
          const total = Number((songPoints + albumPoints + agg.standingPoints).toFixed(2));
          return {
            canonicalId: agg.artist.id,
            primaryArtistId: agg.artist.id,
            displayTitle: agg.artist.name,
            displayArtist: `${agg.chartingSongs} Song${
              agg.chartingSongs === 1 ? "" : "s"
            } · ${agg.chartingAlbums} Album${agg.chartingAlbums === 1 ? "" : "s"}`,
            mainArtist: agg.artist.name,
            featuredArtists: [] as string[],
            artworkUrl: agg.artist.image_url || null,
            isTanzanian: agg.artist.is_tanzanian,
            verifiedMatch: agg.allVerified ? 1 : 0,
            dspCount: Math.max(1, agg.dsps.size),
            totalPoints: total,
            breakdown: {
              songPoints: Number(songPoints.toFixed(1)),
              albumPoints: Number(albumPoints.toFixed(1)),
              standingPoints: agg.standingPoints > 0 ? Number(agg.standingPoints.toFixed(1)) : undefined,
              standingByDsp: Object.keys(agg.standingByDsp).length > 0 ? agg.standingByDsp : undefined,
              chartingSongs: agg.chartingSongs,
              chartingAlbums: agg.chartingAlbums,
              dsps: Array.from(agg.dsps),
              youtubeViews: agg.youtubeViews > 0 ? agg.youtubeViews : undefined,
              bestDspRank: agg.bestRankOnDsp < 999 ? agg.bestRankOnDsp : undefined,
            },
          };
        })
        .sort(
          (a, b) =>
            b.totalPoints - a.totalPoints ||
            (b.breakdown.chartingSongs as number) - (a.breakdown.chartingSongs as number)
        );
    };

    const allDspArtists = buildArtistChart("all_dsp");
    saveChart("all_dsp_artists", scope, "artist", 25, allDspArtists);
    saveChart("overall_artists", scope, "artist", 25, allDspArtists);

    saveChart("apple_music_artists", scope, "artist", 25, buildArtistChart("apple_music"));

    const buildOfficialArtistChart = (dsp: "audiomack" | "spotify" | "youtube", weight: number, cap: number) => {
      const obsList = dedupedObs
        .filter((o) => o.dsp === dsp && o.chart_kind === "artists" && o.entity_type === "artist" && o.rank)
        .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
      if (obsList.length === 0) return [];
      const nArt = Math.max(50, maxRankBySource.get(`${dsp}:artists`) ?? 50);
      const seen = new Set<string>();
      const out: Array<{
        canonicalId: string;
        primaryArtistId: string | null;
        displayTitle: string;
        displayArtist: string;
        mainArtist: string;
        featuredArtists: string[];
        artworkUrl: string | null;
        isTanzanian: number;
        verifiedMatch: number;
        dspCount: number;
        totalPoints: number;
        breakdown: Record<string, unknown>;
      }> = [];
      for (const obs of obsList) {
        const art = artistById.get(obs.canonical_id);
        if (!art || seen.has(art.id)) continue;
        if (scope === "tanzanian" && art.is_tanzanian !== 1) continue;
        seen.add(art.id);
        const normPts = normalizedRankingPoints(obs.rank!, nArt);
        out.push({
          canonicalId: art.id,
          primaryArtistId: art.id,
          displayTitle: art.name,
          displayArtist: art.name,
          mainArtist: art.name,
          featuredArtists: [],
          artworkUrl: art.image_url,
          isTanzanian: art.is_tanzanian,
          verifiedMatch: obs.mapping_status === "approved" ? 1 : 0,
          dspCount: 1,
          totalPoints: normPts,
          breakdown: {
            [dsp]: {
              rank: obs.rank!,
              chartSize: nArt,
              normPoints: normPts,
              weight,
              points: Number((weight * normPts).toFixed(2)),
              upstreamMove: obs.movement ?? undefined,
            },
          },
        });
        if (out.length >= cap) break;
      }
      return out;
    };

    const officialAmArtists = buildOfficialArtistChart("audiomack", wAudiomack, 25);
    if (officialAmArtists.length > 0) {
      saveChart("audiomack_artists", scope, "artist", 25, officialAmArtists);
    } else {
      saveChart("audiomack_artists", scope, "artist", 25, buildArtistChart("audiomack"));
    }

    const officialYtArtists = buildOfficialArtistChart("youtube", wYoutube, 25);
    if (officialYtArtists.length > 0) {
      saveChart("youtube_artists", scope, "artist", 25, officialYtArtists);
    } else {
      saveChart("youtube_artists", scope, "artist", 25, buildArtistChart("youtube"));
    }

    const shazamArtists = buildArtistChart("shazam");
    if (shazamArtists.length > 0) {
      saveChart("shazam_artists", scope, "artist", 25, shazamArtists);
    }

    const officialSpArtists = buildOfficialArtistChart("spotify", wSpotify, 25);
    if (officialSpArtists.length > 0) {
      saveChart("spotify_artists", scope, "artist", 25, officialSpArtists);
    } else {
      const spArtists = buildArtistChart("spotify");
      if (spArtists.length > 0) {
        saveChart("spotify_artists", scope, "artist", 25, spArtists);
      }
    }
  }
}
