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

    if (existing && opts.force) {
      db.prepare("DELETE FROM youtube_chart_entries WHERE snapshot_id = ?").run(snapshotId);
      db.prepare(
        `UPDATE youtube_chart_snapshots
         SET imported_at = ?, entry_count = ?, extraction_status = 'published', is_published = 1, response_metadata_json = ?
         WHERE id = ?`
      ).run(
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
         ) VALUES (?, ?, 'serpapi', 'TZ', ?, ?, ?, ?, ?, 'published', 1, ?)`
      ).run(
        snapshotId,
        result.sourceKey,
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
            provider: "serpapi",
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

export async function runSerpApiIngestion(
  sourceKeys: YouTubeSourceKey[],
  triggerType: IngestTriggerType,
  opts: { force?: boolean; apiKey?: string } = {}
): Promise<IngestOutcome[]> {
  const outcomes: IngestOutcome[] = [];
  for (const key of sourceKeys) {
    const started = Date.now();
    try {
      const data = await fetchSerpApiYouTubeChart(key, opts.apiKey);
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
    provider: "SerpApi (youtube_charts)",
    serpApiConfigured: Boolean((process.env.SERPAPI_KEY || "").trim()),
    supabaseConfigured: Boolean(getSupabaseAdmin()),
    sources,
    logs: logs.map((l) => ({
      ...l,
      warnings: JSON.parse(String(l.warnings_json || "[]")),
    })),
  };
}

export function getPublishedYouTubeChart(sourceKey: YouTubeSourceKey) {
  const db = getDb();
  const snapshot = db
    .prepare(
      `SELECT * FROM youtube_chart_snapshots
       WHERE source_key = ? AND is_published = 1
       ORDER BY imported_at DESC
       LIMIT 1`
    )
    .get(sourceKey) as Record<string, unknown> | undefined;

  if (!snapshot) return null;

  const entries = db
    .prepare(
      `SELECT * FROM youtube_chart_entries
       WHERE snapshot_id = ?
       ORDER BY rank ASC`
    )
    .all(String(snapshot.id)) as Array<Record<string, unknown>>;

  return {
    source: YOUTUBE_TZ_SOURCES[sourceKey],
    snapshot: {
      id: String(snapshot.id),
      reportingDate: String(snapshot.reporting_date),
      importedAt: String(snapshot.imported_at),
      entryCount: Number(snapshot.entry_count),
    },
    entries: entries.map((e) => ({
      rank: Number(e.rank),
      previousRank: e.previous_rank != null ? Number(e.previous_rank) : null,
      title: String(e.title),
      artist: String(e.artist),
      featuredArtists: JSON.parse(String(e.featured_artists_json || "[]")) as string[],
      videoId: e.video_id ? String(e.video_id) : null,
      videoUrl: e.video_url ? String(e.video_url) : null,
      views: e.views != null ? Number(e.views) : null,
      viewsChangePct: e.views_change_pct != null ? Number(e.views_change_pct) : null,
      periodsOnChart: e.periods_on_chart != null ? Number(e.periods_on_chart) : null,
      peakRank: e.peak_rank != null ? Number(e.peak_rank) : Number(e.rank),
      firstEntryDate: e.first_entry_date ? String(e.first_entry_date) : String(snapshot.reporting_date),
      thumbnailUrl: e.thumbnail_url ? String(e.thumbnail_url) : null,
    })),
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
