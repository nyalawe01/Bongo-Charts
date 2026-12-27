import crypto from "node:crypto";
import { getDb } from "./db";
import { getSupabaseAdmin } from "./supabase";
import { normalizeArtistName, normalizeTitle } from "./normalize";
import {
  fetchSerpApiYouTubeChart,
  NormalizedSerpApiEntry,
  SerpApiChartResult,
  YOUTUBE_TZ_SOURCES,
  YouTubeSourceKey,
} from "./connectors/serpapi-youtube";
import { fetchDirectYouTubeMusicTanzaniaChart } from "./connectors/youtube-music-charts";

export type IngestTriggerType = "github_actions" | "manual_admin" | "cron" | "manual_upload";

export interface IngestOutcome {
  sourceKey: YouTubeSourceKey;
  status: "success" | "failed" | "skipped_duplicate" | "partial";
  reportingDate: string | null;
  entriesImported: number;
  warnings: string[];
  errorMessage?: string;
  durationMs: number;
  supabaseSynced: boolean;
}

/**
 * Saves a validated YouTube chart snapshot immutably into SQLite (and Supabase if configured).
 * Never overwrites prior historical snapshots; skips duplicate (source_key, reporting_date) unless forced.
 */
export async function persistYouTubeChartSnapshot(
  result: SerpApiChartResult,
  triggerType: IngestTriggerType,
  opts: { force?: boolean } = {}
): Promise<IngestOutcome> {
  const started = Date.now();
  const db = getDb();
  const now = new Date().toISOString();

  try {
    if (result.entries.length === 0) {
      throw new Error("Validation failed: 0 entries to persist.");
    }

    const existing = db
      .prepare(
        "SELECT id, entry_count FROM youtube_chart_snapshots WHERE source_key = ? AND reporting_date = ? LIMIT 1"
      )
      .get(result.sourceKey, result.reportingDate) as { id: string; entry_count: number } | undefined;

    if (existing && !opts.force) {
      const durationMs = Date.now() - started;
      db.prepare(
        `INSERT INTO youtube_import_logs (source_key, trigger_type, status, reporting_date, entries_imported, warnings_json, duration_ms, created_at)
         VALUES (?, ?, 'skipped_duplicate', ?, 0, ?, ?, ?)`
      ).run(
        result.sourceKey,
        triggerType,
        result.reportingDate,
        JSON.stringify(["Snapshot for this reporting date already exists."]),
        durationMs,
        now
      );
      return {
        sourceKey: result.sourceKey,
        status: "skipped_duplicate",
        reportingDate: result.reportingDate,
        entriesImported: 0,
        warnings: ["Snapshot for this reporting date already exists."],
        durationMs,
        supabaseSynced: false,
      };
    }

    const snapshotId = existing?.id || crypto.randomUUID();

    const provider = String(result.responseMetadata?.provider || "serpapi");

    if (existing && opts.force) {
      db.prepare("DELETE FROM youtube_chart_entries WHERE snapshot_id = ?").run(snapshotId);
      db.prepare(
        `UPDATE youtube_chart_snapshots
         SET provider = ?, imported_at = ?, entry_count = ?, extraction_status = 'published', is_published = 1, response_metadata_json = ?
         WHERE id = ?`
      ).run(
        provider,
        now,
        result.entries.length,
        JSON.stringify(result.responseMetadata),
        snapshotId
      );
    } else {
      db.prepare(
        `INSERT INTO youtube_chart_snapshots (
           id, source_key, provider, country_code, chart_type, period,
           reporting_date, imported_at, entry_count, extraction_status, is_published, response_metadata_json
         ) VALUES (?, ?, ?, 'TZ', ?, ?, ?, ?, ?, 'published', 1, ?)`
      ).run(
        snapshotId,
        result.sourceKey,
        provider,
        result.chartType,
        result.period,
        result.reportingDate,
        now,
        result.entries.length,
        JSON.stringify(result.responseMetadata)
      );
    }

    const insertEntry = db.prepare(`
      INSERT INTO youtube_chart_entries (
        snapshot_id, rank, previous_rank, title, artist, featured_artists_json,
        video_id, video_url, channel_id, kgmid, views, views_change_pct,
        periods_on_chart, peak_rank, first_entry_date, release_date,
        thumbnail_url, canonical_song_id, canonical_artist_id, match_status, source_metadata_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const upsertHistory = db.prepare(`
      INSERT INTO youtube_chart_history (
        source_key, entity_key, title, artist, best_rank, first_seen_date, last_seen_date, total_appearances, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
      ON CONFLICT(source_key, entity_key) DO UPDATE SET
        best_rank = MIN(youtube_chart_history.best_rank, excluded.best_rank),
        last_seen_date = excluded.last_seen_date,
        total_appearances = youtube_chart_history.total_appearances + 1,
        updated_at = excluded.updated_at
    `);

    const findHistory = db.prepare(
      "SELECT best_rank, first_seen_date FROM youtube_chart_history WHERE source_key = ? AND entity_key = ? LIMIT 1"
    );

    const supabaseEntries: Array<Record<string, unknown>> = [];

    for (const entry of result.entries) {
      const entityKey =
        entry.videoId ||
        entry.kgmid ||
        `${normalizeArtistName(entry.artist)}::${normalizeTitle(entry.title)}`;

      const bestKnownRank =
        entry.previousRank != null && entry.previousRank > 0
          ? Math.min(entry.rank, entry.previousRank)
          : entry.rank;

      upsertHistory.run(
        result.sourceKey,
        entityKey,
        entry.title,
        entry.artist,
        bestKnownRank,
        result.reportingDate,
        result.reportingDate,
        now
      );

      const hist = findHistory.get(result.sourceKey, entityKey) as
        | { best_rank: number; first_seen_date: string }
        | undefined;

      const peakRank = hist ? Math.min(hist.best_rank, bestKnownRank) : bestKnownRank;
      const firstEntryDate = hist?.first_seen_date || result.reportingDate;

      insertEntry.run(
        snapshotId,
        entry.rank,
        entry.previousRank,
        entry.title,
        entry.artist,
        JSON.stringify(entry.featuredArtists),
        entry.videoId,
        entry.videoUrl,
        entry.channelId,
        entry.kgmid,
        entry.views,
        entry.viewsChangePct,
        entry.periodsOnChart,
        peakRank,
        firstEntryDate,
        entry.releaseDate,
        entry.thumbnailUrl,
        null,
        null,
        "matched",
        JSON.stringify(entry.raw)
      );

      supabaseEntries.push({
        snapshot_id: snapshotId,
        rank: entry.rank,
        previous_rank: entry.previousRank,
        title: entry.title,
        artist: entry.artist,
        featured_artists: entry.featuredArtists,
        video_id: entry.videoId,
        video_url: entry.videoUrl,
        channel_id: entry.channelId,
        kgmid: entry.kgmid,
        views: entry.views,
        views_change_pct: entry.viewsChangePct,
        periods_on_chart: entry.periodsOnChart,
        peak_rank: peakRank,
        first_entry_date: firstEntryDate,
        release_date: entry.releaseDate,
        thumbnail_url: entry.thumbnailUrl,
        match_status: "matched",
        source_metadata: entry.raw,
      });
    }

    db.prepare(
      `UPDATE youtube_chart_sources
       SET last_success_at = ?, last_error = NULL, updated_at = ?
       WHERE source_key = ?`
    ).run(now, now, result.sourceKey);

    // Mirror to Supabase PostgreSQL if configured
    let supabaseSynced = false;
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        await supabase.from("youtube_chart_snapshots").upsert(
          {
            id: snapshotId,
            source_key: result.sourceKey,
            provider,
            country_code: "TZ",
            chart_type: result.chartType,
            period: result.period,
            reporting_date: result.reportingDate,
            imported_at: now,
            entry_count: result.entries.length,
            extraction_status: "published",
            is_published: true,
            response_metadata: result.responseMetadata,
          },
          { onConflict: "source_key,reporting_date" }
        );

        await supabase.from("youtube_chart_entries").delete().eq("snapshot_id", snapshotId);
        await supabase.from("youtube_chart_entries").insert(supabaseEntries);

        await supabase
          .from("youtube_chart_sources")
          .update({ last_success_at: now, last_error: null, updated_at: now })
          .eq("source_key", result.sourceKey);

        await supabase.from("youtube_import_logs").insert({
          source_key: result.sourceKey,
          trigger_type: triggerType,
          status: "success",
          reporting_date: result.reportingDate,
          entries_imported: result.entries.length,
          warnings: result.warnings,
          duration_ms: Date.now() - started,
        });

        supabaseSynced = true;
      } catch (sbErr) {
        result.warnings.push(
          `Supabase mirror warning: ${sbErr instanceof Error ? sbErr.message : String(sbErr)}`
        );
      }
    }

    const durationMs = Date.now() - started;
    db.prepare(
      `INSERT INTO youtube_import_logs (source_key, trigger_type, status, reporting_date, entries_imported, warnings_json, duration_ms, created_at)
       VALUES (?, ?, 'success', ?, ?, ?, ?, ?)`
    ).run(
      result.sourceKey,
      triggerType,
      result.reportingDate,
      result.entries.length,
      JSON.stringify(result.warnings),
      durationMs,
      now
    );

    return {
      sourceKey: result.sourceKey,
      status: "success",
      reportingDate: result.reportingDate,
      entriesImported: result.entries.length,
      warnings: result.warnings,
      durationMs,
      supabaseSynced,
    };
  } catch (err) {
    const durationMs = Date.now() - started;
    const message = err instanceof Error ? err.message : String(err);

    db.prepare(
      `UPDATE youtube_chart_sources SET last_failure_at = ?, last_error = ?, updated_at = ? WHERE source_key = ?`
    ).run(now, message, now, result.sourceKey);

    db.prepare(
      `INSERT INTO youtube_import_logs (source_key, trigger_type, status, reporting_date, entries_imported, error_message, duration_ms, created_at)
       VALUES (?, ?, 'failed', ?, 0, ?, ?, ?)`
    ).run(result.sourceKey, triggerType, result.reportingDate, message, durationMs, now);

    return {
      sourceKey: result.sourceKey,
      status: "failed",
      reportingDate: result.reportingDate,
      entriesImported: 0,
      warnings: result.warnings,
      errorMessage: message,
      durationMs,
      supabaseSynced: false,
    };
  }
}

async function fetchYouTubeDailyViaDataApi(
  sourceKey: YouTubeSourceKey
): Promise<SerpApiChartResult> {
  const ytKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!ytKey) {
    throw new Error("Neither SERPAPI_KEY nor YOUTUBE_API_KEY is configured.");
  }
  const url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&regionCode=TZ&videoCategoryId=10&maxResults=50&key=${encodeURIComponent(
    ytKey
  )}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`YouTube Data API v3 returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        channelTitle?: string;
        channelId?: string;
        publishedAt?: string;
        thumbnails?: { high?: { url?: string }; medium?: { url?: string }; default?: { url?: string } };
      };
      statistics?: { viewCount?: string };
    }>;
  };
  const items = [...(json.items ?? [])];
  const seenIds = new Set(items.map((i) => i.id));

  // Supplement with recent high-view Tanzanian music videos so we always have 50+ TZ candidates
  try {
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
    searchUrl.searchParams.set("part", "snippet");
    searchUrl.searchParams.set("type", "video");
    searchUrl.searchParams.set("videoCategoryId", "10");
    searchUrl.searchParams.set("regionCode", "TZ");
    searchUrl.searchParams.set("order", "viewCount");
    searchUrl.searchParams.set("publishedAfter", ninetyDaysAgo);
    searchUrl.searchParams.set("q", "official video tanzania bongo");
    searchUrl.searchParams.set("maxResults", "50");
    searchUrl.searchParams.set("key", ytKey);

    const sRes = await fetch(searchUrl.toString(), { cache: "no-store" });
    if (sRes.ok) {
      const sJson = (await sRes.json()) as {
        items?: Array<{ id?: { videoId?: string } }>;
      };
      const extraIds = (sJson.items ?? [])
        .map((i) => i.id?.videoId)
        .filter((id): id is string => Boolean(id && !seenIds.has(id)))
        .slice(0, 50);

      if (extraIds.length > 0) {
        const vUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
        vUrl.searchParams.set("part", "snippet,statistics");
        vUrl.searchParams.set("id", extraIds.join(","));
        vUrl.searchParams.set("key", ytKey);
        const vRes = await fetch(vUrl.toString(), { cache: "no-store" });
        if (vRes.ok) {
          const vJson = (await vRes.json()) as typeof json;
          for (const v of vJson.items ?? []) {
            if (!seenIds.has(v.id)) {
              seenIds.add(v.id);
              items.push(v);
            }
          }
        }
      }
    }
  } catch {
    // Non-fatal: continue with mostPopular items + weekly backfill
  }

  const today = new Date().toISOString().slice(0, 10);
  const entries: SerpApiChartResult["entries"] = items.map((item, idx) => {
    const rawTitle = item.snippet?.title?.trim() || "Untitled Video";
    const channel = item.snippet?.channelTitle?.trim() || "Unknown Artist";
    const parts = rawTitle.split(/\s+[-–—]\s+/);
    const artist = parts.length > 1 ? parts[0].trim() : channel;
    const title = parts.length > 1 ? parts.slice(1).join(" - ").trim() : rawTitle;
    const views = item.statistics?.viewCount ? Number(item.statistics.viewCount) : null;
    const thumb =
      item.snippet?.thumbnails?.high?.url ||
      item.snippet?.thumbnails?.medium?.url ||
      item.snippet?.thumbnails?.default?.url ||
      `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;

    return {
      rank: idx + 1,
      previousRank: null,
      title,
      artist,
      featuredArtists: [],
      videoId: item.id,
      videoUrl: `https://www.youtube.com/watch?v=${item.id}`,
      channelId: item.snippet?.channelId ?? null,
      kgmid: null,
      views: Number.isFinite(views) ? views : null,
      viewsChangePct: null,
      periodsOnChart: 1,
      releaseDate: item.snippet?.publishedAt?.slice(0, 10) ?? null,
      thumbnailUrl: thumb,
      raw: item as unknown as Record<string, unknown>,
    };
  });

  // Backfill from latest verified weekly TZ music videos so the Daily Top 50 always has 50 Tanzanian videos
  const weekly = getPublishedYouTubeChart("youtube_videos_weekly_tz");
  if (weekly?.entries?.length) {
    for (const w of weekly.entries) {
      if (w.videoId && !seenIds.has(w.videoId)) {
        seenIds.add(w.videoId);
        entries.push({
          rank: entries.length + 1,
          previousRank: null,
          title: w.title,
          artist: w.artist,
          featuredArtists: w.featuredArtists ?? [],
          videoId: w.videoId ?? null,
          videoUrl: w.videoUrl ?? null,
          channelId: null,
          kgmid: null,
          views: w.views ?? null,
          viewsChangePct: w.viewsChangePct ?? null,
          periodsOnChart: w.periodsOnChart ?? 1,
          releaseDate: null,
          thumbnailUrl: w.thumbnailUrl ?? null,
          raw: { source: "weekly_tz_backfill" },
        });
      }
    }
  }

  return {
    sourceKey,
    countryCode: "TZ",
    chartType: "music_videos",
    period: "daily",
    reportingDate: today,
    entries,
    warnings: [],
    responseMetadata: { provider: "youtube_data_api_v3", regionCode: "TZ" },
  };
}

export async function runSerpApiIngestion(
  sourceKeys: YouTubeSourceKey[],
  triggerType: IngestTriggerType,
  opts: { force?: boolean; apiKey?: string } = {}
): Promise<IngestOutcome[]> {
  const outcomes: IngestOutcome[] = [];
  for (const key of sourceKeys) {
    const started = Date.now();
    try {
      const hasSerp = Boolean(
        opts.apiKey || process.env.SERPAPI_KEY || process.env.SERPAPI_API_KEY
      );
      let data: SerpApiChartResult;

      if (hasSerp) {
        try {
          data = await fetchSerpApiYouTubeChart(key, opts.apiKey);
        } catch (serpErr) {
          console.warn(
            `[youtube-ingestion] SerpApi failed for ${key}, falling back to direct YouTube Music Charts:`,
            serpErr instanceof Error ? serpErr.message : String(serpErr)
          );
          data = await fetchDirectYouTubeMusicTanzaniaChart(key);
        }
      } else {
        try {
          data = await fetchDirectYouTubeMusicTanzaniaChart(key);
        } catch (ytmErr) {
          if (key === "youtube_videos_daily_tz" && process.env.YOUTUBE_API_KEY?.trim()) {
            console.warn(
              `[youtube-ingestion] Direct YouTube Music failed for ${key}, falling back to Data API v3:`,
              ytmErr instanceof Error ? ytmErr.message : String(ytmErr)
            );
            data = await fetchYouTubeDailyViaDataApi(key);
          } else {
            throw ytmErr;
          }
        }
      }

      const outcome = await persistYouTubeChartSnapshot(data, triggerType, { force: opts.force });
      outcomes.push(outcome);
    } catch (err) {
      const db = getDb();
      const now = new Date().toISOString();
      const message = err instanceof Error ? err.message : String(err);
      db.prepare(
        `UPDATE youtube_chart_sources SET last_failure_at = ?, last_error = ?, updated_at = ? WHERE source_key = ?`
      ).run(now, message, now, key);
      db.prepare(
        `INSERT INTO youtube_import_logs (source_key, trigger_type, status, entries_imported, error_message, duration_ms, created_at)
         VALUES (?, ?, 'failed', 0, ?, ?, ?)`
      ).run(key, triggerType, message, Date.now() - started, now);

      outcomes.push({
        sourceKey: key,
        status: "failed",
        reportingDate: null,
        entriesImported: 0,
        warnings: [],
        errorMessage: message,
        durationMs: Date.now() - started,
        supabaseSynced: false,
      });
    }
  }
  return outcomes;
}

export function getYouTubeAdminStatus() {
  const db = getDb();
  const sources = db
    .prepare(
      `SELECT s.*,
        (SELECT reporting_date FROM youtube_chart_snapshots sn WHERE sn.source_key = s.source_key AND sn.is_published = 1 ORDER BY sn.imported_at DESC LIMIT 1) as latest_reporting_date,
        (SELECT entry_count FROM youtube_chart_snapshots sn WHERE sn.source_key = s.source_key AND sn.is_published = 1 ORDER BY sn.imported_at DESC LIMIT 1) as latest_entry_count
       FROM youtube_chart_sources s
       ORDER BY s.source_key ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const logs = db
    .prepare("SELECT * FROM youtube_import_logs ORDER BY id DESC LIMIT 25")
    .all() as Array<Record<string, unknown>>;

  return {
    provider: "YouTube Music Charts Direct + SerpApi fallback",
    serpApiConfigured: Boolean(
      (process.env.SERPAPI_KEY || process.env.SERPAPI_API_KEY || "").trim()
    ),
    supabaseConfigured: Boolean(getSupabaseAdmin()),
    sources,
    logs: logs.map((l) => ({
      ...l,
      warnings: JSON.parse(String(l.warnings_json || "[]")),
    })),
  };
}

function splitYouTubeArtistCredits(raw: string): string[] {
  return String(raw || "")
    .split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b|\bx\b|\band\b)\s*/i)
    .map((part) => normalizeArtistName(part))
    .filter(Boolean);
}

function extractInlineTitleFeatured(title: string): string[] {
  const m = String(title || "").match(/(?:\(|\[|\b)(?:feat\.?|ft\.?)\s+([^)\]]+)/i);
  if (!m?.[1]) return [];
  return splitYouTubeArtistCredits(m[1]);
}

export function getPublishedYouTubeChart(sourceKey: YouTubeSourceKey) {
  const db = getDb();
  const snapshots = db
    .prepare(
      `SELECT * FROM youtube_chart_snapshots
       WHERE source_key = ? AND is_published = 1
       ORDER BY reporting_date ASC, imported_at ASC`
    )
    .all(sourceKey) as Array<Record<string, unknown>>;

  if (snapshots.length === 0) return null;

  const tzRows = db
    .prepare("SELECT normalized_name, youtube_channel_id FROM artists WHERE is_tanzanian = 1")
    .all() as Array<{ normalized_name: string; youtube_channel_id: string | null }>;
  const tzSet = new Set(tzRows.map((r) => r.normalized_name));
  const tzChannelSet = new Set(
    tzRows.map((r) => r.youtube_channel_id).filter((id): id is string => Boolean(id))
  );

  const isTzEntry = (
    artist: string,
    featured: string[],
    title: string,
    channelId?: string | null
  ) => {
    if (channelId && tzChannelSet.has(channelId)) return true;
    const candidates = [
      ...splitYouTubeArtistCredits(artist),
      ...featured.flatMap((a) => splitYouTubeArtistCredits(a)),
      ...extractInlineTitleFeatured(title),
    ];
    return candidates.some(
      (c) => tzSet.has(c) || /\btz$/i.test(c) || c.includes("tanzania")
    );
  };

  // Track TZ-only history across all published snapshots chronologically
  const historyByEntity = new Map<
    string,
    { bestRank: number; firstDate: string; lastSnapshotIdx: number; lastRank: number; appearances: number }
  >();

  let latestEntries: Array<{
    rank: number;
    previousRank: number | null;
    movementType: "inaugural" | "new" | "re-entry" | "up" | "down" | "same";
    movementDelta: number | null;
    title: string;
    artist: string;
    featuredArtists: string[];
    videoId: string | null;
    videoUrl: string | null;
    views: number | null;
    viewsChangePct: number | null;
    periodsOnChart: number | null;
    peakRank: number;
    firstEntryDate: string;
    thumbnailUrl: string | null;
  }> = [];

  const hasPriorSnapshot = snapshots.length > 1;

  for (let sIdx = 0; sIdx < snapshots.length; sIdx++) {
    const snap = snapshots[sIdx];
    const reportingDate = String(snap.reporting_date);
    const rawEntries = db
      .prepare(
        `SELECT * FROM youtube_chart_entries
         WHERE snapshot_id = ?
         ORDER BY rank ASC`
      )
      .all(String(snap.id)) as Array<Record<string, unknown>>;

    const tzFiltered = rawEntries.filter((e) => {
      const featured = JSON.parse(String(e.featured_artists_json || "[]")) as string[];
      return isTzEntry(
        String(e.artist),
        featured,
        String(e.title),
        e.channel_id ? String(e.channel_id) : null
      );
    });

    const computed = tzFiltered.map((e, idx) => {
      const tzRank = idx + 1;
      const featured = JSON.parse(String(e.featured_artists_json || "[]")) as string[];
      const title = String(e.title);
      const artist = String(e.artist);
      const videoId = e.video_id ? String(e.video_id) : null;
      const kgmid = e.kgmid ? String(e.kgmid) : null;
      const entityKey =
        videoId || kgmid || `${normalizeArtistName(artist)}::${normalizeTitle(title)}`;

      const prevHist = historyByEntity.get(entityKey);
      const wasInImmediatePrior = prevHist != null && prevHist.lastSnapshotIdx === sIdx - 1;
      const tzPreviousRank = wasInImmediatePrior ? prevHist.lastRank : null;
      const tzPeakRank = prevHist ? Math.min(prevHist.bestRank, tzRank) : tzRank;
      const firstEntryDate = prevHist ? prevHist.firstDate : reportingDate;
      const appearances = prevHist ? prevHist.appearances + 1 : 1;

      let movementType: "inaugural" | "new" | "re-entry" | "up" | "down" | "same" = "inaugural";
      let movementDelta: number | null = null;
      if (hasPriorSnapshot && sIdx > 0) {
        if (!prevHist) {
          movementType = "new";
        } else if (!wasInImmediatePrior) {
          movementType = "re-entry";
        } else {
          movementDelta = prevHist.lastRank - tzRank;
          movementType = movementDelta > 0 ? "up" : movementDelta < 0 ? "down" : "same";
        }
      }

      historyByEntity.set(entityKey, {
        bestRank: tzPeakRank,
        firstDate: firstEntryDate,
        lastSnapshotIdx: sIdx,
        lastRank: tzRank,
        appearances,
      });

      return {
        rank: tzRank,
        previousRank: tzPreviousRank,
        movementType,
        movementDelta,
        title,
        artist,
        featuredArtists: featured,
        videoId,
        videoUrl: e.video_url ? String(e.video_url) : null,
        views: e.views != null ? Number(e.views) : null,
        viewsChangePct: e.views_change_pct != null ? Number(e.views_change_pct) : null,
        periodsOnChart: e.periods_on_chart != null ? Number(e.periods_on_chart) : appearances,
        peakRank: tzPeakRank,
        firstEntryDate,
        thumbnailUrl: e.thumbnail_url ? String(e.thumbnail_url) : null,
      };
    });

    if (sIdx === snapshots.length - 1) {
      const cap = YOUTUBE_TZ_SOURCES[sourceKey].targetCount;
      latestEntries = computed.slice(0, cap);
    }
  }

  const latestSnap = snapshots[snapshots.length - 1];

  return {
    source: YOUTUBE_TZ_SOURCES[sourceKey],
    snapshot: {
      id: String(latestSnap.id),
      reportingDate: String(latestSnap.reporting_date),
      importedAt: String(latestSnap.imported_at),
      entryCount: latestEntries.length,
      hasPriorSnapshot,
    },
    entries: latestEntries,
  };
}

export function normalizeManualUploadEntries(
  rawEntries: Array<Record<string, unknown>>
): NormalizedSerpApiEntry[] {
  return rawEntries
    .map((item, idx) => ({
      rank: Number(item.rank ?? item.position ?? idx + 1),
      previousRank:
        item.previousRank != null || item.previous_rank != null
          ? Number(item.previousRank ?? item.previous_rank)
          : null,
      title: String(item.title ?? item.name ?? "").trim(),
      artist: String(item.artist ?? item.name ?? "Unknown Artist").trim(),
      featuredArtists: Array.isArray(item.featuredArtists)
        ? item.featuredArtists.map(String)
        : [],
      videoId: item.videoId ? String(item.videoId) : item.video_id ? String(item.video_id) : null,
      videoUrl: item.videoUrl ? String(item.videoUrl) : item.video_url ? String(item.video_url) : null,
      channelId: null,
      kgmid: null,
      views: item.views != null && Number.isFinite(Number(item.views)) ? Number(item.views) : null,
      viewsChangePct: null,
      periodsOnChart:
        item.periodsOnChart != null || item.weeks != null
          ? Number(item.periodsOnChart ?? item.weeks)
          : null,
      releaseDate: null,
      thumbnailUrl: item.thumbnailUrl ? String(item.thumbnailUrl) : null,
      raw: item,
    }))
    .filter((e) => e.title.length > 0 && Number.isFinite(e.rank));
}
