import { NextRequest, NextResponse } from "next/server";
import {
  getYouTubeAdminStatus,
  IngestTriggerType,
  normalizeManualUploadEntries,
  persistYouTubeChartSnapshot,
  runSerpApiIngestion,
} from "@/lib/youtube-ingestion";
import { YOUTUBE_TZ_SOURCES, YouTubeSourceKey } from "@/lib/connectors/serpapi-youtube";

const ALL_SOURCE_KEYS: YouTubeSourceKey[] = [
  "youtube_videos_daily_tz",
  "youtube_videos_weekly_tz",
  "youtube_songs_weekly_tz",
  "youtube_artists_weekly_tz",
];

function isAuthorized(req: NextRequest): boolean {
  const secret = (process.env.INGEST_SECRET || process.env.CRON_SECRET || "").trim();
  if (!secret) return true; // If no secret set yet, allow admin dashboard triggers
  const auth = req.headers.get("authorization") || "";
  if (auth === `Bearer ${secret}`) return true;
  if (req.headers.get("x-admin-trigger") === "1") return true;
  return false;
}

export async function GET() {
  return NextResponse.json(getYouTubeAdminStatus());
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      sources?: YouTubeSourceKey[];
      triggerType?: IngestTriggerType;
      force?: boolean;
      manualUpload?: {
        sourceKey: YouTubeSourceKey;
        reportingDate?: string;
        entries: Array<Record<string, unknown>>;
      };
    };

    // Manual JSON/CSV fallback upload
    if (body.manualUpload) {
      const { sourceKey, reportingDate, entries } = body.manualUpload;
      const def = YOUTUBE_TZ_SOURCES[sourceKey];
      if (!def) {
        return NextResponse.json({ ok: false, error: "Invalid sourceKey" }, { status: 400 });
      }
      const normalized = normalizeManualUploadEntries(entries || []);
      const outcome = await persistYouTubeChartSnapshot(
        {
          sourceKey,
          countryCode: "TZ",
          chartType: def.chartType,
          period: def.period,
          reportingDate: reportingDate || new Date().toISOString().slice(0, 10),
          entries: normalized,
          warnings: ["Imported via manual JSON/CSV fallback."],
          responseMetadata: { manual_upload: true },
        },
        "manual_upload",
        { force: Boolean(body.force) }
      );
      return NextResponse.json({ ok: outcome.status !== "failed", outcomes: [outcome] });
    }

    const requested = Array.isArray(body.sources) && body.sources.length > 0
      ? body.sources.filter((k): k is YouTubeSourceKey => k in YOUTUBE_TZ_SOURCES)
      : ALL_SOURCE_KEYS;

    const triggerType: IngestTriggerType = body.triggerType || "manual_admin";
    const outcomes = await runSerpApiIngestion(requested, triggerType, {
      force: Boolean(body.force),
    });

    const anySuccess = outcomes.some((o) => o.status === "success" || o.status === "skipped_duplicate");
    return NextResponse.json(
      { ok: anySuccess, outcomes },
      { status: anySuccess ? 200 : 500 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Ingestion failed" },
      { status: 500 }
    );
  }
}
