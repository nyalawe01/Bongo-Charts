import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/admin-auth";
import {
  compareEntityAcrossDsps,
  getChartRecords,
  getDspIntelligence,
  getFlagshipAnalytics,
  getPerformanceOverview,
  getPerformanceRankings,
} from "@/lib/intelligence";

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
    const rows = getPerformanceRankings({ period, entityType, dsp, search });
    return NextResponse.json({ ok: true, rows });
  }

  if (section === "dsp") {
    const dsp = searchParams.get("dsp") || "spotify";
    return NextResponse.json({ ok: true, data: getDspIntelligence(dsp) });
  }

  if (section === "compare") {
    const q = searchParams.get("q") || "";
    return NextResponse.json({ ok: true, matches: compareEntityAcrossDsps(q) });
  }

  if (section === "flagship") {
    const rawCat = searchParams.get("category") || "songs";
    const category = rawCat === "artists" || rawCat === "albums" ? rawCat : "songs";
    return NextResponse.json({ ok: true, data: getFlagshipAnalytics(category) });
  }

  if (section === "records") {
    return NextResponse.json({ ok: true, data: getChartRecords() });
  }

  return NextResponse.json({ ok: false, error: "Invalid intelligence section" }, { status: 400 });
}
