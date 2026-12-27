import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/admin-auth";
import {
  compareEntityAcrossDsps,
  getAvailablePerformanceDates,
  getChartRecords,
  getDspIntelligence,
  getFlagshipAnalytics,
  getPerformanceOverview,
  getPerformanceRankings,
  getYouTubeAlbumsBreakdown,
} from "@/lib/intelligence";
import { getYouTubeArtistChannelAnalytics } from "@/lib/youtube-artist-views-queries";

export async function GET(request: NextRequest) {
  const auth = await verifyAdminRequest(request, "read_only");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const section = searchParams.get("section") || "overview";

  if (section === "overview") {
    return NextResponse.json({ ok: true, data: getPerformanceOverview() });
  }

  if (section === "performance") {
    const rawPeriod = searchParams.get("period") || "lifetime";
    const period =
      rawPeriod === "daily" || rawPeriod === "weekly" || rawPeriod === "monthly" || rawPeriod === "lifetime"
        ? rawPeriod
        : "lifetime";
    const rawEntity = searchParams.get("entity") || "song";
    const entityType =
      rawEntity === "album" || rawEntity === "artist" ? rawEntity : "song";
    const dsp = searchParams.get("dsp") || "all";
    const search = searchParams.get("q") || "";
    const availableDates = getAvailablePerformanceDates({ period, entityType, dsp });
    const rawDate = (searchParams.get("date") || "").trim();
    const selectedDate =
      rawDate && rawDate !== "latest" && availableDates.includes(rawDate)
        ? rawDate
        : period === "lifetime" && dsp === "all"
        ? "latest"
        : availableDates[0] || "";
    const allRows = getPerformanceRankings({
      period,
      entityType,
      dsp,
      search,
      snapshotDate: selectedDate || undefined,
    });
    const rows = allRows.filter((r) => r.verificationStatus === "verified");
    const flaggedRows = allRows.filter((r) => r.verificationStatus !== "verified");
    return NextResponse.json({
      ok: true,
      rows,
      flaggedRows,
      availableDates,
      selectedDate: selectedDate || null,
    });
  }

  if (section === "dsp") {
    const dsp = searchParams.get("dsp") || "spotify";
    const date = (searchParams.get("date") || "").trim() || undefined;
    return NextResponse.json({ ok: true, data: getDspIntelligence(dsp, date) });
  }

  if (section === "compare") {
    const q = searchParams.get("q") || "";
    return NextResponse.json({ ok: true, matches: compareEntityAcrossDsps(q) });
  }

  if (section === "flagship") {
    const rawCat = searchParams.get("category") || "songs";
    const category = rawCat === "artists" || rawCat === "albums" ? rawCat : "songs";
    const date = (searchParams.get("date") || "").trim() || undefined;
    return NextResponse.json({ ok: true, data: getFlagshipAnalytics(category, date) });
  }

  if (section === "records") {
    return NextResponse.json({ ok: true, data: getChartRecords() });
  }

  if (section === "youtube_albums") {
    return NextResponse.json({ ok: true, rows: getYouTubeAlbumsBreakdown() });
  }

  if (section === "youtube_artist_views") {
    const date = (searchParams.get("date") || "").trim() || undefined;
    return NextResponse.json({ ok: true, data: getYouTubeArtistChannelAnalytics(date) });
  }

  return NextResponse.json({ ok: false, error: "Invalid intelligence section" }, { status: 400 });
}
