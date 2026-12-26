import { getDb } from "./db";

export type VerificationStatus = "verified" | "estimated" | "unavailable";

export interface OverviewMetrics {
  trackedLifetimeSpotifyStreams: number | null;
  trackedLifetimeYoutubeViews: number | null;
  trackedSongs: number;
  trackedArtists: number;
  trackedAlbums: number;
  monitoredDsps: number;
  pendingMappings: number;
  unverifiedArtists: number;
  latestYoutubeDailyViews: number | null;
  latestYoutubeWeeklyViews: number | null;
  latestSpotifyDailyStreams: number | null;
  latestSyncAt: string | null;
  latestSyncStatus: string | null;
  trendPoints: Array<{ label: string; value: number; unit: string }>;
  topDailyMovers: Array<{
    rank: number;
    title: string;
    artist: string;
    dsp: string;
    metricValue: number | null;
    metricUnit: string;
    movementType: string;
  }>;
  recentActivity: Array<{
    id: string;
    timestamp: string;
    type: "ingestion" | "chart" | "content" | "mapping";
    title: string;
    detail: string;
    status: string;
  }>;
}

export interface PerformanceRow {
  id: string;
  rank: number;
  title: string;
  artist: string;
  entityType: "song" | "album" | "artist";
  dsp: string;
  periodType: "daily" | "weekly" | "monthly" | "lifetime";
  metricValue: number | null;
  metricUnit: string;
  previousRank: number | null;
  peakRank: number | null;
  weeksOnChart: number | null;
  movementType: string;
  verificationStatus: VerificationStatus;
  snapshotDate: string;
  artworkUrl: string | null;
}

export interface ContentDiscovery {
  discoveryKey: string;
  category: "daily" | "weekly" | "milestone";
  headline: string;
  supportingStat: string;
  entityTitle: string;
  entityArtist: string;
  dsp: string;
  chartName: string;
  measurementPeriod: string;
  dataTimestamp: string;
  sourceLabel: string;
  verificationStatus: VerificationStatus;
  editorialAngle: string;
  targetUrl: string;
  artworkUrl: string | null;
  rank: number | null;
  peakRank: number | null;
  weeksOnChart: number | null;
}

function formatCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "Unavailable";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString("en-US");
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (!raw || typeof raw !== "string") return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function normalizeEntityKey(title: string, artist: string): string {
  const normTitle = title
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  const primaryArtist = artist
    .toLowerCase()
    .split(/\s*(?:feat\.?|ft\.?|&|,|\bx\b)\s*/i)[0]
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return `${normTitle}::${primaryArtist}`;
}

export function getPerformanceOverview(): OverviewMetrics {
  const db = getDb();

  const songsCount = (
    db.prepare("SELECT COUNT(*) as c FROM songs WHERE is_tanzanian = 1").get() as { c: number }
  ).c;
  const artistsCount = (
    db.prepare("SELECT COUNT(*) as c FROM artists WHERE is_tanzanian = 1").get() as { c: number }
  ).c;
  const albumsCount = (
    db.prepare("SELECT COUNT(*) as c FROM albums WHERE is_tanzanian = 1").get() as { c: number }
  ).c;
  const monitoredDsps = (
    db.prepare("SELECT COUNT(*) as c FROM dsp_integrations WHERE status IN ('operational', 'partial')").get() as {
      c: number;
    }
  ).c;
  const pendingMappings = (
    db.prepare("SELECT COUNT(*) as c FROM dsp_mappings WHERE status = 'pending'").get() as {
      c: number;
    }
  ).c;
  const unverifiedArtists = (
    db.prepare("SELECT COUNT(*) as c FROM artists WHERE is_tanzanian = 1 AND verified_by_admin = 0").get() as {
      c: number;
    }
  ).c;

  // Lifetime Spotify Streams (sum of tracked TZ all-time songs — verified)
  const spLifetimeRow = db
    .prepare(
      "SELECT SUM(total_streams) as total FROM all_time_entries WHERE platform = 'spotify' AND category = 'songs' AND total_streams > 0"
    )
    .get() as { total: number | null };

  // Lifetime YouTube Views (sum of tracked TZ all-time songs — verified)
  const ytLifetimeRow = db
    .prepare(
      "SELECT SUM(total_streams) as total FROM all_time_entries WHERE platform = 'youtube' AND category = 'songs' AND total_streams > 0"
    )
    .get() as { total: number | null };

  // Latest YouTube Daily Videos views sum
  const ytDailySnap = db
    .prepare(
      "SELECT id, reporting_date FROM youtube_chart_snapshots WHERE source_key = 'youtube_videos_daily_tz' AND is_published = 1 ORDER BY reporting_date DESC LIMIT 1"
    )
    .get() as { id: string; reporting_date: string } | undefined;
  const ytDailyViews = ytDailySnap
    ? (
        db
          .prepare("SELECT SUM(views) as total FROM youtube_chart_entries WHERE snapshot_id = ? AND views > 0")
          .get(ytDailySnap.id) as { total: number | null }
      ).total
    : null;

  // Latest YouTube Weekly Songs views sum
  const ytWeeklySnap = db
    .prepare(
      "SELECT id, reporting_date FROM youtube_chart_snapshots WHERE source_key = 'youtube_songs_weekly_tz' AND is_published = 1 ORDER BY reporting_date DESC LIMIT 1"
    )
    .get() as { id: string; reporting_date: string } | undefined;
  const ytWeeklyViews = ytWeeklySnap
    ? (
        db
          .prepare("SELECT SUM(views) as total FROM youtube_chart_entries WHERE snapshot_id = ? AND views > 0")
          .get(ytWeeklySnap.id) as { total: number | null }
      ).total
    : null;

  // Latest Spotify Daily Songs streams sum (stored in total_points on spotify_songs daily)
  const spDailyPeriod = db
    .prepare(
      "SELECT tracking_week FROM chart_entries WHERE chart_slug = 'spotify_songs' AND period_type = 'daily' AND scope = 'tanzanian' ORDER BY tracking_week DESC LIMIT 1"
    )
    .get() as { tracking_week: string } | undefined;
  const spDailyStreams = spDailyPeriod
    ? (
        db
          .prepare(
            "SELECT SUM(total_points) as total FROM chart_entries WHERE chart_slug = 'spotify_songs' AND period_type = 'daily' AND scope = 'tanzanian' AND tracking_week = ? AND total_points > 0"
          )
          .get(spDailyPeriod.tracking_week) as { total: number | null }
      ).total
    : null;

  const latestSync = db
    .prepare("SELECT started_at, finished_at, status FROM sync_runs ORDER BY id DESC LIMIT 1")
    .get() as { started_at: string; finished_at: string | null; status: string } | undefined;

  // Historical trend from YouTube Daily snapshots
  const trendSnaps = db
    .prepare(
      `SELECT s.reporting_date, SUM(e.views) as total_views
       FROM youtube_chart_snapshots s
       INNER JOIN youtube_chart_entries e ON e.snapshot_id = s.id
       WHERE s.source_key = 'youtube_videos_daily_tz' AND e.views > 0
       GROUP BY s.reporting_date
       ORDER BY s.reporting_date ASC
       LIMIT 14`
    )
    .all() as Array<{ reporting_date: string; total_views: number }>;

  const trendPoints = trendSnaps.map((t) => ({
    label: t.reporting_date,
    value: t.total_views,
    unit: "views",
  }));

  // Top daily movers (from Spotify daily songs + YouTube daily videos)
  const topDailyMovers: OverviewMetrics["topDailyMovers"] = [];
  if (ytDailySnap) {
    const ytTop = db
      .prepare(
        `SELECT rank, previous_rank, title, artist, views
         FROM youtube_chart_entries
         WHERE snapshot_id = ?
         ORDER BY rank ASC LIMIT 5`
      )
      .all(ytDailySnap.id) as Array<{
      rank: number;
      previous_rank: number | null;
      title: string;
      artist: string;
      views: number | null;
    }>;
    for (const r of ytTop) {
      topDailyMovers.push({
        rank: r.rank,
        title: r.title,
        artist: r.artist,
        dsp: "YouTube",
        metricValue: r.views,
        metricUnit: "views",
        movementType:
          r.previous_rank === null
            ? "new"
            : r.rank < r.previous_rank
            ? "up"
            : r.rank > r.previous_rank
            ? "down"
            : "same",
      });
    }
  }
  if (spDailyPeriod) {
    const spTop = db
      .prepare(
        `SELECT rank, display_title, display_artist, total_points, movement_type
         FROM chart_entries
         WHERE chart_slug = 'spotify_songs' AND period_type = 'daily' AND scope = 'tanzanian' AND tracking_week = ?
         ORDER BY rank ASC LIMIT 5`
      )
      .all(spDailyPeriod.tracking_week) as Array<{
      rank: number;
      display_title: string;
      display_artist: string;
      total_points: number | null;
      movement_type: string;
    }>;
    for (const r of spTop) {
      topDailyMovers.push({
        rank: r.rank,
        title: r.display_title,
        artist: r.display_artist,
        dsp: "Spotify",
        metricValue: r.total_points && r.total_points > 0 ? r.total_points : null,
        metricUnit: "streams",
        movementType: r.movement_type || "same",
      });
    }
  }

  // Recent Activity feed (real sync_runs, youtube_import_logs, content_items)
  const recentActivity: OverviewMetrics["recentActivity"] = [];
  const syncRows = db
    .prepare("SELECT id, started_at, status, items_ingested, notes FROM sync_runs ORDER BY id DESC LIMIT 6")
    .all() as Array<{
    id: number;
    started_at: string;
    status: string;
    items_ingested: number;
    notes: string | null;
  }>;
  for (const r of syncRows) {
    recentActivity.push({
      id: `sync-${r.id}`,
      timestamp: r.started_at,
      type: "ingestion",
      title: `Automated DSP sync ${r.status}`,
      detail: `${r.items_ingested} items processed${r.notes ? ` · ${r.notes}` : ""}`,
      status: r.status,
    });
  }
  const ytLogs = db
    .prepare(
      "SELECT id, source_key, status, entries_imported, created_at FROM youtube_import_logs ORDER BY id DESC LIMIT 5"
    )
    .all() as Array<{
    id: number;
    source_key: string;
    status: string;
    entries_imported: number;
    created_at: string;
  }>;
  for (const r of ytLogs) {
    recentActivity.push({
      id: `yt-${r.id}`,
      timestamp: r.created_at,
      type: "chart",
      title: `YouTube snapshot (${r.source_key})`,
      detail: `${r.entries_imported} entries imported`,
      status: r.status,
    });
  }
  const contentLogs = db
    .prepare("SELECT id, headline, status, updated_at FROM content_items ORDER BY updated_at DESC LIMIT 4")
    .all() as Array<{ id: string; headline: string; status: string; updated_at: string }>;
  for (const r of contentLogs) {
    recentActivity.push({
      id: `cnt-${r.id}`,
      timestamp: r.updated_at,
      type: "content",
      title: `Content: ${r.headline.slice(0, 56)}`,
      detail: `Status: ${r.status}`,
      status: r.status,
    });
  }
  recentActivity.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));

  return {
    trackedLifetimeSpotifyStreams: spLifetimeRow.total && spLifetimeRow.total > 0 ? spLifetimeRow.total : null,
    trackedLifetimeYoutubeViews: ytLifetimeRow.total && ytLifetimeRow.total > 0 ? ytLifetimeRow.total : null,
    trackedSongs: songsCount,
    trackedArtists: artistsCount,
    trackedAlbums: albumsCount,
    monitoredDsps,
    pendingMappings,
    unverifiedArtists,
    latestYoutubeDailyViews: ytDailyViews && ytDailyViews > 0 ? ytDailyViews : null,
    latestYoutubeWeeklyViews: ytWeeklyViews && ytWeeklyViews > 0 ? ytWeeklyViews : null,
    latestSpotifyDailyStreams: spDailyStreams && spDailyStreams > 0 ? spDailyStreams : null,
    latestSyncAt: latestSync?.finished_at || latestSync?.started_at || null,
    latestSyncStatus: latestSync?.status || null,
    trendPoints,
    topDailyMovers,
    recentActivity: recentActivity.slice(0, 15),
  };
}

export function getAvailablePerformanceDates(opts: {
  period: "daily" | "weekly" | "monthly" | "lifetime";
  entityType: "song" | "album" | "artist";
  dsp: string;
}): string[] {
  const db = getDb();

  if (opts.period === "lifetime") {
    const category =
      opts.entityType === "artist" ? "artists" : opts.entityType === "album" ? "albums" : "songs";
    let platformFilter: string;
    if (opts.dsp === "all") {
      const hasAllDsp = (
        db
          .prepare("SELECT COUNT(*) AS c FROM all_time_entries WHERE category = ? AND platform = 'all_dsp'")
          .get(category) as { c: number }
      ).c > 0;
      platformFilter = hasAllDsp ? "('all_dsp')" : "('spotify', 'audiomack')";
    } else {
      platformFilter = `('${opts.dsp.replace(/[^a-z_]/g, "")}')`;
    }
    const rows = db
      .prepare(
        `SELECT DISTINCT snapshot_date
         FROM all_time_entries
         WHERE category = ? AND platform IN ${platformFilter} AND snapshot_date IS NOT NULL
         ORDER BY snapshot_date DESC`
      )
      .all(category) as Array<{ snapshot_date: string }>;
    return rows.map((r) => r.snapshot_date).filter(Boolean);
  }

  const slugSuffix =
    opts.entityType === "artist" ? "artists" : opts.entityType === "album" ? "albums" : "songs";
  const dspPrefix = opts.dsp === "all" ? "all_dsp" : opts.dsp;
  const chartSlug = `${dspPrefix}_${slugSuffix}`;

  const rows = db
    .prepare(
      `SELECT DISTINCT tracking_week
       FROM chart_entries
       WHERE chart_slug = ? AND period_type = ? AND scope = 'tanzanian' AND tracking_week IS NOT NULL
       ORDER BY tracking_week DESC`
    )
    .all(chartSlug, opts.period) as Array<{ tracking_week: string }>;
  return rows.map((r) => r.tracking_week).filter(Boolean);
}

export function getPerformanceRankings(opts: {
  period: "daily" | "weekly" | "monthly" | "lifetime";
  entityType: "song" | "album" | "artist";
  dsp: string;
  search?: string;
  snapshotDate?: string;
}): PerformanceRow[] {
  const db = getDb();
  const q = (opts.search || "").trim().toLowerCase();
  const requestedDate = (opts.snapshotDate || "").trim();
  const rows: PerformanceRow[] = [];

  if (opts.period === "lifetime") {
    const category =
      opts.entityType === "artist" ? "artists" : opts.entityType === "album" ? "albums" : "songs";
    let platformFilter: string;
    if (opts.dsp === "all") {
      const hasAllDsp = (
        db
          .prepare("SELECT COUNT(*) AS c FROM all_time_entries WHERE category = ? AND platform = 'all_dsp'")
          .get(category) as { c: number }
      ).c > 0;
      platformFilter = hasAllDsp ? "('all_dsp')" : "('spotify', 'audiomack')";
    } else {
      platformFilter = `('${opts.dsp.replace(/[^a-z_]/g, "")}')`;
    }

    const querySql =
      requestedDate && requestedDate !== "latest"
        ? `SELECT id, platform, category, snapshot_date, rank, previous_rank, peak_rank,
                  title, artist, artwork_url, total_streams
           FROM all_time_entries
           WHERE category = ? AND platform IN ${platformFilter} AND snapshot_date = ?
           ORDER BY total_streams DESC
           LIMIT 200`
        : `SELECT a.id, a.platform, a.category, a.snapshot_date, a.rank, a.previous_rank, a.peak_rank,
                  a.title, a.artist, a.artwork_url, a.total_streams
           FROM all_time_entries a
           INNER JOIN (
             SELECT platform, MAX(snapshot_date) AS max_date
             FROM all_time_entries
             WHERE category = ? AND platform IN ${platformFilter}
             GROUP BY platform
           ) latest ON latest.platform = a.platform AND latest.max_date = a.snapshot_date
           WHERE a.category = ? AND a.platform IN ${platformFilter}
           ORDER BY a.total_streams DESC
           LIMIT 200`;

    const dbRows = (
      requestedDate && requestedDate !== "latest"
        ? db.prepare(querySql).all(category, requestedDate)
        : db.prepare(querySql).all(category, category)
    ) as Array<{
      id: number;
      platform: string;
      snapshot_date: string;
      rank: number;
      previous_rank: number | null;
      peak_rank: number;
      title: string;
      artist: string;
      artwork_url: string | null;
      total_streams: number | null;
    }>;

    const seenKeys = new Set<string>();
    const dedupedRows = dbRows.filter((r) => {
      const key = normalizeEntityKey(r.title, r.artist);
      if (seenKeys.has(key)) return false;
      seenKeys.add(key);
      return true;
    });

    dedupedRows.forEach((r, idx) => {
      const unit = r.platform === "youtube" || r.platform === "all_dsp" ? "views" : "streams";
      rows.push({
        id: `at-${r.id}`,
        rank: opts.dsp === "all" ? idx + 1 : r.rank,
        title: r.title,
        artist: r.artist,
        entityType: opts.entityType,
        dsp: r.platform === "all_dsp" ? "all_dsp" : r.platform,
        periodType: "lifetime",
        metricValue: r.total_streams && r.total_streams > 0 ? r.total_streams : null,
        metricUnit: unit,
        previousRank: r.previous_rank,
        peakRank: r.peak_rank,
        weeksOnChart: null,
        movementType:
          r.previous_rank === null
            ? "same"
            : r.rank < r.previous_rank
            ? "up"
            : r.rank > r.previous_rank
            ? "down"
            : "same",
        verificationStatus: r.total_streams && r.total_streams > 0 ? "verified" : "unavailable",
        snapshotDate: r.snapshot_date,
        artworkUrl: r.artwork_url,
      });
    });
  } else {
    const slugSuffix =
      opts.entityType === "artist" ? "artists" : opts.entityType === "album" ? "albums" : "songs";
    const dspPrefix = opts.dsp === "all" ? "all_dsp" : opts.dsp;
    const chartSlug = `${dspPrefix}_${slugSuffix}`;

    const targetPeriod =
      requestedDate && requestedDate !== "latest"
        ? (db
            .prepare(
              "SELECT tracking_week FROM chart_entries WHERE chart_slug = ? AND period_type = ? AND scope = 'tanzanian' AND tracking_week = ? LIMIT 1"
            )
            .get(chartSlug, opts.period, requestedDate) as { tracking_week: string } | undefined)
        : (db
            .prepare(
              "SELECT tracking_week FROM chart_entries WHERE chart_slug = ? AND period_type = ? AND scope = 'tanzanian' ORDER BY tracking_week DESC LIMIT 1"
            )
            .get(chartSlug, opts.period) as { tracking_week: string } | undefined);

    if (targetPeriod) {
      const dbRows = db
        .prepare(
          `SELECT id, rank, last_week_rank, peak_rank, weeks_on_chart, movement_type,
                  display_title, display_artist, artwork_url, total_points, dsp_breakdown_json
           FROM chart_entries
           WHERE chart_slug = ? AND period_type = ? AND scope = 'tanzanian' AND tracking_week = ?
           ORDER BY rank ASC
           LIMIT 100`
        )
        .all(chartSlug, opts.period, targetPeriod.tracking_week) as Array<{
        id: number;
        rank: number;
        last_week_rank: number | null;
        peak_rank: number;
        weeks_on_chart: number;
        movement_type: string;
        display_title: string;
        display_artist: string;
        artwork_url: string | null;
        total_points: number | null;
        dsp_breakdown_json: string;
      }>;

      for (const r of dbRows) {
        const b = safeJsonParse<Record<string, Record<string, number>>>(r.dsp_breakdown_json, {});
        let metricValue: number | null = null;
        let metricUnit = "pts (index)";
        let status: VerificationStatus = "verified";

        if (dspPrefix === "spotify") {
          const sp = b.spotify;
          if (opts.entityType === "artist") {
            metricValue = sp?.monthlyListeners ?? (r.total_points && r.total_points > 0 ? r.total_points : null);
            metricUnit = "monthly listeners";
          } else {
            metricValue = sp?.dailyStreams ?? sp?.streams ?? (r.total_points && r.total_points > 0 ? r.total_points : null);
            metricUnit = opts.period === "daily" ? "daily streams" : "streams";
          }
        } else if (dspPrefix === "youtube") {
          const yt = b.youtube;
          metricValue = yt?.streams ?? null;
          metricUnit = "views";
          if (metricValue === null) status = "unavailable";
        } else if (dspPrefix === "boomplay") {
          const bp = b.boomplay;
          metricValue = bp?.streams && bp.streams > 0 ? bp.streams : null;
          metricUnit = "plays";
          status = metricValue !== null ? "verified" : "unavailable";
        } else if (dspPrefix === "apple_music" || dspPrefix === "audiomack" || dspPrefix === "shazam") {
          metricValue = null;
          metricUnit = "rank only";
          status = "unavailable";
        } else {
          metricValue = r.total_points && r.total_points > 0 ? Math.round(r.total_points * 10) / 10 : null;
          metricUnit = "index pts";
        }

        rows.push({
          id: `ce-${r.id}`,
          rank: r.rank,
          title: r.display_title,
          artist: r.display_artist,
          entityType: opts.entityType,
          dsp: dspPrefix,
          periodType: opts.period,
          metricValue,
          metricUnit,
          previousRank: r.last_week_rank,
          peakRank: r.peak_rank,
          weeksOnChart: r.weeks_on_chart,
          movementType: r.movement_type,
          verificationStatus: status,
          snapshotDate: targetPeriod.tracking_week,
          artworkUrl: r.artwork_url,
        });
      }
    }
  }

  if (!q) return rows;
  return rows.filter(
    (r) =>
      r.title.toLowerCase().includes(q) ||
      r.artist.toLowerCase().includes(q) ||
      r.dsp.toLowerCase().includes(q)
  );
}

export function getDspIntelligence(dspSlug: string, snapshotDate?: string) {
  const db = getDb();
  const integration = db
    .prepare("SELECT * FROM dsp_integrations WHERE dsp_slug = ?")
    .get(dspSlug) as Record<string, unknown> | undefined;

  const songDates = getAvailablePerformanceDates({ period: "weekly", entityType: "song", dsp: dspSlug });
  const artistDates = getAvailablePerformanceDates({ period: "weekly", entityType: "artist", dsp: dspSlug });
  const albumDates = getAvailablePerformanceDates({ period: "weekly", entityType: "album", dsp: dspSlug });
  const lifetimeDates = getAvailablePerformanceDates({ period: "lifetime", entityType: "song", dsp: dspSlug });

  return {
    dspSlug,
    integration: integration
      ? {
          name: String(integration.name),
          status: String(integration.status),
          updateFrequency: String(integration.update_frequency || ""),
          platformWeight: Number(integration.platform_weight || 0),
          includeInAggregate: Number(integration.include_in_aggregate || 0) === 1,
          availableMetrics: safeJsonParse<string[]>(integration.available_metrics_json, []),
          unavailableNote: String(integration.unavailable_metrics_note || ""),
          lastSyncAt: integration.last_sync_at ? String(integration.last_sync_at) : null,
        }
      : null,
    availableDates: {
      songs: songDates,
      artists: artistDates,
      albums: albumDates,
      lifetime: lifetimeDates,
    },
    songs: getPerformanceRankings({ period: "weekly", entityType: "song", dsp: dspSlug, snapshotDate }),
    artists: getPerformanceRankings({ period: "weekly", entityType: "artist", dsp: dspSlug, snapshotDate }),
    albums: getPerformanceRankings({ period: "weekly", entityType: "album", dsp: dspSlug, snapshotDate }),
    lifetimeSongs: getPerformanceRankings({ period: "lifetime", entityType: "song", dsp: dspSlug, snapshotDate }),
    lifetimeArtists: getPerformanceRankings({ period: "lifetime", entityType: "artist", dsp: dspSlug, snapshotDate }),
  };
}

export function compareEntityAcrossDsps(query: string) {
  const db = getDb();
  const q = `%${query.trim().toLowerCase()}%`;
  if (!query.trim()) return [];

  const matches: Array<{
    dsp: string;
    chart: string;
    entity: string;
    artist: string;
    rank: number | null;
    metricValue: number | null;
    metricUnit: string;
    period: string;
  }> = [];

  const chartRows = db
    .prepare(
      `SELECT chart_slug, period_type, tracking_week, rank, display_title, display_artist, total_points
       FROM chart_entries
       WHERE scope = 'tanzanian' AND (LOWER(display_title) LIKE ? OR LOWER(display_artist) LIKE ?)
       ORDER BY tracking_week DESC, rank ASC
       LIMIT 40`
    )
    .all(q, q) as Array<{
    chart_slug: string;
    period_type: string;
    tracking_week: string;
    rank: number;
    display_title: string;
    display_artist: string;
    total_points: number | null;
  }>;

  const seen = new Set<string>();
  for (const r of chartRows) {
    const key = `${r.chart_slug}::${r.period_type}::${r.display_title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const dsp = r.chart_slug.startsWith("spotify")
      ? "Spotify"
      : r.chart_slug.startsWith("apple_music")
      ? "Apple Music"
      : r.chart_slug.startsWith("youtube")
      ? "YouTube"
      : r.chart_slug.startsWith("audiomack")
      ? "Audiomack"
      : "Flagship";
    matches.push({
      dsp,
      chart: r.chart_slug,
      entity: r.display_title,
      artist: r.display_artist,
      rank: r.rank,
      metricValue:
        dsp === "Spotify" || dsp === "Flagship"
          ? r.total_points && r.total_points > 0
            ? r.total_points
            : null
          : null,
      metricUnit:
        dsp === "Spotify"
          ? r.chart_slug.includes("artists")
            ? "monthly listeners"
            : "streams"
          : dsp === "Flagship"
          ? "index pts"
          : "rank only",
      period: `${r.period_type} (${r.tracking_week})`,
    });
  }

  const allTimeRows = db
    .prepare(
      `SELECT platform, category, rank, title, artist, total_streams, snapshot_date
       FROM all_time_entries
       WHERE LOWER(title) LIKE ? OR LOWER(artist) LIKE ?
       ORDER BY snapshot_date DESC, total_streams DESC
       LIMIT 60`
    )
    .all(q, q) as Array<{
    platform: string;
    category: string;
    rank: number;
    title: string;
    artist: string;
    total_streams: number | null;
    snapshot_date: string;
  }>;

  const seenAllTime = new Set<string>();
  for (const r of allTimeRows) {
    if (r.platform === "all_dsp") continue; // Skip mirror of YouTube in per-DSP comparison
    const atKey = `${r.platform}::${r.category}::${normalizeEntityKey(r.title, r.artist)}`;
    if (seenAllTime.has(atKey)) continue;
    seenAllTime.add(atKey);
    matches.push({
      dsp:
        r.platform === "spotify"
          ? "Spotify"
          : r.platform === "youtube"
          ? "YouTube"
          : r.platform === "audiomack"
          ? "Audiomack"
          : r.platform,
      chart: `all_time_${r.category}`,
      entity: r.title,
      artist: r.artist,
      rank: r.rank,
      metricValue: r.total_streams,
      metricUnit: r.platform === "youtube" ? "lifetime views" : "lifetime streams",
      period: `All-Time (${r.snapshot_date})`,
    });
  }

  return matches;
}

export function getFlagshipAnalytics(
  category: "songs" | "artists" | "albums",
  requestedWeek?: string
) {
  const db = getDb();
  const slug = `all_dsp_${category}`;
  const availableWeeks = (
    db
      .prepare(
        "SELECT DISTINCT tracking_week FROM chart_entries WHERE chart_slug = ? AND period_type = 'weekly' AND scope = 'tanzanian' AND tracking_week IS NOT NULL ORDER BY tracking_week DESC"
      )
      .all(slug) as Array<{ tracking_week: string }>
  )
    .map((r) => r.tracking_week)
    .filter(Boolean);

  const selectedWeek =
    requestedWeek && availableWeeks.includes(requestedWeek)
      ? requestedWeek
      : availableWeeks[0] || null;

  if (!selectedWeek) {
    return {
      trackingWeek: null,
      availableWeeks: [] as string[],
      entries: [],
      climbers: [],
      fallers: [],
      newEntries: [],
      longestCharting: [],
    };
  }

  const rows = db
    .prepare(
      `SELECT id, rank, last_week_rank, peak_rank, weeks_on_chart, movement_type, movement_delta,
              display_title, display_artist, artwork_url, dsp_count, total_points, dsp_breakdown_json
       FROM chart_entries
       WHERE chart_slug = ? AND period_type = 'weekly' AND scope = 'tanzanian' AND tracking_week = ?
       ORDER BY rank ASC
       LIMIT 100`
    )
    .all(slug, selectedWeek) as Array<{
    id: number;
    rank: number;
    last_week_rank: number | null;
    peak_rank: number;
    weeks_on_chart: number;
    movement_type: string;
    movement_delta: number | null;
    display_title: string;
    display_artist: string;
    artwork_url: string | null;
    dsp_count: number;
    total_points: number;
    dsp_breakdown_json: string;
  }>;

  const entries = rows.map((r) => ({
    id: r.id,
    rank: r.rank,
    previousRank: r.last_week_rank,
    peakRank: r.peak_rank,
    weeksOnChart: r.weeks_on_chart,
    movementType: r.movement_type,
    movementDelta: r.movement_delta,
    title: r.display_title,
    artist: r.display_artist,
    artworkUrl: r.artwork_url,
    dspCount: r.dsp_count,
    totalPoints: Math.round(r.total_points * 10) / 10,
    breakdown: safeJsonParse<Record<string, unknown>>(r.dsp_breakdown_json, {}),
  }));

  return {
    trackingWeek: selectedWeek,
    availableWeeks,
    entries,
    climbers: [...entries]
      .filter((e) => e.movementType === "up" && (e.movementDelta || 0) > 0)
      .sort((a, b) => (b.movementDelta || 0) - (a.movementDelta || 0))
      .slice(0, 10),
    fallers: [...entries]
      .filter((e) => e.movementType === "down" && (e.movementDelta || 0) > 0)
      .sort((a, b) => (b.movementDelta || 0) - (a.movementDelta || 0))
      .slice(0, 10),
    newEntries: entries.filter((e) => e.movementType === "new"),
    longestCharting: [...entries].sort((a, b) => b.weeksOnChart - a.weeksOnChart).slice(0, 10),
  };
}

export function getChartRecords() {
  const db = getDb();

  const rawLongest = db
    .prepare(
      `SELECT display_title as title, display_artist as artist, MAX(weeks_on_chart) as value, MIN(peak_rank) as peak_rank, chart_slug
       FROM chart_entries
       WHERE entity_type = 'song' AND scope = 'tanzanian'
       GROUP BY display_title, display_artist
       ORDER BY value DESC
       LIMIT 100`
    )
    .all() as Array<{ title: string; artist: string; value: number; peak_rank: number; chart_slug: string }>;

  const longestMap = new Map<string, (typeof rawLongest)[number]>();
  for (const r of rawLongest) {
    const k = normalizeEntityKey(r.title, r.artist);
    const existing = longestMap.get(k);
    if (!existing) {
      longestMap.set(k, r);
    } else if (r.value > existing.value || (r.value === existing.value && r.peak_rank < existing.peak_rank)) {
      longestMap.set(k, { ...r, peak_rank: Math.min(r.peak_rank, existing.peak_rank) });
    } else {
      existing.peak_rank = Math.min(existing.peak_rank, r.peak_rank);
    }
  }
  const longestChartingSongs = [...longestMap.values()]
    .sort((a, b) => b.value - a.value || a.peak_rank - b.peak_rank)
    .slice(0, 20);

  const rawNo1 = db
    .prepare(
      `SELECT display_title as title, display_artist as artist, tracking_week, chart_slug
       FROM chart_entries
       WHERE rank = 1 AND scope = 'tanzanian'
       ORDER BY tracking_week DESC`
    )
    .all() as Array<{ title: string; artist: string; tracking_week: string; chart_slug: string }>;

  const no1Map = new Map<string, { title: string; artist: string; chart_slug: string; weeks: Set<string> }>();
  for (const r of rawNo1) {
    const k = `${r.chart_slug}::${normalizeEntityKey(r.title, r.artist)}`;
    const existing = no1Map.get(k);
    if (!existing) {
      no1Map.set(k, { title: r.title, artist: r.artist, chart_slug: r.chart_slug, weeks: new Set([r.tracking_week]) });
    } else {
      existing.weeks.add(r.tracking_week);
    }
  }
  const mostNumberOnes = [...no1Map.values()]
    .map((x) => ({ title: x.title, artist: x.artist, value: x.weeks.size, chart_slug: x.chart_slug }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 20);

  const rawAllTime = db
    .prepare(
      `SELECT a.title, a.artist, a.platform, a.total_streams, a.snapshot_date
       FROM all_time_entries a
       INNER JOIN (
         SELECT platform, MAX(snapshot_date) AS max_date
         FROM all_time_entries
         WHERE category = 'songs' AND platform IN ('all_dsp', 'spotify', 'audiomack')
         GROUP BY platform
       ) latest ON latest.platform = a.platform AND latest.max_date = a.snapshot_date
       WHERE a.category = 'songs' AND a.platform IN ('all_dsp', 'spotify', 'audiomack') AND a.total_streams > 0
       ORDER BY a.total_streams DESC
       LIMIT 100`
    )
    .all() as Array<{
    title: string;
    artist: string;
    platform: string;
    total_streams: number;
    snapshot_date: string;
  }>;

  const seenAllTimeSongs = new Set<string>();
  const allTimeTopSongs: typeof rawAllTime = [];
  for (const r of rawAllTime) {
    const k = normalizeEntityKey(r.title, r.artist);
    if (seenAllTimeSongs.has(k)) continue;
    seenAllTimeSongs.add(k);
    allTimeTopSongs.push(r);
    if (allTimeTopSongs.length >= 20) break;
  }

  return { longestChartingSongs, mostNumberOnes, allTimeTopSongs };
}

export interface YouTubeAlbumBreakdownRow {
  id: string;
  rank: number;
  title: string;
  artist: string;
  totalViews: number;
  videoCount: number;
  trackCount: number;
  officialVideoViews: number;
  officialAudioViews: number;
  lyricVideoViews: number;
  visualizerViews: number;
  snapshotDate: string;
}

export function getYouTubeAlbumsBreakdown(): YouTubeAlbumBreakdownRow[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT
         al.id AS album_id,
         al.title,
         al.artist_credit AS artist_name,
         SUM(yv.latest_views) AS total_views,
         COUNT(DISTINCT yv.video_id) AS video_count,
         (SELECT COUNT(*) FROM album_tracks at WHERE at.album_id = al.id) AS track_count,
         SUM(CASE WHEN yv.video_type = 'official_video' THEN yv.latest_views ELSE 0 END) AS official_video_views,
         SUM(CASE WHEN yv.video_type = 'official_audio' THEN yv.latest_views ELSE 0 END) AS official_audio_views,
         SUM(CASE WHEN yv.video_type = 'lyric_video' THEN yv.latest_views ELSE 0 END) AS lyric_video_views,
         SUM(CASE WHEN yv.video_type = 'visualizer' THEN yv.latest_views ELSE 0 END) AS visualizer_views,
         MAX(substr(yv.last_checked_at, 1, 10)) AS snapshot_date
       FROM albums al
       INNER JOIN youtube_album_videos yv ON yv.album_id = al.id
       WHERE al.is_tanzanian = 1 AND yv.latest_views > 0
       GROUP BY al.id
       ORDER BY total_views DESC
       LIMIT 100`
    )
    .all() as Array<{
    album_id: string;
    title: string;
    artist_name: string;
    total_views: number;
    video_count: number;
    track_count: number;
    official_video_views: number;
    official_audio_views: number;
    lyric_video_views: number;
    visualizer_views: number;
    snapshot_date: string;
  }>;

  return rows.map((r, idx) => ({
    id: r.album_id,
    rank: idx + 1,
    title: r.title,
    artist: r.artist_name,
    totalViews: r.total_views,
    videoCount: r.video_count,
    trackCount: r.track_count,
    officialVideoViews: r.official_video_views,
    officialAudioViews: r.official_audio_views,
    lyricVideoViews: r.lyric_video_views,
    visualizerViews: r.visualizer_views,
    snapshotDate: r.snapshot_date || "",
  }));
}

export function getContentDiscoveries(): ContentDiscovery[] {
  const db = getDb();
  const discoveries: ContentDiscovery[] = [];
  const nowIso = new Date().toISOString();

  // 1. Daily #1 YouTube Music Video
  const ytDaily = db
    .prepare(
      `SELECT s.reporting_date, s.imported_at, e.rank, e.previous_rank, e.peak_rank, e.periods_on_chart,
              e.title, e.artist, e.views, e.thumbnail_url
       FROM youtube_chart_snapshots s
       INNER JOIN youtube_chart_entries e ON e.snapshot_id = s.id
       WHERE s.source_key = 'youtube_videos_daily_tz' AND s.is_published = 1 AND e.rank = 1
       ORDER BY s.reporting_date DESC LIMIT 1`
    )
    .get() as
    | {
        reporting_date: string;
        imported_at: string;
        rank: number;
        previous_rank: number | null;
        peak_rank: number | null;
        periods_on_chart: number | null;
        title: string;
        artist: string;
        views: number | null;
        thumbnail_url: string | null;
      }
    | undefined;

  if (ytDaily && ytDaily.views) {
    discoveries.push({
      discoveryKey: `yt-daily-no1-${ytDaily.reporting_date}-${ytDaily.title}`,
      category: "daily",
      headline: `${ytDaily.title} leads YouTube Tanzania Daily Videos`,
      supportingStat: `${formatCompact(ytDaily.views)} verified daily views`,
      entityTitle: ytDaily.title,
      entityArtist: ytDaily.artist,
      dsp: "YouTube",
      chartName: "YouTube Top Music Videos — Daily",
      measurementPeriod: ytDaily.reporting_date,
      dataTimestamp: ytDaily.imported_at || nowIso,
      sourceLabel: "YouTube Charts Tanzania (Verified Snapshot)",
      verificationStatus: "verified",
      editorialAngle: "Highlight #1 daily video dominance in Tanzania.",
      targetUrl: "/charts/youtube/videos-daily",
      artworkUrl: ytDaily.thumbnail_url,
      rank: 1,
      peakRank: ytDaily.peak_rank ?? 1,
      weeksOnChart: ytDaily.periods_on_chart ?? 1,
    });
  }

  // 2. Weekly Flagship #1 Song
  const flagship = getFlagshipAnalytics("songs");
  if (flagship.entries[0]) {
    const top = flagship.entries[0];
    discoveries.push({
      discoveryKey: `flagship-song-no1-${flagship.trackingWeek}-${top.title}`,
      category: "weekly",
      headline: `${top.title} by ${top.artist} is #1 in Tanzania`,
      supportingStat: `#1 on Bongo Top 50 Songs across ${top.dspCount} platforms`,
      entityTitle: top.title,
      entityArtist: top.artist,
      dsp: "Flagship All-DSP",
      chartName: "Official Bongo Top 50 Songs",
      measurementPeriod: `Week ending ${flagship.trackingWeek}`,
      dataTimestamp: nowIso,
      sourceLabel: "Bongo Charts Cross-Platform Aggregate",
      verificationStatus: "verified",
      editorialAngle: "Weekly #1 crown announcement graphic.",
      targetUrl: "/charts/all-dsp/songs?period=weekly",
      artworkUrl: top.artworkUrl,
      rank: 1,
      peakRank: top.peakRank,
      weeksOnChart: top.weeksOnChart,
    });
  }

  // 3. Biggest Weekly Climber
  if (flagship.climbers[0]) {
    const c = flagship.climbers[0];
    discoveries.push({
      discoveryKey: `flagship-climber-${flagship.trackingWeek}-${c.title}`,
      category: "weekly",
      headline: `${c.title} surges to #${c.rank} on Bongo Top 50`,
      supportingStat: `Up ${c.movementDelta} spots from #${c.previousRank} to #${c.rank}`,
      entityTitle: c.title,
      entityArtist: c.artist,
      dsp: "Flagship All-DSP",
      chartName: "Official Bongo Top 50 Songs",
      measurementPeriod: `Week ending ${flagship.trackingWeek}`,
      dataTimestamp: nowIso,
      sourceLabel: "Bongo Charts Weekly Movement Tracker",
      verificationStatus: "verified",
      editorialAngle: "Spotlight the biggest momentum jump of the week.",
      targetUrl: "/charts/all-dsp/songs?period=weekly",
      artworkUrl: c.artworkUrl,
      rank: c.rank,
      peakRank: c.peakRank,
      weeksOnChart: c.weeksOnChart,
    });
  }

  // 4. Highest New Entry
  if (flagship.newEntries[0]) {
    const n = flagship.newEntries[0];
    discoveries.push({
      discoveryKey: `flagship-new-${flagship.trackingWeek}-${n.title}`,
      category: "daily",
      headline: `Highest Debut: ${n.title} enters at #${n.rank}`,
      supportingStat: `New entry by ${n.artist} on Bongo Top 50 Songs`,
      entityTitle: n.title,
      entityArtist: n.artist,
      dsp: "Flagship All-DSP",
      chartName: "Official Bongo Top 50 Songs",
      measurementPeriod: `Week ending ${flagship.trackingWeek}`,
      dataTimestamp: nowIso,
      sourceLabel: "Bongo Charts Official Debut Tracker",
      verificationStatus: "verified",
      editorialAngle: "Hot debut announcement card for new release buzz.",
      targetUrl: "/charts/all-dsp/songs?period=weekly",
      artworkUrl: n.artworkUrl,
      rank: n.rank,
      peakRank: n.peakRank,
      weeksOnChart: 1,
    });
  }

  // 5. Spotify All-Time Milestones (Top 3 Songs & Top 3 Artists)
  const spSongs = db
    .prepare(
      `SELECT rank, title, artist, total_streams, snapshot_date, artwork_url
       FROM all_time_entries
       WHERE platform = 'spotify' AND category = 'songs'
         AND snapshot_date = (SELECT MAX(snapshot_date) FROM all_time_entries WHERE platform = 'spotify' AND category = 'songs')
       ORDER BY rank ASC LIMIT 3`
    )
    .all() as Array<{
    rank: number;
    title: string;
    artist: string;
    total_streams: number;
    snapshot_date: string;
    artwork_url: string | null;
  }>;
  for (const s of spSongs) {
    discoveries.push({
      discoveryKey: `sp-at-song-${s.rank}-${s.title}`,
      category: "milestone",
      headline: `${s.title} holds #${s.rank} All-Time on Spotify Tanzania`,
      supportingStat: `${formatCompact(s.total_streams)} verified lifetime Spotify streams`,
      entityTitle: s.title,
      entityArtist: s.artist,
      dsp: "Spotify",
      chartName: "Spotify All-Time Most Streamed Songs",
      measurementPeriod: `Lifetime as of ${s.snapshot_date}`,
      dataTimestamp: nowIso,
      sourceLabel: "Spotify Full-Catalog Historical Tracking",
      verificationStatus: "verified",
      editorialAngle: "Exclusive streaming milestone stat card.",
      targetUrl: "/charts/all-time/spotify/songs",
      artworkUrl: s.artwork_url,
      rank: s.rank,
      peakRank: s.rank,
      weeksOnChart: null,
    });
  }

  const spArtists = db
    .prepare(
      `SELECT rank, title, total_streams, snapshot_date, artwork_url
       FROM all_time_entries
       WHERE platform = 'spotify' AND category = 'artists'
         AND snapshot_date = (SELECT MAX(snapshot_date) FROM all_time_entries WHERE platform = 'spotify' AND category = 'artists')
       ORDER BY rank ASC LIMIT 2`
    )
    .all() as Array<{
    rank: number;
    title: string;
    total_streams: number;
    snapshot_date: string;
    artwork_url: string | null;
  }>;
  for (const a of spArtists) {
    discoveries.push({
      discoveryKey: `sp-at-artist-${a.rank}-${a.title}`,
      category: "milestone",
      headline: `${a.title} crosses ${formatCompact(a.total_streams)} Spotify streams`,
      supportingStat: `#${a.rank} most-streamed Tanzanian artist on Spotify (all-time)`,
      entityTitle: a.title,
      entityArtist: a.title,
      dsp: "Spotify",
      chartName: "Spotify All-Time Most Streamed Artists",
      measurementPeriod: `Lifetime as of ${a.snapshot_date}`,
      dataTimestamp: nowIso,
      sourceLabel: "Spotify Lead + Solo + Featured Catalog",
      verificationStatus: "verified",
      editorialAngle: "Artist career milestone graphic for Instagram & X.",
      targetUrl: "/charts/all-time/spotify/artists",
      artworkUrl: a.artwork_url,
      rank: a.rank,
      peakRank: a.rank,
      weeksOnChart: null,
    });
  }

  return discoveries;
}

export function getDataInfrastructureStatus() {
  const db = getDb();

  const sources = db
    .prepare("SELECT * FROM dsp_integrations ORDER BY sort_order ASC")
    .all() as Array<Record<string, unknown>>;

  const ingestionLogs = db
    .prepare(
      "SELECT * FROM ingestion_runs ORDER BY last_attempted_at DESC LIMIT 40"
    )
    .all() as Array<Record<string, unknown>>;

  const legacySyncLogs = db
    .prepare("SELECT * FROM sync_runs ORDER BY id DESC LIMIT 20")
    .all() as Array<Record<string, unknown>>;

  const ytSources = db
    .prepare("SELECT * FROM youtube_chart_sources ORDER BY source_key ASC")
    .all() as Array<Record<string, unknown>>;

  const missingArtworkSongs = (
    db.prepare("SELECT COUNT(*) as c FROM songs WHERE is_tanzanian = 1 AND (artwork_url IS NULL OR artwork_url = '')").get() as {
      c: number;
    }
  ).c;
  const missingArtworkAllTime = (
    db.prepare("SELECT COUNT(*) as c FROM all_time_entries WHERE artwork_url IS NULL OR artwork_url = ''").get() as {
      c: number;
    }
  ).c;
  const pendingMappings = (
    db.prepare("SELECT COUNT(*) as c FROM dsp_mappings WHERE status = 'pending'").get() as { c: number }
  ).c;
  const unverifiedArtists = (
    db.prepare("SELECT COUNT(*) as c FROM artists WHERE is_tanzanian = 1 AND verified_by_admin = 0").get() as {
      c: number;
    }
  ).c;
  const snapshotCount = (
    db.prepare("SELECT COUNT(*) as c FROM performance_snapshots").get() as { c: number }
  ).c;

  const freshnessLabel = (iso: string | null): string => {
    if (!iso) return "Unavailable";
    const diffH = (Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60);
    if (Number.isNaN(diffH)) return "Unknown";
    if (diffH < 24) return `Fresh (${Math.max(1, Math.round(diffH))}h ago)`;
    if (diffH < 72) return `Aging (${Math.round(diffH / 24)}d ago)`;
    return `Stale (${Math.round(diffH / 24)}d ago)`;
  };

  return {
    sources: sources.map((s) => {
      const lastSync = s.last_sync_at ? String(s.last_sync_at) : null;
      return {
        dspSlug: String(s.dsp_slug),
        name: String(s.name),
        status: String(s.status),
        updateFrequency: String(s.update_frequency || ""),
        platformWeight: Number(s.platform_weight || 0),
        includeInAggregate: Number(s.include_in_aggregate || 0) === 1,
        availableMetrics: safeJsonParse<string[]>(s.available_metrics_json, []),
        unavailableNote: String(s.unavailable_metrics_note || ""),
        lastAttemptedAt: lastSync,
        lastSucceededAt: s.status === "operational" ? lastSync : null,
        freshness: freshnessLabel(lastSync),
        errorStatus: s.error_status ? String(s.error_status) : null,
      };
    }),
    youtubeSources: ytSources.map((y) => ({
      sourceKey: String(y.source_key),
      displayName: String(y.display_name),
      period: String(y.period),
      lastSuccessAt: y.last_success_at ? String(y.last_success_at) : null,
      lastFailureAt: y.last_failure_at ? String(y.last_failure_at) : null,
      lastError: y.last_error ? String(y.last_error) : null,
    })),
    ingestionLogs: [
      ...ingestionLogs.map((l) => ({
        id: `ing-${l.id}`,
        sourceKey: String(l.source_key),
        dsp: String(l.dsp),
        triggerType: String(l.trigger_type),
        status: String(l.status),
        itemsCollected: Number(l.items_collected || 0),
        anomaliesDetected: Number(l.anomalies_detected || 0),
        retryCount: Number(l.retry_count || 0),
        lastAttemptedAt: String(l.last_attempted_at),
        lastSucceededAt: l.last_succeeded_at ? String(l.last_succeeded_at) : null,
        errorMessage: l.error_message ? String(l.error_message) : null,
        durationMs: l.duration_ms ? Number(l.duration_ms) : null,
      })),
      ...legacySyncLogs.map((l) => ({
        id: `leg-${l.id}`,
        sourceKey: "core_pipeline",
        dsp: "all_dsp",
        triggerType: "scheduled_cron",
        status: String(l.status),
        itemsCollected: Number(l.items_ingested || 0),
        anomaliesDetected: 0,
        retryCount: 0,
        lastAttemptedAt: String(l.started_at),
        lastSucceededAt: l.finished_at ? String(l.finished_at) : null,
        errorMessage: null,
        durationMs: null,
      })),
    ].sort((a, b) => (a.lastAttemptedAt < b.lastAttemptedAt ? 1 : -1)),
    dataQuality: {
      missingArtworkSongs,
      missingArtworkAllTime,
      pendingMappings,
      unverifiedArtists,
      historicalSnapshotsStored: snapshotCount,
    },
    cronSchedule: "0 21 * * * (Daily at 00:00 EAT)",
  };
}
