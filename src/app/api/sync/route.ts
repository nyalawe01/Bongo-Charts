import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyAdminRequest } from "@/lib/admin-auth";
import { runFullTanzaniaSync } from "@/lib/pipeline";
import { syncSpotifyFullCatalog } from "@/lib/spotify-sync";
import { syncShazamTanzaniaCharts } from "@/lib/shazam-sync";
import { syncBoomplayTanzaniaCharts } from "@/lib/boomplay-sync";
import { syncAudiomackAllTimeAndSnapshots } from "@/lib/audiomack-streams-sync";
import { syncInstagramCreators } from "@/lib/creators-sync";
import { isRedisConfigured, saveSyncMetaToRedis } from "@/lib/redis";

export const maxDuration = 60;

async function withRetries<T>(
  fn: () => Promise<T>,
  maxRetries = 2
): Promise<{ ok: true; value: T; retries: number } | { ok: false; error: string; retries: number }> {
  let lastErr = "Unknown ingestion error";
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const value = await fn();
      return { ok: true, value, retries: attempt };
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
  }
  return { ok: false, error: lastErr, retries: maxRetries };
}

function recordIngestionRun(params: {
  sourceKey: string;
  dsp: string;
  triggerType: string;
  status: "success" | "partial" | "failed" | "unavailable";
  itemsCollected: number;
  anomaliesDetected: number;
  retryCount: number;
  errorMessage?: string | null;
  durationMs: number;
  succeeded: boolean;
}) {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO ingestion_runs (
      source_key, dsp, trigger_type, status, items_collected, anomalies_detected,
      retry_count, last_attempted_at, last_succeeded_at, error_message, duration_ms
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.sourceKey,
    params.dsp,
    params.triggerType,
    params.status,
    params.itemsCollected,
    params.anomaliesDetected,
    params.retryCount,
    now,
    params.succeeded ? now : null,
    params.errorMessage ?? null,
    params.durationMs
  );
}

/**
 * Persists immutable historical performance snapshots (INSERT OR IGNORE).
 * Never overwrites existing historical records and never treats null/missing as 0.
 */
function capturePerformanceSnapshots() {
  const db = getDb();
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const ins = db.prepare(`
    INSERT OR IGNORE INTO performance_snapshots (
      dsp, entity_type, entity_key, title, artist, metric_type, metric_unit,
      metric_value, previous_value, metric_delta, period_type, measurement_date,
      verification_status, source_url, ingested_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, NULL, ?)
  `);

  let recorded = 0;

  // 1. All-time lifetime entries (Spotify streams, YouTube views)
  const allTimeRows = db
    .prepare(
      `SELECT platform, category, snapshot_date, entity_key, title, artist, total_streams
       FROM all_time_entries
       WHERE total_streams IS NOT NULL AND total_streams > 0`
    )
    .all() as Array<{
    platform: string;
    category: string;
    snapshot_date: string;
    entity_key: string;
    title: string;
    artist: string;
    total_streams: number;
  }>;

  for (const r of allTimeRows) {
    const entityType =
      r.category === "artists" ? "artist" : r.category === "albums" ? "album" : "song";
    const isYt = r.platform === "youtube" || r.platform === "all_dsp";
    const res = ins.run(
      r.platform,
      entityType,
      r.entity_key,
      r.title,
      r.artist,
      isYt ? "views" : "streams",
      isYt ? "views" : "streams",
      r.total_streams,
      "lifetime",
      r.snapshot_date || today,
      "verified",
      now
    );
    recorded += Number(res.changes || 0);
  }

  // 2. Latest YouTube chart snapshots (daily/weekly views)
  const ytRows = db
    .prepare(
      `SELECT s.source_key, s.chart_type, s.period, s.reporting_date,
              e.title, e.artist, e.video_id, e.channel_id, e.views
       FROM youtube_chart_entries e
       INNER JOIN youtube_chart_snapshots s ON s.id = e.snapshot_id
       WHERE s.is_published = 1 AND e.views IS NOT NULL AND e.views > 0`
    )
    .all() as Array<{
    source_key: string;
    chart_type: string;
    period: string;
    reporting_date: string;
    title: string;
    artist: string;
    video_id: string | null;
    channel_id: string | null;
    views: number;
  }>;

  for (const r of ytRows) {
    const entityType = r.chart_type === "artists" ? "artist" : "song";
    const entityKey = r.video_id || r.channel_id || `${r.source_key}::${r.title.toLowerCase()}`;
    const res = ins.run(
      "youtube",
      entityType,
      entityKey,
      r.title,
      r.artist || r.title,
      "youtube_views",
      "views",
      r.views,
      r.period === "daily" ? "daily" : "weekly",
      r.reporting_date || today,
      "verified",
      now
    );
    recorded += Number(res.changes || 0);
  }

  return recorded;
}

function isAuthorizedCron(request: Request): boolean {
  if (request.headers.get("x-vercel-cron") === "1") return true;
  const cronSecret = process.env.CRON_SECRET || process.env.INGEST_SECRET || "";
  if (!cronSecret) return false;
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  return token === cronSecret;
}

async function executeSync(request: Request, forceMonthlyListeners = false) {
  const cronAllowed = isAuthorizedCron(request);
  if (!cronAllowed) {
    const adminCheck = await verifyAdminRequest(request, "chart_admin");
    if (!adminCheck.ok) return adminCheck.response;
  }

  const triggerType = cronAllowed ? "scheduled_cron" : "internal_recovery";

  try {
    // 1. Apple Music RSS, Audiomack, YouTube, and Flagship All-DSP sync
    const t0 = Date.now();
    const coreRes = await withRetries(() => runFullTanzaniaSync(), 2);
    const coreDuration = Date.now() - t0;

    if (!coreRes.ok) {
      recordIngestionRun({
        sourceKey: "core_all_dsp_pipeline",
        dsp: "all_dsp",
        triggerType,
        status: "failed",
        itemsCollected: 0,
        anomaliesDetected: 1,
        retryCount: coreRes.retries,
        errorMessage: coreRes.error,
        durationMs: coreDuration,
        succeeded: false,
      });
      return NextResponse.json({ ok: false, error: coreRes.error }, { status: 500 });
    }

    const summary = coreRes.value;
    for (const src of summary.sources) {
      const dspSlug = src.name.toLowerCase().includes("apple")
        ? "apple_music"
        : src.name.toLowerCase().includes("youtube")
        ? "youtube"
        : src.name.toLowerCase().includes("audiomack")
        ? "audiomack"
        : "all_dsp";
      recordIngestionRun({
        sourceKey: src.name,
        dsp: dspSlug,
        triggerType,
        status: src.count > 0 ? "success" : "unavailable",
        itemsCollected: src.count,
        anomaliesDetected: src.count === 0 ? 1 : 0,
        retryCount: coreRes.retries,
        errorMessage: src.count === 0 ? "No data returned by source" : null,
        durationMs: coreDuration,
        succeeded: src.count > 0,
      });
    }

    // 2. Hybrid Full-Catalog Spotify Sync (Kworb free + RapidAPI spotify23 fallback for missing TZ artists)
    const isFriday = new Date().getUTCDay() === 5;
    const t1 = Date.now();
    const spRes = await withRetries(
      () =>
        syncSpotifyFullCatalog({
          refreshMonthlyListeners: forceMonthlyListeners || isFriday,
          maxRapidRequests: forceMonthlyListeners || isFriday ? 60 : 25,
        }),
      2
    );
    const spDuration = Date.now() - t1;

    let spotifySummary = null;
    if (spRes.ok) {
      spotifySummary = spRes.value;
      const totalSpotifyItems =
        spotifySummary.allTimeSongs +
        spotifySummary.allTimeAlbums +
        spotifySummary.allTimeArtists +
        spotifySummary.dailySongs;
      recordIngestionRun({
        sourceKey: "spotify_full_catalog",
        dsp: "spotify",
        triggerType,
        status: totalSpotifyItems > 0 ? "success" : "partial",
        itemsCollected: totalSpotifyItems,
        anomaliesDetected: spotifySummary.dailySongs === 0 ? 1 : 0,
        retryCount: spRes.retries,
        errorMessage:
          spotifySummary.rapidRequestsUsed > 0
            ? `RapidAPI fallback used ${spotifySummary.rapidRequestsUsed} req (${spotifySummary.rapidFallbackArtists} artists, ${spotifySummary.rapidFallbackAlbums} albums)`
            : null,
        durationMs: spDuration,
        succeeded: totalSpotifyItems > 0,
      });
    } else {
      recordIngestionRun({
        sourceKey: "spotify_full_catalog",
        dsp: "spotify",
        triggerType,
        status: "failed",
        itemsCollected: 0,
        anomaliesDetected: 1,
        retryCount: spRes.retries,
        errorMessage: spRes.error,
        durationMs: spDuration,
        succeeded: false,
      });
    }

    // 3. Shazam Tanzania Discovery Sync (Kworb free daily feed)
    const t2 = Date.now();
    const shRes = await withRetries(() => syncShazamTanzaniaCharts(), 2);
    const shDuration = Date.now() - t2;
    let shazamSummary = null;
    if (shRes.ok) {
      shazamSummary = shRes.value;
      const shTotal = shazamSummary.songsSynced + shazamSummary.artistsSynced;
      recordIngestionRun({
        sourceKey: "shazam_kworb_tz",
        dsp: "shazam",
        triggerType,
        status: shTotal > 0 ? "success" : "unavailable",
        itemsCollected: shTotal,
        anomaliesDetected: shTotal === 0 ? 1 : 0,
        retryCount: shRes.retries,
        errorMessage: shTotal === 0 ? "No Shazam TZ rows returned" : null,
        durationMs: shDuration,
        succeeded: shTotal > 0,
      });
    } else {
      recordIngestionRun({
        sourceKey: "shazam_kworb_tz",
        dsp: "shazam",
        triggerType,
        status: "failed",
        itemsCollected: 0,
        anomaliesDetected: 1,
        retryCount: shRes.retries,
        errorMessage: shRes.error,
        durationMs: shDuration,
        succeeded: false,
      });
    }

    // 4. Boomplay Tanzania RapidAPI Sync (Daily/Weekly Top 100 Songs, Artists, Albums)
    const t3 = Date.now();
    const bpRes = await withRetries(() => syncBoomplayTanzaniaCharts(), 2);
    const bpDuration = Date.now() - t3;
    let boomplaySummary = null;
    if (bpRes.ok) {
      boomplaySummary = bpRes.value;
      const bpTotal =
        boomplaySummary.weeklySongs +
        boomplaySummary.dailySongs +
        boomplaySummary.weeklyArtists +
        boomplaySummary.weeklyAlbums;
      const bpHasErrors = (boomplaySummary.errors?.length ?? 0) > 0;
      recordIngestionRun({
        sourceKey: "boomplay_rapidapi_tz",
        dsp: "boomplay",
        triggerType,
        status: bpTotal > 0 ? "success" : bpHasErrors ? "failed" : "unavailable",
        itemsCollected: bpTotal,
        anomaliesDetected: bpTotal === 0 ? 1 : 0,
        retryCount: bpRes.retries,
        errorMessage:
          bpTotal === 0
            ? boomplaySummary.errors?.[0] || "No Boomplay TZ rows returned"
            : null,
        durationMs: bpDuration,
        succeeded: bpTotal > 0,
      });
    } else {
      recordIngestionRun({
        sourceKey: "boomplay_rapidapi_tz",
        dsp: "boomplay",
        triggerType,
        status: "failed",
        itemsCollected: 0,
        anomaliesDetected: 1,
        retryCount: bpRes.retries,
        errorMessage: bpRes.error,
        durationMs: bpDuration,
        succeeded: false,
      });
    }

    // 4b. Instagram Creators Sync (Meta Business Discovery API)
    const t4 = Date.now();
    const igRes = await withRetries(() => syncInstagramCreators(), 1);
    const igDuration = Date.now() - t4;
    let instagramCreatorsSummary = null;
    if (igRes.ok) {
      instagramCreatorsSummary = igRes.value;
      recordIngestionRun({
        sourceKey: "instagram_business_discovery",
        dsp: "instagram",
        triggerType,
        status: !igRes.value.configured
          ? "unavailable"
          : igRes.value.succeeded > 0
          ? "success"
          : "failed",
        itemsCollected: igRes.value.succeeded,
        anomaliesDetected: igRes.value.failed,
        retryCount: igRes.retries,
        errorMessage: igRes.value.reason,
        durationMs: igDuration,
        succeeded: igRes.value.succeeded > 0,
      });
    } else {
      recordIngestionRun({
        sourceKey: "instagram_business_discovery",
        dsp: "instagram",
        triggerType,
        status: "failed",
        itemsCollected: 0,
        anomaliesDetected: 1,
        retryCount: igRes.retries,
        errorMessage: igRes.error,
        durationMs: igDuration,
        succeeded: false,
      });
    }

    // 4c. Audiomack All-Time Catalog + Daily/Weekly Stream Delta Snapshots (Direct $0)
    const t5 = Date.now();
    const amAtRes = await withRetries(() => syncAudiomackAllTimeAndSnapshots({ maxArtists: 25 }), 1);
    const amAtDuration = Date.now() - t5;
    let audiomackAllTimeSummary = null;
    if (amAtRes.ok) {
      audiomackAllTimeSummary = amAtRes.value;
      recordIngestionRun({
        sourceKey: "audiomack_all_time_v1",
        dsp: "audiomack",
        triggerType,
        status: audiomackAllTimeSummary.artistsSynced > 0 ? "success" : "unavailable",
        itemsCollected:
          audiomackAllTimeSummary.allTimeSongs +
          audiomackAllTimeSummary.allTimeAlbums +
          audiomackAllTimeSummary.allTimeArtists,
        anomaliesDetected: audiomackAllTimeSummary.artistsSynced === 0 ? 1 : 0,
        retryCount: amAtRes.retries,
        errorMessage: null,
        durationMs: amAtDuration,
        succeeded: audiomackAllTimeSummary.artistsSynced > 0,
      });
    } else {
      recordIngestionRun({
        sourceKey: "audiomack_all_time_v1",
        dsp: "audiomack",
        triggerType,
        status: "failed",
        itemsCollected: 0,
        anomaliesDetected: 1,
        retryCount: amAtRes.retries,
        errorMessage: amAtRes.error,
        durationMs: amAtDuration,
        succeeded: false,
      });
    }

    // 5. Persist immutable historical performance snapshots
    const snapshotsRecorded = capturePerformanceSnapshots();

    await saveSyncMetaToRedis({
      trackingWeek: summary.trackingWeek,
      observedDate: summary.observedDate,
      itemsIngested: summary.itemsIngested,
      syncedAt: new Date().toISOString(),
      sources: summary.sources.map((s) => ({ name: s.name, count: s.count })),
    });

    return NextResponse.json({
      ok: true,
      redisActive: isRedisConfigured(),
      snapshotsRecorded,
      summary,
      spotifySummary,
      shazamSummary,
      boomplaySummary,
      audiomackAllTimeSummary,
      instagramCreatorsSummary,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to run automated Tanzania DSP sync",
      },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const forceMonthly = searchParams.get("monthly") === "1";
  return executeSync(request, forceMonthly);
}

export async function POST(request: Request) {
  const { searchParams } = new URL(request.url);
  const forceMonthly = searchParams.get("monthly") === "1";
  return executeSync(request, forceMonthly);
}
