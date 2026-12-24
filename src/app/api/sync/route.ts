import { NextResponse } from "next/server";
import { runFullTanzaniaSync } from "@/lib/pipeline";
import { syncSpotifyFullCatalog } from "@/lib/spotify-sync";
import { isRedisConfigured, saveSyncMetaToRedis } from "@/lib/redis";

export const maxDuration = 60;

async function executeSync(forceMonthlyListeners = false) {
  try {
    // 1. Run Apple Music RSS, Audiomack, YouTube, and Flagship All-DSP sync
    //    (auto-discovers new Tanzanian artists, songs, and albums)
    const summary = await runFullTanzaniaSync();

    // 2. Run Full-Catalog Spotify Sync (dynamic TZ artist registry, 0 RapidAPI quota)
    //    Refreshes Monthly Listeners via RapidAPI on Fridays (or when explicitly requested)
    const isFriday = new Date().getUTCDay() === 5;
    let spotifySummary = null;
    try {
      spotifySummary = await syncSpotifyFullCatalog({
        refreshMonthlyListeners: forceMonthlyListeners || isFriday,
      });
    } catch (err) {
      console.error("[sync] Spotify full-catalog sync failed:", err);
    }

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
      summary,
      spotifySummary,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to run Tanzania DSP sync",
      },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const forceMonthly = searchParams.get("monthly") === "1";
  return executeSync(forceMonthly);
}

export async function POST(request: Request) {
  const { searchParams } = new URL(request.url);
  const forceMonthly = searchParams.get("monthly") === "1";
  return executeSync(forceMonthly);
}
