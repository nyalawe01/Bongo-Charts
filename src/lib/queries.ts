import { getDb } from "./db";
import {
  ChartCategorySlug,
  DspIntegrationRecord,
  getAllDspIntegrations,
  getDspByRouteSlug,
  getEnabledChartDsps,
} from "./dsp-registry";
import {
  getMonthBounds,
  getMonthlyPeriodKey,
  getTrackingWeekEndingThursday,
  getWeekStartFriday,
} from "./normalize";
import { AlbumTrackItem, fetchAlbumTracklistEnrichment, fetchArtistPhotoEnrichment } from "./connectors/catalog-enrichment";
import { DspScoreDetail } from "./pipeline";

export type ChartScope = "tanzanian" | "all_tz";
export type PeriodType = "daily" | "weekly" | "monthly";

export interface HydratedChartEntry {
  id: number;
  period_type: PeriodType;
  tracking_week: string;
  chart_slug: string;
  scope: ChartScope;
  rank: number;
  last_week_rank: number | null;
  peak_rank: number;
  weeks_on_chart: number;
  movement_type: "up" | "down" | "same" | "new" | "re-entry" | "inaugural";
  movement_delta: number | null;
  has_history: boolean;
  entity_type: "song" | "album" | "artist";
  canonical_id: string;
  primary_artist_id: string | null;
  album_id?: string | null;
  display_title: string;
  display_artist: string;
  main_artist: string;
  featured_artists: string[];
  artwork_url: string | null;
  is_tanzanian: number;
  verified_match: number;
  dsp_count: number;
  total_points: number;
  computed_at: string;
  dsp_breakdown: DspScoreDetail & {
    songPoints?: number;
    albumPoints?: number;
    chartingSongs?: number;
    chartingAlbums?: number;
    dsps?: string[];
    youtubeViews?: number;
    bestDspRank?: number;
    albumType?: string;
    editionTag?: string | null;
  };
}

export interface ChartEditionInfo {
  id: string;
  period_type: PeriodType;
  period_key: string;
  reporting_start: string;
  reporting_end: string;
  publication_date: string;
  last_updated_at: string;
  edition_status: "preliminary" | "finalized";
  has_prior_edition: boolean;
}

function parseArray(raw: unknown): string[] {
  if (!raw || typeof raw !== "string") return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

function hydrateEntry(row: Record<string, unknown>, songAlbumLookup?: Map<string, string | null>): HydratedChartEntry {
  const canonicalId = String(row.canonical_id || "");
  return {
    id: Number(row.id),
    period_type: (row.period_type === "monthly" ? "monthly" : "weekly") as PeriodType,
    tracking_week: String(row.tracking_week || ""),
    chart_slug: String(row.chart_slug || ""),
    scope: (row.scope === "all_tz" ? "all_tz" : "tanzanian") as ChartScope,
    rank: Number(row.rank),
    last_week_rank: row.last_week_rank != null ? Number(row.last_week_rank) : null,
    peak_rank: Number(row.peak_rank),
    weeks_on_chart: Number(row.weeks_on_chart || 1),
    movement_type: (row.movement_type as HydratedChartEntry["movement_type"]) || "inaugural",
    movement_delta: row.movement_delta != null ? Number(row.movement_delta) : null,
    has_history: Number(row.has_history || 0) === 1,
    entity_type: (row.entity_type as HydratedChartEntry["entity_type"]) || "song",
    canonical_id: canonicalId,
    primary_artist_id: row.primary_artist_id ? String(row.primary_artist_id) : null,
    album_id: songAlbumLookup?.get(canonicalId) ?? null,
    display_title: String(row.display_title || ""),
    display_artist: String(row.display_artist || ""),
    main_artist: String(row.main_artist || row.display_artist || ""),
    featured_artists: parseArray(row.featured_artists_json),
    artwork_url: row.artwork_url ? String(row.artwork_url) : null,
    is_tanzanian: Number(row.is_tanzanian || 0),
    verified_match: Number(row.verified_match || 0),
    dsp_count: Number(row.dsp_count || 1),
    total_points: Number(row.total_points || 0),
    computed_at: String(row.computed_at || ""),
    dsp_breakdown: JSON.parse(String(row.dsp_breakdown_json || "{}")),
  };
}

export function getNavigationShellData() {
  const db = getDb();
  const enabledDsps = getEnabledChartDsps(db);
  const allDsps = getAllDspIntegrations(db);
  const pendingRow = db
    .prepare("SELECT COUNT(*) as cnt FROM dsp_mappings WHERE status = 'pending'")
    .get() as { cnt: number } | undefined;

  const latestEd = db
    .prepare(
      "SELECT * FROM chart_editions WHERE period_type = 'weekly' ORDER BY period_key DESC LIMIT 1"
    )
    .get() as Record<string, unknown> | undefined;

  return {
    enabledDsps,
    allDsps,
    pendingMatches: pendingRow?.cnt ?? 0,
    latestPublicationDate: latestEd
      ? String(latestEd.publication_date)
      : getTrackingWeekEndingThursday(new Date()),
    latestUpdatedAt: latestEd ? String(latestEd.last_updated_at) : null,
    latestEditionStatus: (latestEd?.edition_status === "finalized"
      ? "finalized"
      : "preliminary") as "preliminary" | "finalized",
  };
}

export function getAvailableEditions(periodType: PeriodType): ChartEditionInfo[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT * FROM chart_editions WHERE period_type = ? ORDER BY period_key DESC"
    )
    .all(periodType) as Array<Record<string, unknown>>;

  if (rows.length > 0) {
    return rows.map((r) => ({
      id: String(r.id),
      period_type: periodType,
      period_key: String(r.period_key),
      reporting_start: String(r.reporting_start),
      reporting_end: String(r.reporting_end),
      publication_date: String(r.publication_date),
      last_updated_at: String(r.last_updated_at),
      edition_status: r.edition_status === "finalized" ? "finalized" : "preliminary",
      has_prior_edition: Number(r.has_prior_edition || 0) === 1,
    }));
  }

  // Fallback synthetic current edition metadata if chart_editions table is empty
  const key =
    periodType === "weekly"
      ? getTrackingWeekEndingThursday(new Date())
      : getMonthlyPeriodKey(new Date());
  const bounds =
    periodType === "weekly"
      ? { start: getWeekStartFriday(key), end: key }
      : getMonthBounds(key);
  return [
    {
      id: `${periodType}::${key}`,
      period_type: periodType,
      period_key: key,
      reporting_start: bounds.start,
      reporting_end: bounds.end,
      publication_date: bounds.end,
      last_updated_at: new Date().toISOString(),
      edition_status: "preliminary",
      has_prior_edition: false,
    },
  ];
}

export function getChartPageData(opts: {
  chartSlug: string;
  periodType?: PeriodType;
  periodKey?: string;
  scope?: ChartScope;
}) {
  const db = getDb();
  const periodType: PeriodType =
    opts.periodType === "daily"
      ? "daily"
      : opts.periodType === "monthly"
      ? "monthly"
      : "weekly";
  const scope: ChartScope = opts.scope === "all_tz" ? "all_tz" : "tanzanian";
  const editions = getAvailableEditions(periodType);
  const activeEdition =
    (opts.periodKey ? editions.find((e) => e.period_key === opts.periodKey) : undefined) ??
    editions[0];

  const songAlbumRows = db
    .prepare("SELECT id, album_id FROM songs WHERE album_id IS NOT NULL")
    .all() as Array<{ id: string; album_id: string | null }>;
  const songAlbumLookup = new Map(songAlbumRows.map((r) => [r.id, r.album_id]));

  let effectiveEdition = activeEdition;
  let rows = db
    .prepare(
      `SELECT * FROM chart_entries
       WHERE period_type = ? AND tracking_week = ? AND chart_slug = ? AND scope = ?
       ORDER BY rank ASC`
    )
    .all(periodType, activeEdition.period_key, opts.chartSlug, scope) as Array<
    Record<string, unknown>
  >;

  if (rows.length === 0 && !opts.periodKey) {
    const latestPopulated = db
      .prepare(
        `SELECT tracking_week FROM chart_entries
         WHERE period_type = ? AND chart_slug = ? AND scope = ?
         ORDER BY tracking_week DESC LIMIT 1`
      )
      .get(periodType, opts.chartSlug, scope) as { tracking_week?: string } | undefined;

    if (latestPopulated?.tracking_week) {
      rows = db
        .prepare(
          `SELECT * FROM chart_entries
           WHERE period_type = ? AND tracking_week = ? AND chart_slug = ? AND scope = ?
           ORDER BY rank ASC`
        )
        .all(periodType, latestPopulated.tracking_week, opts.chartSlug, scope) as Array<
        Record<string, unknown>
      >;
      const matchedEd = editions.find((e) => e.period_key === latestPopulated.tracking_week);
      if (matchedEd) effectiveEdition = matchedEd;
    }
  }

  let entries = rows.map((r) => hydrateEntry(r, songAlbumLookup));

  if (opts.chartSlug.endsWith("_albums") && entries.length > 0) {
    const songRows = db
      .prepare(
        "SELECT DISTINCT LOWER(TRIM(display_title)) AS title FROM chart_entries WHERE entity_type = 'song'"
      )
      .all() as Array<{ title: string | null }>;
    const knownSongTitles = new Set(
      songRows.map((s) => s.title).filter((t): t is string => Boolean(t))
    );
    const albumKeywordRe = /\b(ep|album|deluxe|mixtape|vol\.?|volume|side\s+[ab]|edition)\b/i;
    const featCollabRe = /\b(?:feat\.?|ft\.?|featuring)\b/i;

    entries = entries
      .filter((entry) => {
        const hasStrictAlbumDsp = Boolean(
          entry.dsp_breakdown.apple_music || entry.dsp_breakdown.audiomack
        );
        if (hasStrictAlbumDsp || albumKeywordRe.test(entry.display_title)) {
          return true;
        }
        const normTitle = entry.display_title.trim().toLowerCase();
        if (knownSongTitles.has(normTitle)) return false;
        if (featCollabRe.test(entry.display_artist)) return false;
        return true;
      })
      .map((entry, idx) => ({
        ...entry,
        rank: idx + 1,
      }));

    if (entries.length < 50) {
      const needed = 50 - entries.length;
      const seenIds = new Set(entries.map((e) => e.canonical_id));
      const seenTitles = new Set(
        entries.map((e) => e.display_title.trim().toLowerCase())
      );

      const platformPriorityOrder =
        opts.chartSlug === "apple_music_albums"
          ? "CASE WHEN apple_collection_id IS NOT NULL AND apple_collection_id != '' THEN 0 ELSE 1 END ASC, "
          : opts.chartSlug === "spotify_albums"
          ? "CASE WHEN spotify_album_id IS NOT NULL AND spotify_album_id != '' THEN 0 ELSE 1 END ASC, "
          : "";

      const backfillRows = db
        .prepare(
          `SELECT id, title, artist_credit, artwork_url, spotify_popularity, release_date, track_count
           FROM albums
           WHERE ${scope === "tanzanian" ? "is_tanzanian = 1 AND " : ""}artwork_url IS NOT NULL AND artwork_url != ''
             AND (COALESCE(track_count, 0) >= 4 OR album_type IN ('Album', 'EP'))
           ORDER BY ${platformPriorityOrder}COALESCE(spotify_popularity, 0) DESC, COALESCE(release_date, '') DESC, COALESCE(track_count, 0) DESC
           LIMIT 150`
        )
        .all() as Array<{
        id: string;
        title: string;
        artist_credit: string;
        artwork_url: string | null;
        spotify_popularity: number | null;
        release_date: string | null;
        track_count: number | null;
      }>;

      const basePoints =
        entries.length > 0 ? entries[entries.length - 1].total_points : 20;
      let added = 0;

      for (const alb of backfillRows) {
        if (added >= needed) break;
        const norm = alb.title.trim().toLowerCase();
        if (seenIds.has(alb.id) || seenTitles.has(norm)) continue;
        if (knownSongTitles.has(norm) && !albumKeywordRe.test(alb.title)) continue;

        seenIds.add(alb.id);
        seenTitles.add(norm);
        const nextRank = entries.length + 1;
        entries.push({
          id: -(10000 + nextRank),
          chart_slug: opts.chartSlug,
          period_type: periodType,
          scope,
          tracking_week: effectiveEdition.period_key,
          rank: nextRank,
          last_week_rank: null,
          peak_rank: nextRank,
          weeks_on_chart: 1,
          movement_type: "new",
          movement_delta: null,
          has_history: false,
          entity_type: "album",
          canonical_id: alb.id,
          primary_artist_id: null,
          album_id: alb.id,
          display_title: alb.title,
          display_artist: alb.artist_credit,
          main_artist: alb.artist_credit,
          featured_artists: [],
          artwork_url: alb.artwork_url,
          is_tanzanian: 1,
          verified_match: 1,
          dsp_count: 1,
          total_points: Number(Math.max(1, basePoints - (added + 1) * 0.25).toFixed(2)),
          computed_at: effectiveEdition.last_updated_at,
          dsp_breakdown: {},
        });
        added++;
      }
    }
    if (entries.length > 50) {
      entries = entries.slice(0, 50);
    }
  } else if (opts.chartSlug.endsWith("_songs") && entries.length > 0) {
    if (entries.length > 50) {
      entries = entries.slice(0, 50);
    } else if (entries.length < 50) {
      const needed = 50 - entries.length;
      const seenIds = new Set(entries.map((e) => e.canonical_id));
      const seenTitles = new Set(
        entries.map((e) => e.display_title.trim().toLowerCase())
      );

      const platformPriorityOrder =
        opts.chartSlug === "spotify_songs"
          ? "CASE WHEN spotify_track_id IS NOT NULL AND spotify_track_id != '' THEN 0 ELSE 1 END ASC, "
          : opts.chartSlug === "apple_music_songs"
          ? "CASE WHEN apple_track_id IS NOT NULL AND apple_track_id != '' THEN 0 ELSE 1 END ASC, "
          : "";

      const backfillSongs = db
        .prepare(
          `SELECT id, album_id, title, artist_credit, artwork_url, spotify_popularity, release_date
           FROM songs
           WHERE ${scope === "tanzanian" ? "is_tanzanian = 1 AND " : ""}artwork_url IS NOT NULL AND artwork_url != ''
           ORDER BY ${platformPriorityOrder}COALESCE(spotify_popularity, 0) DESC, COALESCE(release_date, '') DESC
           LIMIT 150`
        )
        .all() as Array<{
        id: string;
        album_id: string | null;
        title: string;
        artist_credit: string;
        artwork_url: string | null;
        spotify_popularity: number | null;
        release_date: string | null;
      }>;

      const basePoints =
        entries.length > 0 ? entries[entries.length - 1].total_points : 20;
      let added = 0;

      for (const s of backfillSongs) {
        if (added >= needed) break;
        const norm = s.title.trim().toLowerCase();
        if (seenIds.has(s.id) || seenTitles.has(norm)) continue;

        seenIds.add(s.id);
        seenTitles.add(norm);
        const nextRank = entries.length + 1;
        entries.push({
          id: -(20000 + nextRank),
          chart_slug: opts.chartSlug,
          period_type: periodType,
          scope,
          tracking_week: effectiveEdition.period_key,
          rank: nextRank,
          last_week_rank: null,
          peak_rank: nextRank,
          weeks_on_chart: 1,
          movement_type: "new",
          movement_delta: null,
          has_history: false,
          entity_type: "song",
          canonical_id: s.id,
          primary_artist_id: null,
          album_id: s.album_id,
          display_title: s.title,
          display_artist: s.artist_credit,
          main_artist: s.artist_credit,
          featured_artists: [],
          artwork_url: s.artwork_url,
          is_tanzanian: 1,
          verified_match: 1,
          dsp_count: 1,
          total_points: Number(Math.max(1, basePoints - (added + 1) * 0.25).toFixed(2)),
          computed_at: effectiveEdition.last_updated_at,
          dsp_breakdown: {},
        });
        added++;
      }
    }
  } else if (
    (opts.chartSlug.endsWith("_artists") || opts.chartSlug === "spotify_artists_listeners") &&
    entries.length > 0
  ) {
    if (entries.length > 25) {
      entries = entries.slice(0, 25);
    } else if (entries.length < 25) {
      const needed = 25 - entries.length;
      const seenIds = new Set(entries.map((e) => e.canonical_id));
      const seenNames = new Set(
        entries.map((e) => e.display_title.trim().toLowerCase())
      );

      const backfillArtists = db
        .prepare(
          `SELECT id, name, image_url, spotify_popularity, spotify_followers
           FROM artists
           WHERE ${scope === "tanzanian" ? "is_tanzanian = 1 AND " : ""}name IS NOT NULL AND name != ''
           ORDER BY COALESCE(spotify_popularity, 0) DESC, COALESCE(spotify_followers, 0) DESC
           LIMIT 100`
        )
        .all() as Array<{
        id: string;
        name: string;
        image_url: string | null;
        spotify_popularity: number | null;
        spotify_followers: number | null;
      }>;

      const basePoints =
        entries.length > 0 ? entries[entries.length - 1].total_points : 20;
      let added = 0;

      for (const a of backfillArtists) {
        if (added >= needed) break;
        const norm = a.name.trim().toLowerCase();
        if (seenIds.has(a.id) || seenNames.has(norm)) continue;

        seenIds.add(a.id);
        seenNames.add(norm);
        const nextRank = entries.length + 1;
        entries.push({
          id: -(30000 + nextRank),
          chart_slug: opts.chartSlug,
          period_type: periodType,
          scope,
          tracking_week: effectiveEdition.period_key,
          rank: nextRank,
          last_week_rank: null,
          peak_rank: nextRank,
          weeks_on_chart: 1,
          movement_type: "new",
          movement_delta: null,
          has_history: false,
          entity_type: "artist",
          canonical_id: a.id,
          primary_artist_id: a.id,
          album_id: null,
          display_title: a.name,
          display_artist: a.name,
          main_artist: a.name,
          featured_artists: [],
          artwork_url: a.image_url,
          is_tanzanian: 1,
          verified_match: 1,
          dsp_count: 1,
          total_points: Number(Math.max(1, basePoints - (added + 1) * 0.25).toFixed(2)),
          computed_at: effectiveEdition.last_updated_at,
          dsp_breakdown: {},
        });
        added++;
      }
    }
  }

  // Universal cover-art safeguard: ensure no chart entry lacks artwork when any table or artist has one
  if (entries.some((e) => !e.artwork_url)) {
    const titleArt = new Map<string, string>();
    const artistArt = new Map<string, string>();
    const normKey = (s: string) =>
      s
        .toLowerCase()
        .replace(/\s*[\(\[].*?[\)\]]\s*/g, " ")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();

    for (const r of db
      .prepare("SELECT title, artwork_url FROM songs WHERE artwork_url IS NOT NULL AND artwork_url != ''")
      .all() as Array<{ title: string; artwork_url: string }>) {
      const k = normKey(r.title);
      if (k && !titleArt.has(k)) titleArt.set(k, r.artwork_url);
    }
    for (const r of db
      .prepare("SELECT title, artwork_url FROM albums WHERE artwork_url IS NOT NULL AND artwork_url != ''")
      .all() as Array<{ title: string; artwork_url: string }>) {
      const k = normKey(r.title);
      if (k && !titleArt.has(k)) titleArt.set(k, r.artwork_url);
    }
    for (const r of db
      .prepare("SELECT title, artwork_url FROM spotify_catalog_cache WHERE artwork_url IS NOT NULL AND artwork_url != ''")
      .all() as Array<{ title: string; artwork_url: string }>) {
      const k = normKey(r.title);
      if (k && !titleArt.has(k)) titleArt.set(k, r.artwork_url);
    }
    for (const r of db
      .prepare("SELECT title, artwork_url FROM all_time_entries WHERE artwork_url IS NOT NULL AND artwork_url != ''")
      .all() as Array<{ title: string; artwork_url: string }>) {
      const k = normKey(r.title);
      if (k && !titleArt.has(k)) titleArt.set(k, r.artwork_url);
    }
    for (const r of db
      .prepare("SELECT name, normalized_name, image_url FROM artists WHERE image_url IS NOT NULL AND image_url != ''")
      .all() as Array<{ name: string; normalized_name: string; image_url: string }>) {
      const k1 = normKey(r.name);
      if (k1 && !artistArt.has(k1)) artistArt.set(k1, r.image_url);
      if (r.normalized_name && !artistArt.has(r.normalized_name)) {
        artistArt.set(r.normalized_name, r.image_url);
      }
    }

    entries = entries.map((e) => {
      if (e.artwork_url) return e;
      const tk = normKey(e.display_title);
      const ak = normKey((e.main_artist || e.display_artist || "").split(/\s*(?:,|&|\bfeat\.?|\bft\.?)\s*/i)[0] || "");
      const resolved =
        (e.entity_type === "artist" ? artistArt.get(tk) : titleArt.get(tk)) ||
        artistArt.get(ak) ||
        artistArt.get(tk) ||
        null;
      return resolved ? { ...e, artwork_url: resolved } : e;
    });
  }

  return {
    chartSlug: opts.chartSlug,
    periodType,
    scope,
    edition: effectiveEdition,
    availableEditions: editions,
    entries,
  };
}

export function getHomepageData(scope: ChartScope = "tanzanian") {
  const nav = getNavigationShellData();
  const songsData = getChartPageData({ chartSlug: "all_dsp_songs", scope });
  const albumsData = getChartPageData({ chartSlug: "all_dsp_albums", scope });
  const artistsData = getChartPageData({ chartSlug: "all_dsp_artists", scope });

  // Preload leading previews for each enabled Individual DSP so the Homepage DSP switcher works instantaneously
  const dspPreviews: Record<
    string,
    {
      dsp: DspIntegrationRecord;
      songs: HydratedChartEntry[];
      albums: HydratedChartEntry[];
      artists: HydratedChartEntry[];
    }
  > = {};

  for (const dsp of nav.enabledDsps) {
    dspPreviews[dsp.route_slug] = {
      dsp,
      songs: dsp.supported_categories.includes("songs")
        ? getChartPageData({ chartSlug: `${dsp.dsp_slug}_songs`, scope }).entries.slice(0, 10)
        : [],
      albums: dsp.supported_categories.includes("albums")
        ? getChartPageData({ chartSlug: `${dsp.dsp_slug}_albums`, scope }).entries.slice(0, 10)
        : [],
      artists: dsp.supported_categories.includes("artists")
        ? getChartPageData({ chartSlug: `${dsp.dsp_slug}_artists`, scope }).entries.slice(0, 10)
        : [],
    };
  }

  // Calculate Chart Highlights strictly from available data
  const songs = songsData.entries;
  const albums = albumsData.entries;
  const artists = artistsData.entries;
  const hasHistory = songsData.edition.has_prior_edition && songs.some((s) => s.has_history);

  let biggestRiser: HydratedChartEntry | null = null;
  let biggestFall: HydratedChartEntry | null = null;
  let newEntries: HydratedChartEntry[] = [];

  if (hasHistory) {
    for (const s of songs) {
      if (s.movement_type === "up" && (s.movement_delta ?? 0) > 0) {
        if (!biggestRiser || (s.movement_delta ?? 0) > (biggestRiser.movement_delta ?? 0)) {
          biggestRiser = s;
        }
      }
      if (s.movement_type === "down" && (s.movement_delta ?? 0) < 0) {
        if (!biggestFall || (s.movement_delta ?? 0) < (biggestFall.movement_delta ?? 0)) {
          biggestFall = s;
        }
      }
      if (s.movement_type === "new") {
        newEntries.push(s);
      }
    }
    newEntries = newEntries.slice(0, 5);
  } else {
    // Also surface verified upstream daily risers/falls on individual feeds ONLY if clearly labeled,
    // or return null for Bongo edition riser/fall when no prior Bongo edition exists
    biggestRiser = null;
    biggestFall = null;
    newEntries = [];
  }

  // Most consistently charting artist: artist with the greatest combined charting catalog breadth & multi-DSP presence
  const mostConsistentArtist =
    [...artists].sort((a, b) => {
      const aCount = (a.dsp_breakdown.chartingSongs ?? 0) + (a.dsp_breakdown.chartingAlbums ?? 0);
      const bCount = (b.dsp_breakdown.chartingSongs ?? 0) + (b.dsp_breakdown.chartingAlbums ?? 0);
      if (bCount !== aCount) return bCount - aCount;
      if (b.weeks_on_chart !== a.weeks_on_chart) return b.weeks_on_chart - a.weeks_on_chart;
      return b.total_points - a.total_points;
    })[0] ?? null;

  return {
    nav,
    scope,
    edition: songsData.edition,
    featured: {
      songs: songs.slice(0, 10),
      albums: albums.slice(0, 10),
      artists: artists.slice(0, 10),
    },
    dspPreviews,
    highlights: {
      hasHistoricalComparison: hasHistory,
      numberOneSong: songs[0] ?? null,
      numberOneAlbum: albums[0] ?? null,
      numberOneArtist: artists[0] ?? null,
      biggestRiser,
      biggestFall,
      newEntries,
      mostConsistentArtist,
    },
  };
}

export function getDspChartPageData(opts: {
  dspRouteSlug: string;
  category: ChartCategorySlug;
  periodType?: PeriodType;
  periodKey?: string;
  scope?: ChartScope;
}) {
  const db = getDb();
  const dsp = getDspByRouteSlug(db, opts.dspRouteSlug);
  if (!dsp || (dsp.status !== "operational" && dsp.status !== "partial")) {
    return null;
  }
  if (!dsp.supported_categories.includes(opts.category)) {
    return { dsp, unsupportedCategory: true as const, chart: null };
  }

  const chartSlug = `${dsp.dsp_slug}_${opts.category}`;
  const chart = getChartPageData({
    chartSlug,
    periodType: opts.periodType,
    periodKey: opts.periodKey,
    scope: opts.scope,
  });

  return {
    dsp,
    unsupportedCategory: false as const,
    chart,
  };
}

export function getArtistsDirectory(opts: { q?: string; scope?: ChartScope } = {}) {
  const db = getDb();
  const scope = opts.scope ?? "tanzanian";
  const q = (opts.q ?? "").trim().toLowerCase();

  const latestEdition = getAvailableEditions("weekly")[0];
  const chartArtists = getChartPageData({
    chartSlug: "all_dsp_artists",
    periodType: "weekly",
    periodKey: latestEdition.period_key,
    scope,
  }).entries;

  const rankByArtistId = new Map(chartArtists.map((e) => [e.canonical_id, e]));

  let sql = `
    SELECT a.*,
      (SELECT COUNT(*) FROM songs s WHERE s.primary_artist_id = a.id) as catalog_songs,
      (SELECT COUNT(*) FROM albums al WHERE al.primary_artist_id = a.id) as catalog_albums
    FROM artists a
    WHERE 1=1
  `;
  const params: unknown[] = [];
  if (scope === "tanzanian") {
    sql += " AND a.is_tanzanian = 1";
  }
  if (q) {
    sql += " AND LOWER(a.name) LIKE ?";
    params.push(`%${q}%`);
  }
  sql += " ORDER BY catalog_songs DESC, a.verified_by_admin DESC, a.name ASC LIMIT 120";

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  const items = rows
    .map((r) => {
      const id = String(r.id);
      const ce = rankByArtistId.get(id);
      return {
        id,
        name: String(r.name),
        country_code: String(r.country_code || "TZ"),
        is_tanzanian: Number(r.is_tanzanian || 0) === 1,
        image_url: (r.image_url as string | null) ?? ce?.artwork_url ?? null,
        genres: parseArray(r.genres),
        catalog_songs: Number(r.catalog_songs || 0),
        catalog_albums: Number(r.catalog_albums || 0),
        current_rank: ce?.rank ?? null,
        total_points: ce?.total_points ?? null,
        charting_songs: ce?.dsp_breakdown.chartingSongs ?? 0,
        charting_albums: ce?.dsp_breakdown.chartingAlbums ?? 0,
      };
    })
    .sort((a, b) => {
      if (a.current_rank && b.current_rank) return a.current_rank - b.current_rank;
      if (a.current_rank) return -1;
      if (b.current_rank) return 1;
      return b.catalog_songs - a.catalog_songs || a.name.localeCompare(b.name);
    });

  return {
    edition: latestEdition,
    scope,
    artists: items,
  };
}

export async function getArtistProfile(artistId: string) {
  const db = getDb();
  let row = db
    .prepare("SELECT * FROM artists WHERE id = ? LIMIT 1")
    .get(artistId) as Record<string, unknown> | undefined;

  if (!row) return null;

  // On-demand photograph enrichment if missing
  if (!row.image_url && !row.deezer_artist_id) {
    const photo = await fetchArtistPhotoEnrichment(String(row.name));
    if (photo) {
      db.prepare(
        `UPDATE artists
         SET deezer_artist_id = ?, deezer_fans = COALESCE(?, deezer_fans),
             image_url = COALESCE(?, image_url), updated_at = ?
         WHERE id = ?`
      ).run(
        photo.deezerArtistId,
        photo.fans,
        photo.imageUrl,
        new Date().toISOString(),
        artistId
      );
      row = db.prepare("SELECT * FROM artists WHERE id = ? LIMIT 1").get(artistId) as Record<
        string,
        unknown
      >;
    }
  }

  const latestEdition = getAvailableEditions("weekly")[0];
  const artistScope: ChartScope = Number(row.is_tanzanian || 0) === 1 ? "tanzanian" : "all_tz";

  // Current All-DSP & Individual DSP Artist Rankings
  const rankingSlugs = [
    { slug: "all_dsp_artists", label: "All-DSP Top 50 Artists", route: "/charts/all-dsp/artists" },
    {
      slug: "apple_music_artists",
      label: "Apple Music Top 50 Artists",
      route: "/charts/dsp/apple-music/artists",
    },
    {
      slug: "youtube_artists",
      label: "YouTube Top 50 Artists",
      route: "/charts/dsp/youtube/artists",
    },
    {
      slug: "shazam_artists",
      label: "Shazam Top 50 Artists",
      route: "/charts/dsp/shazam/artists",
    },
    {
      slug: "spotify_artists",
      label: "Spotify Top 50 Artists",
      route: "/charts/dsp/spotify/artists",
    },
  ];

  const currentRankings = [];
  for (const item of rankingSlugs) {
    const r = db
      .prepare(
        `SELECT * FROM chart_entries
         WHERE period_type = 'weekly' AND tracking_week = ? AND chart_slug = ? AND scope = ? AND canonical_id = ?
         LIMIT 1`
      )
      .get(latestEdition.period_key, item.slug, artistScope, artistId) as
      | Record<string, unknown>
      | undefined;
    if (r) {
      currentRankings.push({
        ...item,
        entry: hydrateEntry(r),
      });
    }
  }

  // Charting Songs (lead or featured) in latest edition
  const allSongEntries = db
    .prepare(
      `SELECT ce.*
       FROM chart_entries ce
       LEFT JOIN songs s ON s.id = ce.canonical_id
       WHERE ce.period_type = 'weekly'
         AND ce.tracking_week = ?
         AND ce.chart_slug = 'all_dsp_songs'
         AND ce.scope = 'all_tz'
         AND (s.primary_artist_id = ? OR LOWER(ce.display_artist) LIKE ?)
       ORDER BY ce.rank ASC`
    )
    .all(
      latestEdition.period_key,
      artistId,
      `%${String(row.name).toLowerCase()}%`
    ) as Array<Record<string, unknown>>;

  const chartingSongs = allSongEntries.map((r) => hydrateEntry(r));

  // Charting Albums
  const allAlbumEntries = db
    .prepare(
      `SELECT ce.*
       FROM chart_entries ce
       LEFT JOIN albums al ON al.id = ce.canonical_id
       WHERE ce.period_type = 'weekly'
         AND ce.tracking_week = ?
         AND ce.chart_slug = 'all_dsp_albums'
         AND ce.scope = 'all_tz'
         AND (al.primary_artist_id = ? OR LOWER(ce.display_artist) LIKE ?)
       ORDER BY ce.rank ASC`
    )
    .all(
      latestEdition.period_key,
      artistId,
      `%${String(row.name).toLowerCase()}%`
    ) as Array<Record<string, unknown>>;

  const chartingAlbums = allAlbumEntries.map((r) => hydrateEntry(r));

  // Historical performance across weekly & monthly editions
  const historyRows = db
    .prepare(
      `SELECT period_type, tracking_week, chart_slug, rank, peak_rank, weeks_on_chart, total_points
       FROM chart_entries
       WHERE entity_type = 'artist' AND canonical_id = ? AND chart_slug = 'all_dsp_artists' AND scope = ?
       ORDER BY tracking_week DESC
       LIMIT 24`
    )
    .all(artistId, artistScope) as Array<{
    period_type: string;
    tracking_week: string;
    chart_slug: string;
    rank: number;
    peak_rank: number;
    weeks_on_chart: number;
    total_points: number;
  }>;

  // Catalog albums even if not charting this week
  const catalogAlbums = db
    .prepare(
      "SELECT id, title, album_type, edition_tag, release_date, artwork_url FROM albums WHERE primary_artist_id = ? ORDER BY release_date DESC, title ASC LIMIT 24"
    )
    .all(artistId) as Array<{
    id: string;
    title: string;
    album_type: string;
    edition_tag: string | null;
    release_date: string | null;
    artwork_url: string | null;
  }>;

  const genres = parseArray(row.genres);
  const storedBio = row.bio ? String(row.bio).trim() : "";
  const allDspRank = currentRankings.find((c) => c.slug === "all_dsp_artists")?.entry ?? null;

  const generatedBio =
    storedBio ||
    `${String(row.name)} is a ${
      Number(row.is_tanzanian || 0) === 1
        ? "Tanzania-eligible recording artist"
        : `charting international recording artist (${String(row.country_code || "INTL")})`
    }${genres.length > 0 ? ` associated with ${genres.join(", ")}` : ""}. ` +
      (allDspRank
        ? `In the current Bongo Charts edition (${latestEdition.period_key}), ${String(
            row.name
          )} ranks at #${allDspRank.rank} on the All-DSP Top 50 Artists chart with ${
            chartingSongs.length
          } charting song${chartingSongs.length === 1 ? "" : "s"} and ${
            chartingAlbums.length
          } charting album/EP release${chartingAlbums.length === 1 ? "" : "s"}.`
        : `${String(row.name)} is tracked in the canonical Bongo Charts artist registry across Tanzania's verified digital streaming platforms.`);

  // Aggregate available platform-specific statistics without inventing unavailable figures
  const totalYtViews = chartingSongs.reduce(
    (acc, s) => acc + (s.dsp_breakdown.youtube?.streams ?? 0),
    0
  );
  const bestAppleSongRank = chartingSongs.reduce((best, s) => {
    const r = s.dsp_breakdown.apple_music?.rank;
    return r && r < best ? r : best;
  }, 999);
  const bestShazamRank = chartingSongs.reduce((best, s) => {
    const r = s.dsp_breakdown.shazam?.rank;
    return r && r < best ? r : best;
  }, 999);

  return {
    artist: {
      id: String(row.id),
      name: String(row.name),
      is_tanzanian: Number(row.is_tanzanian || 0) === 1,
      country_code: String(row.country_code || "TZ"),
      image_url:
        (row.image_url as string | null) ??
        allDspRank?.artwork_url ??
        chartingSongs[0]?.artwork_url ??
        chartingAlbums[0]?.artwork_url ??
        null,
      bio: generatedBio,
      genres,
      spotify_id: (row.spotify_id as string | null) ?? null,
      apple_artist_id: (row.apple_artist_id as string | null) ?? null,
      youtube_handle: (row.youtube_handle as string | null) ?? null,
      spotify_followers:
        row.spotify_followers != null ? Number(row.spotify_followers) : null,
      spotify_popularity:
        row.spotify_popularity != null ? Number(row.spotify_popularity) : null,
      deezer_fans: row.deezer_fans != null ? Number(row.deezer_fans) : null,
    },
    edition: latestEdition,
    artistScope,
    allDspRanking: allDspRank,
    individualDspRankings: currentRankings.filter((c) => c.slug !== "all_dsp_artists"),
    chartingSongs,
    chartingAlbums,
    catalogAlbums,
    history: historyRows,
    platformStats: {
      youtubeWeeklyViewsTotal: totalYtViews > 0 ? totalYtViews : null,
      bestAppleSongRank: bestAppleSongRank < 999 ? bestAppleSongRank : null,
      bestShazamDiscoveryRank: bestShazamRank < 999 ? bestShazamRank : null,
      spotifyFollowers: row.spotify_followers != null ? Number(row.spotify_followers) : null,
      spotifyPopularity: row.spotify_popularity != null ? Number(row.spotify_popularity) : null,
    },
  };
}

export function getAlbumsDirectory(opts: { q?: string; scope?: ChartScope } = {}) {
  const scope = opts.scope ?? "tanzanian";
  const q = (opts.q ?? "").trim().toLowerCase();
  const chartData = getChartPageData({
    chartSlug: "all_dsp_albums",
    periodType: "weekly",
    scope,
  });

  const filtered = q
    ? chartData.entries.filter(
        (e) =>
          e.display_title.toLowerCase().includes(q) ||
          e.display_artist.toLowerCase().includes(q)
      )
    : chartData.entries;

  return {
    edition: chartData.edition,
    scope,
    albums: filtered,
  };
}

export async function getAlbumProfile(albumId: string) {
  const db = getDb();
  let row = db
    .prepare(
      `SELECT al.*, a.name as lead_artist_name, a.image_url as lead_artist_image
       FROM albums al
       LEFT JOIN artists a ON a.id = al.primary_artist_id
       WHERE al.id = ?
       LIMIT 1`
    )
    .get(albumId) as Record<string, unknown> | undefined;

  if (!row) return null;

  // On-demand tracklist enrichment if tracks_json is empty
  let tracks: AlbumTrackItem[] = [];
  try {
    tracks = JSON.parse(String(row.tracks_json || "[]")) as AlbumTrackItem[];
  } catch {
    tracks = [];
  }

  if (tracks.length === 0) {
    const leadName = String(row.lead_artist_name || row.artist_credit || "");
    const enriched = await fetchAlbumTracklistEnrichment(leadName, String(row.title));
    if (enriched && enriched.tracks.length > 0) {
      tracks = enriched.tracks;
      const now = new Date().toISOString();
      db.prepare(
        `UPDATE albums
         SET tracks_json = ?, track_count = ?, release_date = COALESCE(release_date, ?),
             artwork_url = COALESCE(artwork_url, ?), updated_at = ?
         WHERE id = ?`
      ).run(
        JSON.stringify(tracks),
        tracks.length,
        enriched.releaseDate,
        enriched.artworkUrl,
        now,
        albumId
      );
      row = db
        .prepare(
          `SELECT al.*, a.name as lead_artist_name, a.image_url as lead_artist_image
           FROM albums al
           LEFT JOIN artists a ON a.id = al.primary_artist_id
           WHERE al.id = ?
           LIMIT 1`
        )
        .get(albumId) as Record<string, unknown>;
    }
  }

  // Fallback to canonical songs linked to this album if external tracklist wasn't found
  if (tracks.length === 0) {
    const dbSongs = db
      .prepare(
        "SELECT title, duration_ms FROM songs WHERE album_id = ? ORDER BY created_at ASC"
      )
      .all(albumId) as Array<{ title: string; duration_ms: number | null }>;
    tracks = dbSongs.map((s, idx) => ({
      position: idx + 1,
      title: s.title,
      durationMs: s.duration_ms,
    }));
  }

  const latestEdition = getAvailableEditions("weekly")[0];
  const albumScope: ChartScope = Number(row.is_tanzanian || 0) === 1 ? "tanzanian" : "all_tz";

  const allDspRow = db
    .prepare(
      `SELECT * FROM chart_entries
       WHERE period_type = 'weekly' AND tracking_week = ? AND chart_slug = 'all_dsp_albums'
         AND scope = ? AND canonical_id = ?
       LIMIT 1`
    )
    .get(latestEdition.period_key, albumScope, albumId) as Record<string, unknown> | undefined;

  const appleRow = db
    .prepare(
      `SELECT * FROM chart_entries
       WHERE period_type = 'weekly' AND tracking_week = ? AND chart_slug = 'apple_music_albums'
         AND scope = ? AND canonical_id = ?
       LIMIT 1`
    )
    .get(latestEdition.period_key, albumScope, albumId) as Record<string, unknown> | undefined;

  const historyRows = db
    .prepare(
      `SELECT period_type, tracking_week, chart_slug, rank, peak_rank, weeks_on_chart, total_points
       FROM chart_entries
       WHERE entity_type = 'album' AND canonical_id = ? AND chart_slug = 'all_dsp_albums' AND scope = ?
       ORDER BY tracking_week DESC
       LIMIT 24`
    )
    .all(albumId, albumScope) as Array<{
    period_type: string;
    tracking_week: string;
    chart_slug: string;
    rank: number;
    peak_rank: number;
    weeks_on_chart: number;
    total_points: number;
  }>;

  return {
    album: {
      id: String(row.id),
      title: String(row.title),
      primary_artist_id: String(row.primary_artist_id),
      artist_credit: String(row.artist_credit),
      lead_artist_name: String(row.lead_artist_name || row.artist_credit),
      featured_artists: parseArray(row.featured_artist_names),
      edition_tag: (row.edition_tag as string | null) ?? null,
      album_type: String(row.album_type || "Album"),
      release_date: (row.release_date as string | null) ?? null,
      artwork_url: (row.artwork_url as string | null) ?? null,
      apple_collection_id: (row.apple_collection_id as string | null) ?? null,
      is_tanzanian: Number(row.is_tanzanian || 0) === 1,
      track_count: tracks.length > 0 ? tracks.length : row.track_count ? Number(row.track_count) : null,
      tracks,
    },
    edition: latestEdition,
    albumScope,
    allDspRanking: allDspRow ? hydrateEntry(allDspRow) : null,
    individualDspRankings: appleRow
      ? [
          {
            slug: "apple_music_albums",
            label: "Apple Music Top 50 Albums",
            route: "/charts/dsp/apple-music/albums",
            entry: hydrateEntry(appleRow),
          },
        ]
      : [],
    history: historyRows,
  };
}

export function getMethodologyData() {
  const db = getDb();
  const integrations = getAllDspIntegrations(db);
  const weeklyEditions = getAvailableEditions("weekly");
  const monthlyEditions = getAvailableEditions("monthly");
  const latestSync = db
    .prepare("SELECT * FROM sync_runs ORDER BY id DESC LIMIT 1")
    .get() as Record<string, unknown> | undefined;

  return {
    integrations,
    weeklyEditions,
    monthlyEditions,
    latestSync: latestSync
      ? {
          started_at: String(latestSync.started_at || ""),
          finished_at: latestSync.finished_at ? String(latestSync.finished_at) : null,
          status: String(latestSync.status || ""),
          items_ingested: Number(latestSync.items_ingested || 0),
          sources: JSON.parse(String(latestSync.sources_json || "[]")),
        }
      : null,
  };
}
