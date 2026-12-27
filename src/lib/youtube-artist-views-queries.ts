import { getDb } from "./db";
import { normalizeArtistName } from "./normalize";

export interface YouTubeArtistChannelMetric {
  id: string;
  rank: number;
  artistId: string;
  artistName: string;
  normalizedName: string;
  channelId: string;
  channelTitle: string | null;
  channelUrl: string;
  artworkUrl: string | null;
  snapshotDate: string;
  totalViews: number;
  dailyViews: number | null;
  dailyWindowDays: number | null;
  weeklyViews: number | null;
  weeklyWindowDays: number | null;
  wowChangePct: number | null;
  subscribers: number | null;
  videoCount: number | null;
  tzChartRank: number | null;
}

export interface YouTubeArtistChannelAnalyticsResult {
  snapshotDate: string | null;
  availableDates: string[];
  rows: YouTubeArtistChannelMetric[];
}

export function formatCompactViews(n: number | null | undefined): string | null {
  if (n === null || n === undefined || !Number.isFinite(n)) return null;
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.round(n).toLocaleString("en-US");
}

function daysBetween(olderIso: string, newerIso: string): number {
  const d1 = Date.parse(`${olderIso}T00:00:00Z`);
  const d2 = Date.parse(`${newerIso}T00:00:00Z`);
  if (!Number.isFinite(d1) || !Number.isFinite(d2)) return 0;
  return Math.round((d2 - d1) / 86_400_000);
}

interface RawSnapRow {
  artist_id: string;
  snapshot_date: string;
  channel_id: string;
  channel_title: string | null;
  total_views: number;
  subscribers: number | null;
  video_count: number | null;
  artist_name: string;
  normalized_name: string;
  artwork_url: string | null;
}

function loadTzChartRankMap(): { byNorm: Map<string, number>; byChannelId: Map<string, number> } {
  const db = getDb();
  const byNorm = new Map<string, number>();
  const byChannelId = new Map<string, number>();

  try {
    const latest = db
      .prepare(
        `SELECT id
         FROM youtube_chart_snapshots
         WHERE source_key = 'youtube_artists_weekly_tz' AND is_published = 1
         ORDER BY reporting_date DESC
         LIMIT 1`
      )
      .get() as { id: string } | undefined;

    if (!latest?.id) return { byNorm, byChannelId };

    const rows = db
      .prepare(
        `SELECT rank, artist, channel_id
         FROM youtube_chart_entries
         WHERE snapshot_id = ?
         ORDER BY rank ASC`
      )
      .all(latest.id) as Array<{ rank: number; artist: string; channel_id: string | null }>;

    for (const r of rows) {
      const norm = normalizeArtistName(r.artist);
      if (norm && !byNorm.has(norm)) byNorm.set(norm, r.rank);
      if (r.channel_id && !byChannelId.has(r.channel_id)) {
        byChannelId.set(r.channel_id, r.rank);
      }
    }
  } catch {
    // Table may not exist on fresh DB
  }
  return { byNorm, byChannelId };
}

export function getYouTubeArtistChannelAnalytics(
  requestedDate?: string
): YouTubeArtistChannelAnalyticsResult {
  const db = getDb();

  let availableDates: string[] = [];
  try {
    availableDates = (
      db
        .prepare(
          `SELECT DISTINCT snapshot_date
           FROM youtube_artist_channel_snapshots
           ORDER BY snapshot_date DESC`
        )
        .all() as Array<{ snapshot_date: string }>
    ).map((r) => r.snapshot_date);
  } catch {
    return { snapshotDate: null, availableDates: [], rows: [] };
  }

  if (availableDates.length === 0) {
    return { snapshotDate: null, availableDates: [], rows: [] };
  }

  const targetDate =
    requestedDate && availableDates.includes(requestedDate)
      ? requestedDate
      : availableDates[0];

  const currentRows = db
    .prepare(
      `SELECT
         s.artist_id, s.snapshot_date, s.channel_id, s.channel_title,
         s.total_views, s.subscribers, s.video_count,
         a.name AS artist_name, a.normalized_name, a.image_url AS artwork_url
       FROM youtube_artist_channel_snapshots s
       INNER JOIN artists a ON a.id = s.artist_id
       WHERE s.snapshot_date = ? AND a.is_tanzanian = 1 AND s.total_views > 0`
    )
    .all(targetDate) as unknown as RawSnapRow[];

  if (currentRows.length === 0) {
    return { snapshotDate: targetDate, availableDates, rows: [] };
  }

  const historyRows = db
    .prepare(
      `SELECT artist_id, snapshot_date, total_views
       FROM youtube_artist_channel_snapshots
       WHERE snapshot_date < ?
       ORDER BY artist_id ASC, snapshot_date DESC`
    )
    .all(targetDate) as Array<{
    artist_id: string;
    snapshot_date: string;
    total_views: number;
  }>;

  const historyByArtist = new Map<
    string,
    Array<{ snapshot_date: string; total_views: number }>
  >();
  for (const h of historyRows) {
    const arr = historyByArtist.get(h.artist_id);
    if (arr) arr.push(h);
    else historyByArtist.set(h.artist_id, [h]);
  }

  const { byNorm, byChannelId } = loadTzChartRankMap();

  const metrics: YouTubeArtistChannelMetric[] = currentRows.map((row) => {
    const hist = historyByArtist.get(row.artist_id) || [];

    // 1. Daily baseline: most recent prior snapshot within 1..7 days
    let dailyViews: number | null = null;
    let dailyWindowDays: number | null = null;
    for (const h of hist) {
      const gap = daysBetween(h.snapshot_date, targetDate);
      if (gap < 1) continue;
      if (gap > 7) break;
      if (row.total_views >= h.total_views) {
        dailyViews =
          gap === 1
            ? row.total_views - h.total_views
            : Math.round((row.total_views - h.total_views) / gap);
        dailyWindowDays = gap;
      }
      break;
    }

    // 2. Weekly baseline: prefer exact 7d, else closest within 4..10 days
    let weeklyBaseline: { snapshot_date: string; total_views: number; gap: number } | null =
      null;
    for (const h of hist) {
      const gap = daysBetween(h.snapshot_date, targetDate);
      if (gap < 4) continue;
      if (gap > 10) break;
      if (
        !weeklyBaseline ||
        Math.abs(gap - 7) < Math.abs(weeklyBaseline.gap - 7)
      ) {
        weeklyBaseline = { ...h, gap };
      }
    }

    let weeklyViews: number | null = null;
    let weeklyWindowDays: number | null = null;
    if (weeklyBaseline && row.total_views >= weeklyBaseline.total_views) {
      const delta = row.total_views - weeklyBaseline.total_views;
      weeklyViews =
        weeklyBaseline.gap === 7
          ? delta
          : weeklyBaseline.gap > 7
          ? Math.round((delta / weeklyBaseline.gap) * 7)
          : delta;
      weeklyWindowDays = Math.min(weeklyBaseline.gap, 7);
    }

    // 3. WoW % only when both a ~7d snapshot and a ~14d snapshot (12..16d) exist
    let wowChangePct: number | null = null;
    if (weeklyBaseline && weeklyViews !== null && weeklyWindowDays === 7) {
      let prevWeekBaseline: { total_views: number; gap: number } | null = null;
      for (const h of hist) {
        const gap = daysBetween(h.snapshot_date, targetDate);
        if (gap < 12) continue;
        if (gap > 16) break;
        if (
          !prevWeekBaseline ||
          Math.abs(gap - 14) < Math.abs(prevWeekBaseline.gap - 14)
        ) {
          prevWeekBaseline = { total_views: h.total_views, gap };
        }
      }
      if (prevWeekBaseline && weeklyBaseline.total_views >= prevWeekBaseline.total_views) {
        const prevDelta = weeklyBaseline.total_views - prevWeekBaseline.total_views;
        if (prevDelta > 0) {
          wowChangePct = Number((((weeklyViews - prevDelta) / prevDelta) * 100).toFixed(1));
        }
      }
    }

    const tzChartRank =
      byChannelId.get(row.channel_id) ?? byNorm.get(row.normalized_name) ?? null;

    return {
      id: row.artist_id,
      rank: 0,
      artistId: row.artist_id,
      artistName: row.artist_name,
      normalizedName: row.normalized_name,
      channelId: row.channel_id,
      channelTitle: row.channel_title,
      channelUrl: `https://www.youtube.com/channel/${row.channel_id}`,
      artworkUrl: row.artwork_url,
      snapshotDate: row.snapshot_date,
      totalViews: row.total_views,
      dailyViews,
      dailyWindowDays,
      weeklyViews,
      weeklyWindowDays,
      wowChangePct,
      subscribers: row.subscribers,
      videoCount: row.video_count,
      tzChartRank,
    };
  });

  metrics.sort((a, b) => {
    const wkA = a.weeklyViews ?? -1;
    const wkB = b.weeklyViews ?? -1;
    if (wkB !== wkA) return wkB - wkA;
    const dA = a.dailyViews ?? -1;
    const dB = b.dailyViews ?? -1;
    if (dB !== dA) return dB - dA;
    return b.totalViews - a.totalViews;
  });

  metrics.forEach((m, idx) => {
    m.rank = idx + 1;
  });

  return {
    snapshotDate: targetDate,
    availableDates,
    rows: metrics,
  };
}

export function getPublicYouTubeArtistViewsMap(): Map<string, YouTubeArtistChannelMetric> {
  const result = getYouTubeArtistChannelAnalytics();
  const map = new Map<string, YouTubeArtistChannelMetric>();
  for (const row of result.rows) {
    if (!map.has(row.normalizedName)) {
      map.set(row.normalizedName, row);
    }
  }
  return map;
}
