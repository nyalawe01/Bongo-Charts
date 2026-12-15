import { NextResponse } from "next/server";
import { runFullTanzaniaSync } from "@/lib/pipeline";
import { isRedisConfigured, saveSyncMetaToRedis } from "@/lib/redis";

async function executeSync() {
  try {
    const summary = await runFullTanzaniaSync();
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

export async function GET() {
  return executeSync();
}

export async function POST() {
  return executeSync();
}
