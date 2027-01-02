import { getDb } from "./db";
import { artistProfileSlug, normalizeArtistName, normalizeTitle } from "./normalize";
import { getVerifiedArtistAvatarMap, resolveArtistAvatar } from "./artist-avatars";
import { getPublicYouTubeArtistViewsMap } from "./youtube-artist-views-queries";

export type ArtistPlatformTabId =
  | "all_dsp"
  | "spotify"
  | "youtube"
  | "audiomack"
  | "apple_music"
  | "shazam";

export interface ArtistDirectoryItem {
  id: string;
  slug: string;
  name: string;
  normalizedName: string;
  countryCode: string;
  artworkUrl: string | null;
  genres: string[];
  primaryGenre: string;
  verifiedByAdmin: boolean;
  flagshipRank: number | null;
  flagshipMovement: string | null;
  flagshipMovementDelta: number | null;
  flagshipPeak: number | null;
  flagshipWoc: number | null;
  youtubeRank: number | null;
  spotifyRank: number | null;
  spotifyListenersRank: number | null;
  audiomackRank: number | null;
  appleMusicRank: number | null;
  shazamRank: number | null;
  youtubeTotalViews: number | null;
  youtubeDailyViews: number | null;
  youtubeSubscribers: number | null;
  spotifyMonthlyListeners: number | null;
  spotifyLifetimeStreams: number | null;
  audiomackTotalPlays: number | null;
  combinedTrackedReach: number;
  trackedSongsCount: number;
  trackedAlbumsCount: number;
  activeChartingCount: number;
}

export interface ArtistPlatformStanding {
  chartSlug: string;
  label: string;
  shortLabel: string;
  href: string;
  rank: number | null;
  movementType: string | null;
  movementDelta: number | null;
  peakRank: number | null;
  weeksOnChart: number | null;
  metricValue: number | null;
  metricLabel: string | null;
  periodLabel: string;
}

export interface ArtistPlatformItem {
  id: string;
  title: string;
  artistCredit: string;
  artworkUrl: string | null;
  role: "Lead" | "Featured";
  metricValue: number | null;
  metricUnit: "streams" | "views" | "plays" | "rank";
  currentRank: number | null;
  peakRank: number | null;
  weeksOnChart: number | null;
  sourceUrl: string | null;
  platformBreakdown?: Record<string, number>;
}

export interface ArtistPlatformCatalog {
  platform: ArtistPlatformTabId;
  label: string;
  metricKind: "streams" | "views" | "plays" | "rank";
  supportsAlbums: boolean;
  note?: string;
  songs: ArtistPlatformItem[];
  albums: ArtistPlatformItem[];
}

export interface ArtistChartingNowItem {
  canonicalId: string;
  entityType: "song" | "album";
  title: string;
  artistCredit: string;
  artworkUrl: string | null;
  role: "Lead" | "Featured";
  flagshipRank: number | null;
  movementType: string | null;
  movementDelta: number | null;
  peakRank: number;
  weeksOnChart: number;
  dspRanks: Array<{ dsp: string; label: string; rank: number; href: string }>;
}

export interface ArtistRankHistoryPoint {
  week: string;
  rank: number;
  totalPoints: number;
}

export interface ArtistProfileData {
  id: string;
  slug: string;
  name: string;
  normalizedName: string;
  countryCode: string;
  artworkUrl: string | null;
  bio: string | null;
  genres: string[];
  primaryGenre: string;
  verifiedByAdmin: boolean;
  externalLinks: {
    spotify: string | null;
    youtube: string | null;
    appleMusic: string | null;
    audiomack: string | null;
  };
  metrics: {
    combinedTrackedReach: number;
    youtubeTotalViews: number | null;
    youtubeDailyViews: number | null;
    youtubeWeeklyViews: number | null;
    youtubeSubscribers: number | null;
    youtubeVideoCount: number | null;
    youtubeSnapshotDate: string | null;
    spotifyMonthlyListeners: number | null;
    spotifyMonthlyListenersDelta: number | null;
    spotifyLifetimeStreams: number | null;
    spotifyFollowers: number | null;
    spotifyTzRank: number | null;
    audiomackOverallPlays: number | null;
    audiomackAccountPlays: number | null;
    audiomackAlbumPlays: number | null;
    audiomackFeaturedPlays: number | null;
    audiomackTzRank: number | null;
    boomplayTotalPlays: number | null;
    boomplayTzRank: number | null;
    trackedSongsCount: number;
    trackedAlbumsCount: number;
    activeChartingCount: number;
  };
  standings: ArtistPlatformStanding[];
  flagshipStanding: ArtistPlatformStanding | null;
  catalogs: Record<ArtistPlatformTabId, ArtistPlatformCatalog>;
  chartingNow: ArtistChartingNowItem[];
  milestones: {
    careerNo1Count: number;
    careerTop10Count: number;
    careerChartedSongsCount: number;
    careerChartedAlbumsCount: number;
    bestFlagshipArtistPeak: number | null;
  };
  rankHistory: ArtistRankHistoryPoint[];
  latestWeeklyEdition: string | null;
}

const DSP_LABELS: Record<string, { label: string; songHref: string; albumHref: string }> = {
  apple_music: {
    label: "Apple Music",
    songHref: "/charts/dsp/apple-music/songs?period=weekly",
    albumHref: "/charts/dsp/apple-music/albums?period=weekly",
  },
  spotify: {
    label: "Spotify",
    songHref: "/charts/dsp/spotify/songs?period=weekly",
    albumHref: "/charts/dsp/spotify/albums?period=weekly",
  },
  youtube: {
    label: "YouTube",
    songHref: "/charts/youtube/songs",
    albumHref: "/charts/youtube/songs",
  },
  audiomack: {
    label: "Audiomack",
    songHref: "/charts/dsp/audiomack/songs?period=weekly",
    albumHref: "/charts/dsp/audiomack/albums?period=weekly",
  },
  shazam: {
    label: "Shazam",
    songHref: "/charts/dsp/shazam/songs?period=weekly",
    albumHref: "/charts/dsp/shazam/songs?period=weekly",
  },
};

function parseGenres(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((g) => String(g).trim()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

function parseJsonStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((v) => String(v).trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

/**
 * Exact token-level credit matcher so short artist names (e.g. "AY") never falsely
 * match unrelated names containing the substring (e.g. "Aslay" or "Rayvanny").
 */
export function artistCreditMatches(
  credit: string | null | undefined,
  targetNormName: string
): { matched: boolean; role: "Lead" | "Featured" } {
  if (!credit || !targetNormName) return { matched: false, role: "Featured" };
  const tokens = credit
    .split(/\s*(?:,|&|\bx\b|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\band\b|\bwith\b)\s*/i)
    .map((t) => normalizeArtistName(t))
    .filter(Boolean);

  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] === targetNormName) {
      return { matched: true, role: i === 0 ? "Lead" : "Featured" };
    }
  }
  return { matched: false, role: "Featured" };
}

function cleanTitleForDedup(raw: string): string {
  return raw
    .replace(/\s*\|\s*.*$/g, "")
    .replace(
      /\s*[\(\[]\s*(?:official\s+)?(?:music\s+video|video\s+music|video(?:\s+hd)?|audio|lyric\s+video|lyrics?|visuali[sz]er|dance\s+video|performance\s+video|official)[^)\]]*[\)\]]/gi,
      ""
    )
    .replace(/\s+/g, " ")
    .trim();
}

function stripAlbumNoise(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Returns a plain map of `normalized_name -> artistProfileSlug(name)` for all verified
 * Tanzanian artists (used to link names on chart tables to `/artists/[slug]`).
 */
export function getVerifiedArtistSlugMap(): Record<string, string> {
  const db = getDb();
  const rows = db
    .prepare("SELECT name, normalized_name FROM artists WHERE is_tanzanian = 1")
    .all() as Array<{ name: string; normalized_name: string }>;

  const map: Record<string, string> = {};
  for (const r of rows) {
    const slug = artistProfileSlug(r.name);
    if (!slug) continue;
    map[r.normalized_name] = slug;
    const reNorm = normalizeArtistName(r.name);
    if (reNorm && !map[reNorm]) map[reNorm] = slug;
  }
  return map;
}

/**
 * Returns all verified Tanzanian artist profile slugs (used by sitemap.ts).
 */
export function getAllVerifiedArtistSlugs(): Array<{ slug: string; updatedAt: string | null }> {
  const db = getDb();
  const rows = db
    .prepare("SELECT name, updated_at FROM artists WHERE is_tanzanian = 1 ORDER BY name ASC")
    .all() as Array<{ name: string; updated_at: string | null }>;
  return rows.map((r) => ({
    slug: artistProfileSlug(r.name),
    updatedAt: r.updated_at,
  }));
}

interface RawArtistRow {
  id: string;
  name: string;
  normalized_name: string;
  country_code: string | null;
  spotify_id: string | null;
  apple_artist_id: string | null;
  youtube_channel_id: string | null;
  youtube_handle: string | null;
  image_url: string | null;
  spotify_followers: number | null;
  genres: string | null;
  bio: string | null;
  verified_by_admin: number;
}

function getLatestWeeklyEdition(db: ReturnType<typeof getDb>): string | null {
  const row = db
    .prepare(
      `SELECT MAX(tracking_week) AS w FROM chart_entries
       WHERE period_type = 'weekly' AND scope = 'tanzanian' AND chart_slug = 'all_dsp_artists'`
    )
    .get() as { w: string | null } | undefined;
  return row?.w ?? null;
}

function loadLatestArtistChartStandings(
  db: ReturnType<typeof getDb>,
  chartSlug: string
): Map<
  string,
  {
    rank: number;
    movementType: string;
    movementDelta: number | null;
    peakRank: number;
    weeksOnChart: number;
    totalPoints: number;
    trackingWeek: string;
  }
> {
  const maxRow = db
    .prepare(
      `SELECT MAX(tracking_week) AS w FROM chart_entries
       WHERE chart_slug = ? AND period_type = 'weekly' AND scope = 'tanzanian'`
    )
    .get(chartSlug) as { w: string | null } | undefined;
  const map = new Map<
    string,
    {
      rank: number;
      movementType: string;
      movementDelta: number | null;
      peakRank: number;
      weeksOnChart: number;
      totalPoints: number;
      trackingWeek: string;
    }
  >();
  if (!maxRow?.w) return map;
  const rows = db
    .prepare(
      `SELECT display_title, primary_artist_id, rank, movement_type, movement_delta, peak_rank, weeks_on_chart, total_points
       FROM chart_entries
       WHERE chart_slug = ? AND period_type = 'weekly' AND scope = 'tanzanian' AND tracking_week = ?`
    )
    .all(chartSlug, maxRow.w) as Array<{
    display_title: string;
    primary_artist_id: string | null;
    rank: number;
    movement_type: string;
    movement_delta: number | null;
    peak_rank: number;
    weeks_on_chart: number;
    total_points: number;
  }>;
  for (const r of rows) {
    const norm = normalizeArtistName(r.display_title);
    const val = {
      rank: r.rank,
      movementType: r.movement_type,
      movementDelta: r.movement_delta,
      peakRank: r.peak_rank,
      weeksOnChart: r.weeks_on_chart,
      totalPoints: r.total_points,
      trackingWeek: maxRow.w,
    };
    if (norm && !map.has(norm)) map.set(norm, val);
    if (r.primary_artist_id && !map.has(`id:${r.primary_artist_id}`)) {
      map.set(`id:${r.primary_artist_id}`, val);
    }
  }
  return map;
}

function loadLatestPerfMetricByArtist(
  db: ReturnType<typeof getDb>,
  dsp: string,
  metricType: string,
  periodType?: string
): Map<string, { value: number; delta: number | null; date: string }> {
  const map = new Map<string, { value: number; delta: number | null; date: string }>();
  try {
    const periodClause = periodType ? "AND period_type = ?" : "";
    const params: (string | number)[] = periodType
      ? [dsp, metricType, periodType]
      : [dsp, metricType];
    const rows = db
      .prepare(
        `SELECT entity_key, artist, title, metric_value, metric_delta, measurement_date
         FROM performance_snapshots
         WHERE dsp = ? AND entity_type = 'artist' AND metric_type = ? ${periodClause}
           AND metric_value IS NOT NULL AND metric_value > 0
         ORDER BY measurement_date DESC, metric_value DESC`
      )
      .all(...params) as Array<{
      entity_key: string;
      artist: string;
      title: string;
      metric_value: number;
      metric_delta: number | null;
      measurement_date: string;
    }>;
    for (const r of rows) {
      const norm = normalizeArtistName(r.title || r.artist);
      const val = {
        value: Number(r.metric_value),
        delta: r.metric_delta != null ? Number(r.metric_delta) : null,
        date: r.measurement_date,
      };
      if (norm && !map.has(norm)) map.set(norm, val);
      if (r.entity_key && !map.has(`key:${r.entity_key}`)) {
        map.set(`key:${r.entity_key}`, val);
      }
    }
  } catch {
    // non-fatal
  }
  return map;
}

function loadLatestAllTimeArtistTotals(
  db: ReturnType<typeof getDb>,
  platform: "spotify" | "audiomack" | "youtube"
): Map<string, number> {
  const map = new Map<string, number>();
  try {
    const maxRow = db
      .prepare(
        `SELECT MAX(snapshot_date) AS d FROM all_time_entries
         WHERE platform = ? AND category = 'artists'`
      )
      .get(platform) as { d: string | null } | undefined;
    if (!maxRow?.d) return map;
    const rows = db
      .prepare(
        `SELECT title, total_streams FROM all_time_entries
         WHERE platform = ? AND category = 'artists' AND snapshot_date = ? AND total_streams > 0`
      )
      .all(platform, maxRow.d) as Array<{ title: string; total_streams: number }>;
    for (const r of rows) {
      const norm = normalizeArtistName(r.title);
      if (norm && !map.has(norm)) map.set(norm, Number(r.total_streams));
    }
  } catch {
    // non-fatal
  }
  return map;
}

export async function getArtistDirectoryList(): Promise<ArtistDirectoryItem[]> {
  const db = getDb();
  const artists = db
    .prepare(
      `SELECT id, name, normalized_name, country_code, spotify_id, apple_artist_id,
              youtube_channel_id, youtube_handle, image_url, spotify_followers,
              genres, bio, verified_by_admin
       FROM artists
       WHERE is_tanzanian = 1
       ORDER BY name ASC`
    )
    .all() as unknown as RawArtistRow[];

  const avatarMap = await getVerifiedArtistAvatarMap();
  const ytViewsMap = getPublicYouTubeArtistViewsMap();

  const flagshipMap = loadLatestArtistChartStandings(db, "all_dsp_artists");
  const ytRankMap = loadLatestArtistChartStandings(db, "youtube_artists");
  const spRankMap = loadLatestArtistChartStandings(db, "spotify_artists");
  const spMlRankMap = loadLatestArtistChartStandings(db, "spotify_artists_listeners");
  const amRankMap = loadLatestArtistChartStandings(db, "audiomack_artists");
  const apRankMap = loadLatestArtistChartStandings(db, "apple_music_artists");
  const shRankMap = loadLatestArtistChartStandings(db, "shazam_artists");

  const spListenersMap = loadLatestPerfMetricByArtist(db, "spotify", "monthly_listeners", "daily");
  const spLifetimeMap = loadLatestPerfMetricByArtist(db, "spotify", "spotify_streams", "lifetime");
  const spAllTimeFallback = loadLatestAllTimeArtistTotals(db, "spotify");

  const amOverallMap = loadLatestPerfMetricByArtist(db, "audiomack", "audiomack_overall_plays");
  const amAllTimeFallback = loadLatestAllTimeArtistTotals(db, "audiomack");

  // Song & album counts per primary artist
  const songCounts = new Map<string, number>();
  for (const r of db
    .prepare("SELECT primary_artist_id, COUNT(*) AS c FROM songs GROUP BY primary_artist_id")
    .all() as Array<{ primary_artist_id: string; c: number }>) {
    songCounts.set(r.primary_artist_id, Number(r.c));
  }
  const albumCounts = new Map<string, number>();
  for (const r of db
    .prepare("SELECT primary_artist_id, COUNT(*) AS c FROM albums GROUP BY primary_artist_id")
    .all() as Array<{ primary_artist_id: string; c: number }>) {
    albumCounts.set(r.primary_artist_id, Number(r.c));
  }

  // Active weekly charting entries count per artist
  const latestWeek = getLatestWeeklyEdition(db);
  const activeCountMap = new Map<string, number>();
  if (latestWeek) {
    const activeRows = db
      .prepare(
        `SELECT DISTINCT canonical_id, primary_artist_id, main_artist, featured_artists_json
         FROM chart_entries
         WHERE period_type = 'weekly' AND scope = 'tanzanian' AND tracking_week = ?
           AND chart_slug = 'all_dsp_songs'`
      )
      .all(latestWeek) as Array<{
      canonical_id: string;
      primary_artist_id: string | null;
      main_artist: string | null;
      featured_artists_json: string | null;
    }>;
    for (const r of activeRows) {
      if (r.primary_artist_id) {
        activeCountMap.set(r.primary_artist_id, (activeCountMap.get(r.primary_artist_id) ?? 0) + 1);
      }
      for (const fn of parseJsonStringArray(r.featured_artists_json)) {
        const fnNorm = normalizeArtistName(fn);
        if (fnNorm) {
          activeCountMap.set(`norm:${fnNorm}`, (activeCountMap.get(`norm:${fnNorm}`) ?? 0) + 1);
        }
      }
    }
  }

  const items: ArtistDirectoryItem[] = artists.map((a) => {
    const norm = normalizeArtistName(a.name);
    const fs = flagshipMap.get(`id:${a.id}`) ?? flagshipMap.get(norm) ?? null;
    const ytR = ytRankMap.get(`id:${a.id}`) ?? ytRankMap.get(norm) ?? null;
    const spR = spRankMap.get(`id:${a.id}`) ?? spRankMap.get(norm) ?? null;
    const spMlR = spMlRankMap.get(`id:${a.id}`) ?? spMlRankMap.get(norm) ?? null;
    const amR = amRankMap.get(`id:${a.id}`) ?? amRankMap.get(norm) ?? null;
    const apR = apRankMap.get(`id:${a.id}`) ?? apRankMap.get(norm) ?? null;
    const shR = shRankMap.get(`id:${a.id}`) ?? shRankMap.get(norm) ?? null;

    const ytSnap = ytViewsMap.get(norm) ?? null;
    const spMlVal =
      (a.spotify_id ? spListenersMap.get(`key:spotify_artist::${a.spotify_id}`)?.value : undefined) ??
      spListenersMap.get(norm)?.value ??
      (spMlR?.totalPoints && spMlR.totalPoints > 1000 ? spMlR.totalPoints : null);

    const spLifetimeVal =
      (a.spotify_id ? spLifetimeMap.get(`key:spotify::artist::${a.spotify_id}`)?.value : undefined) ??
      spLifetimeMap.get(norm)?.value ??
      spAllTimeFallback.get(norm) ??
      null;

    const amVal = amOverallMap.get(norm)?.value ?? amAllTimeFallback.get(norm) ?? null;

    const ytTotal = ytSnap?.totalViews ?? null;
    const combinedTrackedReach = (ytTotal ?? 0) + (spLifetimeVal ?? 0) + (amVal ?? 0);

    const genres = parseGenres(a.genres);
    const primaryGenre = genres[0] || "Bongo Flava";

    return {
      id: a.id,
      slug: artistProfileSlug(a.name),
      name: a.name,
      normalizedName: norm,
      countryCode: a.country_code || "TZ",
      artworkUrl: resolveArtistAvatar(a.name, a.image_url, avatarMap),
      genres,
      primaryGenre,
      verifiedByAdmin: a.verified_by_admin === 1,
      flagshipRank: fs?.rank ?? null,
      flagshipMovement: fs?.movementType ?? null,
      flagshipMovementDelta: fs?.movementDelta ?? null,
      flagshipPeak: fs?.peakRank ?? null,
      flagshipWoc: fs?.weeksOnChart ?? null,
      youtubeRank: ytR?.rank ?? null,
      spotifyRank: spR?.rank ?? null,
      spotifyListenersRank: spMlR?.rank ?? null,
      audiomackRank: amR?.rank ?? null,
      appleMusicRank: apR?.rank ?? null,
      shazamRank: shR?.rank ?? null,
      youtubeTotalViews: ytTotal,
      youtubeDailyViews: ytSnap?.dailyViews ?? null,
      youtubeSubscribers: ytSnap?.subscribers ?? null,
      spotifyMonthlyListeners: spMlVal != null ? Math.round(spMlVal) : null,
      spotifyLifetimeStreams: spLifetimeVal != null ? Math.round(spLifetimeVal) : null,
      audiomackTotalPlays: amVal != null ? Math.round(amVal) : null,
      combinedTrackedReach: Math.round(combinedTrackedReach),
      trackedSongsCount: songCounts.get(a.id) ?? 0,
      trackedAlbumsCount: albumCounts.get(a.id) ?? 0,
      activeChartingCount:
        (activeCountMap.get(a.id) ?? 0) + (activeCountMap.get(`norm:${norm}`) ?? 0),
    };
  });

  items.sort((a, b) => {
    const aHasRank = a.flagshipRank != null;
    const bHasRank = b.flagshipRank != null;
    if (aHasRank !== bHasRank) return aHasRank ? -1 : 1;
    if (aHasRank && bHasRank && a.flagshipRank !== b.flagshipRank) {
      return a.flagshipRank! - b.flagshipRank!;
    }
    if (b.combinedTrackedReach !== a.combinedTrackedReach) {
      return b.combinedTrackedReach - a.combinedTrackedReach;
    }
    if ((b.spotifyMonthlyListeners ?? 0) !== (a.spotifyMonthlyListeners ?? 0)) {
      return (b.spotifyMonthlyListeners ?? 0) - (a.spotifyMonthlyListeners ?? 0);
    }
    return a.name.localeCompare(b.name);
  });

  return items;
}

export async function getArtistProfileBySlug(slug: string): Promise<ArtistProfileData | null> {
  const db = getDb();
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return null;

  const allTz = db
    .prepare(
      `SELECT id, name, normalized_name, country_code, spotify_id, apple_artist_id,
              youtube_channel_id, youtube_handle, image_url, spotify_followers,
              genres, bio, verified_by_admin
       FROM artists
       WHERE is_tanzanian = 1`
    )
    .all() as unknown as RawArtistRow[];

  const artist =
    allTz.find((a) => artistProfileSlug(a.name) === cleanSlug) ??
    allTz.find((a) => a.normalized_name === cleanSlug.replace(/-/g, " "));
  if (!artist) return null;

  const norm = normalizeArtistName(artist.name);
  const avatarMap = await getVerifiedArtistAvatarMap();
  const artworkUrl = resolveArtistAvatar(artist.name, artist.image_url, avatarMap);
  const genres = parseGenres(artist.genres);
  const primaryGenre = genres[0] || "Bongo Flava";

  // External DSP profile links
  let audiomackProfileUrl: string | null = null;
  try {
    const amTracked = db
      .prepare("SELECT slug, name, profile_url FROM audiomack_tracked_artists")
      .all() as Array<{ slug: string; name: string; profile_url: string }>;
    const match = amTracked.find((r) => normalizeArtistName(r.name) === norm);
    if (match?.profile_url) audiomackProfileUrl = match.profile_url;
  } catch {
    // ignore
  }
  if (!audiomackProfileUrl) {
    try {
      const obsAm = db
        .prepare(
          `SELECT external_url FROM dsp_observations
           WHERE dsp = 'audiomack' AND chart_kind = 'artists' AND external_url IS NOT NULL
             AND LOWER(raw_artist) = LOWER(?)
           ORDER BY observed_date DESC LIMIT 1`
        )
        .get(artist.name) as { external_url: string } | undefined;
      if (obsAm?.external_url) audiomackProfileUrl = obsAm.external_url;
    } catch {
      // ignore
    }
  }

  // Standings across all 7 artist charts
  const standingDefs: Array<{
    chartSlug: string;
    label: string;
    shortLabel: string;
    href: string;
    periodLabel: string;
  }> = [
    {
      chartSlug: "all_dsp_artists",
      label: "Bongo Top 25 Artists",
      shortLabel: "Flagship",
      href: "/charts/all-dsp/artists?period=weekly",
      periodLabel: "Weekly",
    },
    {
      chartSlug: "youtube_artists",
      label: "YouTube Tanzania Artists",
      shortLabel: "YouTube",
      href: "/charts/dsp/youtube/artists?period=weekly",
      periodLabel: "Weekly",
    },
    {
      chartSlug: "spotify_artists",
      label: "Spotify Popular in TZ",
      shortLabel: "Spotify TZ",
      href: "/charts/dsp/spotify/artists?period=weekly&view=popular",
      periodLabel: "Weekly",
    },
    {
      chartSlug: "spotify_artists_listeners",
      label: "Spotify Monthly Listeners",
      shortLabel: "Listeners",
      href: "/charts/dsp/spotify/artists?period=weekly&view=listeners",
      periodLabel: "Monthly",
    },
    {
      chartSlug: "audiomack_artists",
      label: "Audiomack Tanzania Artists",
      shortLabel: "Audiomack",
      href: "/charts/dsp/audiomack/artists?period=weekly",
      periodLabel: "Weekly",
    },
    {
      chartSlug: "apple_music_artists",
      label: "Apple Music Tanzania Artists",
      shortLabel: "Apple Music",
      href: "/charts/dsp/apple-music/artists?period=weekly",
      periodLabel: "Weekly",
    },
    {
      chartSlug: "shazam_artists",
      label: "Shazam Tanzania Artists",
      shortLabel: "Shazam",
      href: "/charts/dsp/shazam/artists?period=weekly",
      periodLabel: "Weekly",
    },
  ];

  // Cross-DSP metrics
  const ytViewsMap = getPublicYouTubeArtistViewsMap();
  const ytSnap = ytViewsMap.get(norm) ?? null;

  const spListenersMap = loadLatestPerfMetricByArtist(db, "spotify", "monthly_listeners", "daily");
  const spMlRow =
    (artist.spotify_id ? spListenersMap.get(`key:spotify_artist::${artist.spotify_id}`) : undefined) ??
    spListenersMap.get(norm);

  const spLifetimeMap = loadLatestPerfMetricByArtist(db, "spotify", "spotify_streams", "lifetime");
  const spAllTimeFallback = loadLatestAllTimeArtistTotals(db, "spotify");
  const spLifetimeVal =
    (artist.spotify_id ? spLifetimeMap.get(`key:spotify::artist::${artist.spotify_id}`)?.value : undefined) ??
    spLifetimeMap.get(norm)?.value ??
    spAllTimeFallback.get(norm) ??
    null;

  const amOverallMap = loadLatestPerfMetricByArtist(db, "audiomack", "audiomack_overall_plays");
  const amAccountMap = loadLatestPerfMetricByArtist(db, "audiomack", "audiomack_account_plays");
  const amAlbumMap = loadLatestPerfMetricByArtist(db, "audiomack", "audiomack_album_plays");
  const amFeatMap = loadLatestPerfMetricByArtist(db, "audiomack", "audiomack_featured_plays");
  const amAllTimeFallback = loadLatestAllTimeArtistTotals(db, "audiomack");

  const amOverallVal = amOverallMap.get(norm)?.value ?? amAllTimeFallback.get(norm) ?? null;
  const amAccountVal = amAccountMap.get(norm)?.value ?? null;
  const amAlbumVal = amAlbumMap.get(norm)?.value ?? null;
  const amFeatVal = amFeatMap.get(norm)?.value ?? null;

  const standings: ArtistPlatformStanding[] = standingDefs.map((def) => {
    const m = loadLatestArtistChartStandings(db, def.chartSlug);
    const s = m.get(`id:${artist.id}`) ?? m.get(norm) ?? null;
    let metricValue: number | null = null;
    let metricLabel: string | null = null;
    if (def.chartSlug === "spotify_artists_listeners") {
      metricValue = spMlRow?.value ?? (s?.totalPoints && s.totalPoints > 1000 ? s.totalPoints : null);
      metricLabel = "Monthly Listeners";
    } else if (def.chartSlug === "youtube_artists" && ytSnap?.totalViews) {
      metricValue = ytSnap.totalViews;
      metricLabel = "Channel Views";
    } else if (def.chartSlug === "audiomack_artists" && amOverallVal) {
      metricValue = amOverallVal;
      metricLabel = "Total Plays";
    }
    return {
      chartSlug: def.chartSlug,
      label: def.label,
      shortLabel: def.shortLabel,
      href: def.href,
      rank: s?.rank ?? null,
      movementType: s?.movementType ?? null,
      movementDelta: s?.movementDelta ?? null,
      peakRank: s?.peakRank ?? null,
      weeksOnChart: s?.weeksOnChart ?? null,
      metricValue: metricValue != null ? Math.round(metricValue) : null,
      metricLabel,
      periodLabel: def.periodLabel,
    };
  });

  const flagshipStanding = standings[0]?.rank != null ? standings[0] : null;
  const spotifyTzRank = standings.find((s) => s.chartSlug === "spotify_artists")?.rank ?? null;
  const audiomackTzRank = standings.find((s) => s.chartSlug === "audiomack_artists")?.rank ?? null;

  // Build songs & albums catalog counts + cross-table artwork lookup (including featured songs, Spotify cache, All-Time, and Chart entries)
  const artistSongsRows = db
    .prepare("SELECT id, title, artwork_url FROM songs WHERE primary_artist_id = ?")
    .all(artist.id) as Array<{ id: string; title: string; artwork_url: string | null }>;
  const artistAlbumsRows = db
    .prepare("SELECT id, title, artwork_url FROM albums WHERE primary_artist_id = ?")
    .all(artist.id) as Array<{ id: string; title: string; artwork_url: string | null }>;

  const songArtByNorm = new Map<string, string>();
  const albumArtByNorm = new Map<string, string>();
  const trackArtById = new Map<string, string>();
  const albumArtById = new Map<string, string>();

  for (const s of artistSongsRows) {
    const nt = normalizeTitle(cleanTitleForDedup(s.title));
    if (nt && s.artwork_url && !songArtByNorm.has(nt)) songArtByNorm.set(nt, s.artwork_url);
  }
  for (const al of artistAlbumsRows) {
    const na = stripAlbumNoise(al.title);
    if (na && al.artwork_url && !albumArtByNorm.has(na)) albumArtByNorm.set(na, al.artwork_url);
  }

  // Enrich from spotify_catalog_cache, global songs/albums, all_time_entries, and chart_entries
  try {
    for (const c of db
      .prepare("SELECT entity_type, entity_id, title, artwork_url FROM spotify_catalog_cache WHERE artwork_url IS NOT NULL AND artwork_url != ''")
      .all() as Array<{ entity_type: string; entity_id: string; title: string; artwork_url: string }>) {
      if (c.entity_type === "track") {
        trackArtById.set(c.entity_id, c.artwork_url);
        const nt = normalizeTitle(cleanTitleForDedup(c.title));
        if (nt && !songArtByNorm.has(nt)) songArtByNorm.set(nt, c.artwork_url);
      } else if (c.entity_type === "album") {
        albumArtById.set(c.entity_id, c.artwork_url);
        const na = stripAlbumNoise(c.title);
        if (na && !albumArtByNorm.has(na)) albumArtByNorm.set(na, c.artwork_url);
      }
    }
    for (const s of db
      .prepare("SELECT spotify_track_id, title, artwork_url FROM songs WHERE artwork_url IS NOT NULL AND artwork_url != ''")
      .all() as Array<{ spotify_track_id: string | null; title: string; artwork_url: string }>) {
      if (s.spotify_track_id && !trackArtById.has(s.spotify_track_id)) {
        trackArtById.set(s.spotify_track_id, s.artwork_url);
      }
      const nt = normalizeTitle(cleanTitleForDedup(s.title));
      if (nt && !songArtByNorm.has(nt)) songArtByNorm.set(nt, s.artwork_url);
    }
    for (const al of db
      .prepare("SELECT spotify_album_id, title, artwork_url FROM albums WHERE artwork_url IS NOT NULL AND artwork_url != ''")
      .all() as Array<{ spotify_album_id: string | null; title: string; artwork_url: string }>) {
      if (al.spotify_album_id && !albumArtById.has(al.spotify_album_id)) {
        albumArtById.set(al.spotify_album_id, al.artwork_url);
      }
      const na = stripAlbumNoise(al.title);
      if (na && !albumArtByNorm.has(na)) albumArtByNorm.set(na, al.artwork_url);
    }
    for (const at of db
      .prepare("SELECT category, entity_key, title, artwork_url FROM all_time_entries WHERE artwork_url IS NOT NULL AND artwork_url != ''")
      .all() as Array<{ category: string; entity_key: string; title: string; artwork_url: string }>) {
      const extId = at.entity_key.split("::").pop();
      if (at.category === "songs") {
        if (extId && !trackArtById.has(extId)) trackArtById.set(extId, at.artwork_url);
        const nt = normalizeTitle(cleanTitleForDedup(at.title));
        if (nt && !songArtByNorm.has(nt)) songArtByNorm.set(nt, at.artwork_url);
      } else if (at.category === "albums") {
        if (extId && !albumArtById.has(extId)) albumArtById.set(extId, at.artwork_url);
        const na = stripAlbumNoise(at.title);
        if (na && !albumArtByNorm.has(na)) albumArtByNorm.set(na, at.artwork_url);
      }
    }
  } catch {
    // ignore non-critical enrichment errors
  }

  // Helper to merge & sort Top 5 songs or albums per platform
  const dedupAndTop5 = (items: ArtistPlatformItem[], sortMode: "metric" | "rank"): ArtistPlatformItem[] => {
    const map = new Map<string, ArtistPlatformItem>();
    for (const item of items) {
      const cleaned = cleanTitleForDedup(item.title);
      const normKey = normalizeTitle(cleaned) || stripAlbumNoise(item.title);
      if (!normKey) continue;
      const existing = map.get(normKey);
      if (!existing) {
        map.set(normKey, { ...item, title: cleaned || item.title });
      } else {
        // Merge best metric, artwork, rank, peak, WoC, sourceUrl
        if ((item.metricValue ?? 0) > (existing.metricValue ?? 0)) {
          existing.metricValue = item.metricValue;
          if (item.title.length <= existing.title.length + 12) existing.title = cleaned || item.title;
        }
        if (!existing.artworkUrl && item.artworkUrl) existing.artworkUrl = item.artworkUrl;
        if (!existing.sourceUrl && item.sourceUrl) existing.sourceUrl = item.sourceUrl;
        if (item.currentRank != null && (existing.currentRank == null || item.currentRank < existing.currentRank)) {
          existing.currentRank = item.currentRank;
        }
        if (item.peakRank != null && (existing.peakRank == null || item.peakRank < existing.peakRank)) {
          existing.peakRank = item.peakRank;
        }
        if (item.weeksOnChart != null && (existing.weeksOnChart == null || item.weeksOnChart > existing.weeksOnChart)) {
          existing.weeksOnChart = item.weeksOnChart;
        }
        if (item.role === "Lead") existing.role = "Lead";
        if (item.platformBreakdown && !existing.platformBreakdown) {
          existing.platformBreakdown = item.platformBreakdown;
        }
      }
    }

    const list = Array.from(map.values());
    if (sortMode === "metric") {
      list.sort((a, b) => {
        const aHas = (a.metricValue ?? 0) > 0;
        const bHas = (b.metricValue ?? 0) > 0;
        if (aHas !== bHas) return aHas ? -1 : 1;
        if (aHas && bHas && (b.metricValue ?? 0) !== (a.metricValue ?? 0)) {
          return (b.metricValue ?? 0) - (a.metricValue ?? 0);
        }
        const aR = a.currentRank ?? 999;
        const bR = b.currentRank ?? 999;
        if (aR !== bR) return aR - bR;
        return (a.peakRank ?? 999) - (b.peakRank ?? 999);
      });
    } else {
      list.sort((a, b) => {
        const aR = a.currentRank ?? 999;
        const bR = b.currentRank ?? 999;
        if (aR !== bR) return aR - bR;
        const aP = a.peakRank ?? 999;
        const bP = b.peakRank ?? 999;
        if (aP !== bP) return aP - bP;
        return (b.weeksOnChart ?? 0) - (a.weeksOnChart ?? 0);
      });
    }
    return list.slice(0, 5);
  };

  // Fetch helper for all_time_entries
  const loadAllTimeForArtist = (
    platform: "all_dsp" | "spotify" | "youtube" | "audiomack",
    category: "songs" | "albums"
  ): ArtistPlatformItem[] => {
    try {
      const maxRow = db
        .prepare(
          `SELECT MAX(snapshot_date) AS d FROM all_time_entries WHERE platform = ? AND category = ?`
        )
        .get(platform, category) as { d: string | null } | undefined;
      if (!maxRow?.d) return [];
      const rows = db
        .prepare(
          `SELECT entity_key, title, artist, artwork_url, total_streams, rank, peak_rank, breakdown_json
           FROM all_time_entries
           WHERE platform = ? AND category = ? AND snapshot_date = ? AND total_streams > 0
           ORDER BY total_streams DESC`
        )
        .all(platform, category, maxRow.d) as Array<{
        entity_key: string;
        title: string;
        artist: string;
        artwork_url: string | null;
        total_streams: number;
        rank: number;
        peak_rank: number;
        breakdown_json: string | null;
      }>;
      const out: ArtistPlatformItem[] = [];
      for (const r of rows) {
        const match = artistCreditMatches(r.artist, norm);
        if (!match.matched) continue;
        let breakdown: Record<string, number> | undefined;
        try {
          if (r.breakdown_json) breakdown = JSON.parse(r.breakdown_json) as Record<string, number>;
        } catch {
          // ignore
        }
        out.push({
          id: `${platform}-${category}-${r.entity_key}`,
          title: r.title,
          artistCredit: r.artist,
          artworkUrl:
            r.artwork_url ||
            (category === "songs"
              ? songArtByNorm.get(normalizeTitle(cleanTitleForDedup(r.title))) ?? null
              : albumArtByNorm.get(stripAlbumNoise(r.title)) ?? null),
          role: match.role,
          metricValue: Math.round(Number(r.total_streams)),
          metricUnit:
            platform === "youtube" ? "views" : platform === "audiomack" ? "plays" : "streams",
          currentRank: r.rank,
          peakRank: r.peak_rank,
          weeksOnChart: null,
          sourceUrl: null,
          platformBreakdown: breakdown,
        });
      }
      return out;
    } catch {
      return [];
    }
  };

  // Fetch helper for performance_snapshots
  const loadPerfForArtist = (
    dsp: "spotify" | "audiomack" | "youtube",
    entityType: "song" | "album",
    metricType: string,
    metricUnit: "streams" | "views" | "plays"
  ): ArtistPlatformItem[] => {
    try {
      const rows = db
        .prepare(
          `SELECT entity_key, title, artist, metric_value, source_url, measurement_date
           FROM performance_snapshots
           WHERE dsp = ? AND entity_type = ? AND metric_type = ?
             AND metric_value IS NOT NULL AND metric_value > 0
           ORDER BY measurement_date DESC, metric_value DESC`
        )
        .all(dsp, entityType, metricType) as Array<{
        entity_key: string;
        title: string;
        artist: string;
        metric_value: number;
        source_url: string | null;
        measurement_date: string;
      }>;
      const out: ArtistPlatformItem[] = [];
      for (const r of rows) {
        const match = artistCreditMatches(r.artist, norm);
        if (!match.matched) continue;
        const extId = r.entity_key.split("::").pop() || "";
        out.push({
          id: `perf-${dsp}-${entityType}-${r.entity_key}`,
          title: r.title,
          artistCredit: r.artist,
          artworkUrl:
            entityType === "song"
              ? trackArtById.get(extId) ??
                songArtByNorm.get(normalizeTitle(cleanTitleForDedup(r.title))) ??
                null
              : albumArtById.get(extId) ??
                albumArtByNorm.get(stripAlbumNoise(r.title)) ??
                null,
          role: match.role,
          metricValue: Math.round(Number(r.metric_value)),
          metricUnit,
          currentRank: null,
          peakRank: null,
          weeksOnChart: null,
          sourceUrl: r.source_url,
        });
      }
      return out;
    } catch {
      return [];
    }
  };

  // Fetch helper for chart_entries history (songs/albums)
  const loadChartHistoryForArtist = (
    chartSlug: string,
    entityType: "song" | "album",
    metricUnit: "streams" | "views" | "plays" | "rank"
  ): ArtistPlatformItem[] => {
    const maxWeekRow = db
      .prepare(
        `SELECT MAX(tracking_week) AS w FROM chart_entries
         WHERE chart_slug = ? AND period_type = 'weekly' AND scope = 'tanzanian'`
      )
      .get(chartSlug) as { w: string | null } | undefined;
    const latestWeekForChart = maxWeekRow?.w ?? null;

    const rows = db
      .prepare(
        `SELECT canonical_id, primary_artist_id, display_title, display_artist, main_artist,
                featured_artists_json, artwork_url, rank, peak_rank, weeks_on_chart, tracking_week
         FROM chart_entries
         WHERE chart_slug = ? AND period_type = 'weekly' AND scope = 'tanzanian' AND entity_type = ?
         ORDER BY tracking_week DESC, rank ASC`
      )
      .all(chartSlug, entityType) as Array<{
      canonical_id: string;
      primary_artist_id: string | null;
      display_title: string;
      display_artist: string;
      main_artist: string | null;
      featured_artists_json: string | null;
      artwork_url: string | null;
      rank: number;
      peak_rank: number;
      weeks_on_chart: number;
      tracking_week: string;
    }>;

    const grouped = new Map<string, ArtistPlatformItem>();
    for (const r of rows) {
      let matched = r.primary_artist_id === artist.id;
      let role: "Lead" | "Featured" = "Lead";
      if (!matched) {
        const creditMatch = artistCreditMatches(r.display_artist, norm);
        if (creditMatch.matched) {
          matched = true;
          role = creditMatch.role;
        } else {
          const feats = parseJsonStringArray(r.featured_artists_json);
          if (feats.some((f) => normalizeArtistName(f) === norm)) {
            matched = true;
            role = "Featured";
          }
        }
      } else {
        const mNorm = r.main_artist ? normalizeArtistName(r.main_artist) : norm;
        if (mNorm !== norm) role = "Featured";
      }
      if (!matched) continue;

      const existing = grouped.get(r.canonical_id);
      const isCurrent = latestWeekForChart != null && r.tracking_week === latestWeekForChart;
      if (!existing) {
        grouped.set(r.canonical_id, {
          id: `ce-${chartSlug}-${r.canonical_id}`,
          title: r.display_title,
          artistCredit: r.display_artist,
          artworkUrl: r.artwork_url,
          role,
          metricValue: null,
          metricUnit,
          currentRank: isCurrent ? r.rank : null,
          peakRank: r.peak_rank,
          weeksOnChart: r.weeks_on_chart,
          sourceUrl: null,
        });
      } else {
        if (isCurrent && (existing.currentRank == null || r.rank < existing.currentRank)) {
          existing.currentRank = r.rank;
        }
        if (r.peak_rank < (existing.peakRank ?? 999)) existing.peakRank = r.peak_rank;
        if (r.weeks_on_chart > (existing.weeksOnChart ?? 0)) existing.weeksOnChart = r.weeks_on_chart;
        if (!existing.artworkUrl && r.artwork_url) existing.artworkUrl = r.artwork_url;
      }
    }
    return Array.from(grouped.values());
  };

  // YouTube extra video views from youtube_album_videos + dsp_observations
  const ytExtraSongs: ArtistPlatformItem[] = [];
  const ytExtraAlbums: ArtistPlatformItem[] = [];
  try {
    const albVids = db
      .prepare(
        `SELECT yv.video_id, yv.raw_title, yv.latest_views, al.id AS album_id, al.title AS album_title,
                al.artist_credit, al.artwork_url
         FROM youtube_album_videos yv
         INNER JOIN albums al ON al.id = yv.album_id
         WHERE al.primary_artist_id = ? AND yv.latest_views > 0
         ORDER BY yv.latest_views DESC`
      )
      .all(artist.id) as Array<{
      video_id: string;
      raw_title: string;
      latest_views: number;
      album_id: string;
      album_title: string;
      artist_credit: string;
      artwork_url: string | null;
    }>;

    const albSumMap = new Map<string, { title: string; credit: string; art: string | null; views: number }>();
    for (const v of albVids) {
      let songTitle = cleanTitleForDedup(v.raw_title);
      if (songTitle.includes(" - ")) {
        const idx = songTitle.indexOf(" - ");
        const right = songTitle.slice(idx + 3).trim();
        if (right.length >= 2) songTitle = right;
      }
      ytExtraSongs.push({
        id: `yt-albvid-${v.video_id}`,
        title: songTitle,
        artistCredit: v.artist_credit,
        artworkUrl: v.artwork_url,
        role: "Lead",
        metricValue: Math.round(Number(v.latest_views)),
        metricUnit: "views",
        currentRank: null,
        peakRank: null,
        weeksOnChart: null,
        sourceUrl: `https://www.youtube.com/watch?v=${v.video_id}`,
      });

      const prevAlb = albSumMap.get(v.album_id);
      if (prevAlb) {
        prevAlb.views += Number(v.latest_views);
      } else {
        albSumMap.set(v.album_id, {
          title: v.album_title,
          credit: v.artist_credit,
          art: v.artwork_url,
          views: Number(v.latest_views),
        });
      }
    }
    for (const [albId, alb] of albSumMap.entries()) {
      ytExtraAlbums.push({
        id: `yt-albsum-${albId}`,
        title: alb.title,
        artistCredit: alb.credit,
        artworkUrl: alb.art,
        role: "Lead",
        metricValue: Math.round(alb.views),
        metricUnit: "views",
        currentRank: null,
        peakRank: null,
        weeksOnChart: null,
        sourceUrl: null,
      });
    }
  } catch {
    // non-fatal
  }

  try {
    const ytObsRows = db
      .prepare(
        `SELECT s.id, s.title, s.artist_credit, s.artwork_url, MAX(o.metric_value) AS max_views,
                MAX(o.external_url) AS ext_url
         FROM dsp_observations o
         JOIN dsp_mappings m ON m.dsp = o.dsp AND m.external_key = o.external_key
         JOIN songs s ON s.id = m.canonical_id
         WHERE o.dsp IN ('youtube_trending', 'youtube_weekly', 'youtube')
           AND o.metric_value IS NOT NULL AND o.metric_value > 0
           AND s.primary_artist_id = ?
         GROUP BY s.id
         ORDER BY max_views DESC`
      )
      .all(artist.id) as Array<{
      id: string;
      title: string;
      artist_credit: string;
      artwork_url: string | null;
      max_views: number;
      ext_url: string | null;
    }>;
    for (const r of ytObsRows) {
      ytExtraSongs.push({
        id: `yt-obs-${r.id}`,
        title: r.title,
        artistCredit: r.artist_credit,
        artworkUrl: r.artwork_url,
        role: "Lead",
        metricValue: Math.round(Number(r.max_views)),
        metricUnit: "views",
        currentRank: null,
        peakRank: null,
        weeksOnChart: null,
        sourceUrl: r.ext_url,
      });
    }
  } catch {
    // non-fatal
  }

  // Assemble the 6 platform catalogs
  const catalogs: Record<ArtistPlatformTabId, ArtistPlatformCatalog> = {
    all_dsp: {
      platform: "all_dsp",
      label: "All DSPs",
      metricKind: "streams",
      supportsAlbums: true,
      note: "Combined tracked lifetime reach across YouTube views, Spotify streams, and Audiomack plays.",
      songs: dedupAndTop5(
        [
          ...loadAllTimeForArtist("all_dsp", "songs"),
          ...loadChartHistoryForArtist("all_dsp_songs", "song", "streams"),
        ],
        "metric"
      ),
      albums: dedupAndTop5(
        [
          ...loadAllTimeForArtist("all_dsp", "albums"),
          ...loadChartHistoryForArtist("all_dsp_albums", "album", "streams"),
        ],
        "metric"
      ),
    },
    spotify: {
      platform: "spotify",
      label: "Spotify",
      metricKind: "streams",
      supportsAlbums: true,
      note:
        spLifetimeVal == null
          ? "Showing live Spotify Tanzania chart standings. Lifetime play counts appear when published on Kworb."
          : "Lifetime Spotify streams from Kworb alongside current Spotify Tanzania chart rankings.",
      songs: dedupAndTop5(
        [
          ...loadPerfForArtist("spotify", "song", "spotify_streams", "streams"),
          ...loadAllTimeForArtist("spotify", "songs"),
          ...loadChartHistoryForArtist("spotify_songs", "song", "streams"),
        ],
        "metric"
      ),
      albums: dedupAndTop5(
        [
          ...loadPerfForArtist("spotify", "album", "spotify_streams", "streams"),
          ...loadAllTimeForArtist("spotify", "albums"),
          ...loadChartHistoryForArtist("spotify_albums", "album", "streams"),
        ],
        "metric"
      ),
    },
    youtube: {
      platform: "youtube",
      label: "YouTube",
      metricKind: "views",
      supportsAlbums: true,
      note: "Official music video views, channel catalog totals, and matched album audio/visualizer views.",
      songs: dedupAndTop5(
        [
          ...loadAllTimeForArtist("youtube", "songs"),
          ...ytExtraSongs,
          ...loadChartHistoryForArtist("youtube_songs", "song", "views"),
        ],
        "metric"
      ),
      albums: dedupAndTop5(
        [
          ...loadAllTimeForArtist("youtube", "albums"),
          ...loadPerfForArtist("youtube", "album", "views", "views"),
          ...ytExtraAlbums,
        ],
        "metric"
      ),
    },
    audiomack: {
      platform: "audiomack",
      label: "Audiomack",
      metricKind: "plays",
      supportsAlbums: true,
      note: "Verified Audiomack play counts across solo, lead, and featured catalog entries.",
      songs: dedupAndTop5(
        [
          ...loadPerfForArtist("audiomack", "song", "audiomack_plays", "plays"),
          ...loadAllTimeForArtist("audiomack", "songs"),
          ...loadChartHistoryForArtist("audiomack_songs", "song", "plays"),
        ],
        "metric"
      ),
      albums: dedupAndTop5(
        [
          ...loadPerfForArtist("audiomack", "album", "audiomack_plays", "plays"),
          ...loadAllTimeForArtist("audiomack", "albums"),
          ...loadChartHistoryForArtist("audiomack_albums", "album", "plays"),
        ],
        "metric"
      ),
    },
    apple_music: {
      platform: "apple_music",
      label: "Apple Music",
      metricKind: "rank",
      supportsAlbums: true,
      note: "Apple Music publishes official Tanzania chart rankings only (stream counts are not public).",
      songs: dedupAndTop5(
        loadChartHistoryForArtist("apple_music_songs", "song", "rank"),
        "rank"
      ),
      albums: dedupAndTop5(
        loadChartHistoryForArtist("apple_music_albums", "album", "rank"),
        "rank"
      ),
    },
    shazam: {
      platform: "shazam",
      label: "Shazam",
      metricKind: "rank",
      supportsAlbums: false,
      note: "Shazam tracks song discovery rankings in Tanzania only (albums are not tracked on Shazam).",
      songs: dedupAndTop5(
        loadChartHistoryForArtist("shazam_songs", "song", "rank"),
        "rank"
      ),
      albums: [],
    },
  };

  // Currently Charting This Week (latest weekly edition across flagship + individual DSPs)
  const latestWeeklyEdition = getLatestWeeklyEdition(db);
  const chartingNowMap = new Map<string, ArtistChartingNowItem>();

  if (latestWeeklyEdition) {
    const activeSlugs = [
      "all_dsp_songs",
      "all_dsp_albums",
      "apple_music_songs",
      "apple_music_albums",
      "spotify_songs",
      "spotify_albums",
      "youtube_songs",
      "audiomack_songs",
      "audiomack_albums",
      "shazam_songs",
    ];
    const placeholders = activeSlugs.map(() => "?").join(",");
    const weekRows = db
      .prepare(
        `SELECT chart_slug, entity_type, canonical_id, primary_artist_id, display_title,
                display_artist, main_artist, featured_artists_json, artwork_url,
                rank, movement_type, movement_delta, peak_rank, weeks_on_chart
         FROM chart_entries
         WHERE period_type = 'weekly' AND scope = 'tanzanian' AND tracking_week = ?
           AND chart_slug IN (${placeholders})
         ORDER BY rank ASC`
      )
      .all(latestWeeklyEdition, ...activeSlugs) as Array<{
      chart_slug: string;
      entity_type: "song" | "album";
      canonical_id: string;
      primary_artist_id: string | null;
      display_title: string;
      display_artist: string;
      main_artist: string | null;
      featured_artists_json: string | null;
      artwork_url: string | null;
      rank: number;
      movement_type: string;
      movement_delta: number | null;
      peak_rank: number;
      weeks_on_chart: number;
    }>;

    for (const r of weekRows) {
      let matched = r.primary_artist_id === artist.id;
      let role: "Lead" | "Featured" = "Lead";
      if (!matched) {
        const cm = artistCreditMatches(r.display_artist, norm);
        if (cm.matched) {
          matched = true;
          role = cm.role;
        } else {
          const feats = parseJsonStringArray(r.featured_artists_json);
          if (feats.some((f) => normalizeArtistName(f) === norm)) {
            matched = true;
            role = "Featured";
          }
        }
      } else if (r.main_artist && normalizeArtistName(r.main_artist) !== norm) {
        role = "Featured";
      }
      if (!matched) continue;

      const key = `${r.entity_type}::${r.canonical_id}`;
      let item = chartingNowMap.get(key);
      if (!item) {
        item = {
          canonicalId: r.canonical_id,
          entityType: r.entity_type,
          title: r.display_title,
          artistCredit: r.display_artist,
          artworkUrl: r.artwork_url,
          role,
          flagshipRank: null,
          movementType: null,
          movementDelta: null,
          peakRank: r.peak_rank,
          weeksOnChart: r.weeks_on_chart,
          dspRanks: [],
        };
        chartingNowMap.set(key, item);
      }
      if (!item.artworkUrl && r.artwork_url) item.artworkUrl = r.artwork_url;
      if (r.chart_slug === "all_dsp_songs" || r.chart_slug === "all_dsp_albums") {
        item.flagshipRank = r.rank;
        item.movementType = r.movement_type;
        item.movementDelta = r.movement_delta;
        item.peakRank = r.peak_rank;
        item.weeksOnChart = r.weeks_on_chart;
      } else {
        const dspKey = r.chart_slug.replace(/_(songs|albums)$/, "");
        const dspMeta = DSP_LABELS[dspKey];
        if (dspMeta && !item.dspRanks.some((d) => d.dsp === dspKey)) {
          item.dspRanks.push({
            dsp: dspKey,
            label: dspMeta.label,
            rank: r.rank,
            href: r.entity_type === "album" ? dspMeta.albumHref : dspMeta.songHref,
          });
        }
      }
    }
  }

  const chartingNow = Array.from(chartingNowMap.values()).sort((a, b) => {
    const aHasFs = a.flagshipRank != null;
    const bHasFs = b.flagshipRank != null;
    if (aHasFs !== bHasFs) return aHasFs ? -1 : 1;
    if (aHasFs && bHasFs && a.flagshipRank !== b.flagshipRank) {
      return a.flagshipRank! - b.flagshipRank!;
    }
    const aMin = Math.min(...a.dspRanks.map((d) => d.rank), 999);
    const bMin = Math.min(...b.dspRanks.map((d) => d.rank), 999);
    return aMin - bMin;
  });

  // Career Milestones across all weekly flagship chart history
  const histRows = db
    .prepare(
      `SELECT chart_slug, entity_type, canonical_id, primary_artist_id, display_artist,
              featured_artists_json, rank, tracking_week, total_points
       FROM chart_entries
       WHERE period_type = 'weekly' AND scope = 'tanzanian'
         AND chart_slug IN ('all_dsp_songs', 'all_dsp_albums', 'all_dsp_artists')`
    )
    .all() as Array<{
    chart_slug: string;
    entity_type: "song" | "album" | "artist";
    canonical_id: string;
    primary_artist_id: string | null;
    display_artist: string;
    featured_artists_json: string | null;
    rank: number;
    tracking_week: string;
    total_points: number;
  }>;

  const no1Entities = new Set<string>();
  const top10Entities = new Set<string>();
  const chartedSongs = new Set<string>();
  const chartedAlbums = new Set<string>();
  let bestFlagshipArtistPeak: number | null = null;
  const rankHistoryByWeek = new Map<string, ArtistRankHistoryPoint>();

  for (const r of histRows) {
    let matched = r.primary_artist_id === artist.id || r.canonical_id === artist.id;
    if (!matched && r.entity_type !== "artist") {
      if (artistCreditMatches(r.display_artist, norm).matched) matched = true;
      else if (parseJsonStringArray(r.featured_artists_json).some((f) => normalizeArtistName(f) === norm)) {
        matched = true;
      }
    }
    if (!matched) continue;

    if (r.chart_slug === "all_dsp_artists") {
      if (bestFlagshipArtistPeak == null || r.rank < bestFlagshipArtistPeak) {
        bestFlagshipArtistPeak = r.rank;
      }
      rankHistoryByWeek.set(r.tracking_week, {
        week: r.tracking_week,
        rank: r.rank,
        totalPoints: r.total_points,
      });
    } else if (r.chart_slug === "all_dsp_songs") {
      chartedSongs.add(r.canonical_id);
      if (r.rank === 1) no1Entities.add(`s:${r.canonical_id}`);
      if (r.rank <= 10) top10Entities.add(`s:${r.canonical_id}`);
    } else if (r.chart_slug === "all_dsp_albums") {
      chartedAlbums.add(r.canonical_id);
      if (r.rank === 1) no1Entities.add(`a:${r.canonical_id}`);
      if (r.rank <= 10) top10Entities.add(`a:${r.canonical_id}`);
    }
  }

  const rankHistory = Array.from(rankHistoryByWeek.values())
    .sort((a, b) => a.week.localeCompare(b.week))
    .slice(-12);

  let boomplayTotalPlays: number | null = null;
  let boomplayTzRank: number | null = null;
  try {
    const bpRow = db
      .prepare(
        `SELECT rank, total_streams FROM all_time_entries
         WHERE platform = 'boomplay' AND category = 'artists'
           AND LOWER(TRIM(title)) = LOWER(TRIM(?))
         ORDER BY snapshot_date DESC LIMIT 1`
      )
      .get(artist.name) as { rank?: number; total_streams?: number } | undefined;
    if (bpRow?.total_streams != null && bpRow.total_streams > 0) {
      boomplayTotalPlays = Math.round(bpRow.total_streams);
      boomplayTzRank = bpRow.rank ?? null;
    }
  } catch {
    // non-fatal
  }

  const combinedTrackedReach =
    (ytSnap?.totalViews ?? 0) +
    (spLifetimeVal ?? 0) +
    (amOverallVal ?? 0) +
    (boomplayTotalPlays ?? 0);

  return {
    id: artist.id,
    slug: artistProfileSlug(artist.name),
    name: artist.name,
    normalizedName: norm,
    countryCode: artist.country_code || "TZ",
    artworkUrl,
    bio: artist.bio,
    genres,
    primaryGenre,
    verifiedByAdmin: artist.verified_by_admin === 1,
    externalLinks: {
      spotify: artist.spotify_id ? `https://open.spotify.com/artist/${artist.spotify_id}` : null,
      youtube: artist.youtube_channel_id
        ? `https://www.youtube.com/channel/${artist.youtube_channel_id}`
        : null,
      appleMusic: artist.apple_artist_id
        ? `https://music.apple.com/tz/artist/${artist.apple_artist_id}`
        : null,
      audiomack: audiomackProfileUrl,
    },
    metrics: {
      combinedTrackedReach: Math.round(combinedTrackedReach),
      youtubeTotalViews: ytSnap?.totalViews ?? null,
      youtubeDailyViews: ytSnap?.dailyViews ?? null,
      youtubeWeeklyViews: ytSnap?.weeklyViews ?? null,
      youtubeSubscribers: ytSnap?.subscribers ?? null,
      youtubeVideoCount: ytSnap?.videoCount ?? null,
      youtubeSnapshotDate: ytSnap?.snapshotDate ?? null,
      spotifyMonthlyListeners: spMlRow?.value != null ? Math.round(spMlRow.value) : null,
      spotifyMonthlyListenersDelta: spMlRow?.delta != null ? Math.round(spMlRow.delta) : null,
      spotifyLifetimeStreams: spLifetimeVal != null ? Math.round(spLifetimeVal) : null,
      spotifyFollowers: artist.spotify_followers ?? null,
      spotifyTzRank,
      audiomackOverallPlays: amOverallVal != null ? Math.round(amOverallVal) : null,
      audiomackAccountPlays: amAccountVal != null ? Math.round(amAccountVal) : null,
      audiomackAlbumPlays: amAlbumVal != null ? Math.round(amAlbumVal) : null,
      audiomackFeaturedPlays: amFeatVal != null ? Math.round(amFeatVal) : null,
      audiomackTzRank,
      boomplayTotalPlays,
      boomplayTzRank,
      trackedSongsCount: artistSongsRows.length,
      trackedAlbumsCount: artistAlbumsRows.length,
      activeChartingCount: chartingNow.filter((c) => c.entityType === "song").length,
    },
    standings,
    flagshipStanding,
    catalogs,
    chartingNow,
    milestones: {
      careerNo1Count: no1Entities.size,
      careerTop10Count: top10Entities.size,
      careerChartedSongsCount: chartedSongs.size,
      careerChartedAlbumsCount: chartedAlbums.size,
      bestFlagshipArtistPeak,
    },
    rankHistory,
    latestWeeklyEdition,
  };
}
