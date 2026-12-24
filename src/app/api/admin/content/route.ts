import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { logAdminAction, verifyAdminRequest } from "@/lib/admin-auth";
import { getContentDiscoveries } from "@/lib/intelligence";

function buildGraphicUrl(params: {
  title: string;
  artist: string;
  artworkUrl: string | null;
  rank: number | null;
  peakRank: number | null;
  weeksOnChart: number | null;
  chartName: string;
  period: string;
  badge: string;
  platformTarget: string;
}): string {
  const format = params.platformTarget === "instagram_story" ? "9:16" : params.platformTarget === "x_post" ? "og" : "4:5";
  const sp = new URLSearchParams();
  sp.set("format", format);
  sp.set("title", params.title);
  if (params.artist && params.artist !== params.title) sp.set("artist", params.artist);
  if (params.artworkUrl) sp.set("artwork", params.artworkUrl);
  if (params.rank) sp.set("rank", String(params.rank));
  if (params.peakRank) sp.set("peak", String(params.peakRank));
  if (params.weeksOnChart) sp.set("weeks", String(params.weeksOnChart));
  sp.set("chart", params.chartName);
  sp.set("period", params.period);
  sp.set("badge", params.badge);
  sp.set("v", "2");
  return `/api/share/card?${sp.toString()}`;
}

export async function GET(request: NextRequest) {
  const auth = await verifyAdminRequest(request, "read_only");
  if (!auth.ok) return auth.response;

  const db = getDb();
  const discoveries = getContentDiscoveries();
  const items = db
    .prepare("SELECT * FROM content_items ORDER BY updated_at DESC")
    .all() as Array<Record<string, unknown>>;

  return NextResponse.json({ ok: true, discoveries, items });
}

export async function POST(request: NextRequest) {
  const auth = await verifyAdminRequest(request, "data_curator");
  if (!auth.ok) return auth.response;

  const body = (await request.json()) as {
    discoveryKey?: string;
    platformTarget?: string;
    headline?: string;
    caption?: string;
    hashtags?: string;
  };

  const discoveries = getContentDiscoveries();
  const match = discoveries.find((d) => d.discoveryKey === body.discoveryKey);
  if (!match) {
    return NextResponse.json(
      { ok: false, error: "Discovery not found. Content can only be created from verified discoveries." },
      { status: 404 }
    );
  }

  const platformTarget = body.platformTarget || "instagram_feed";
  const headline = (body.headline || match.headline).trim();
  const caption =
    (body.caption || "").trim() ||
    `${match.headline}.\n\n${match.supportingStat} (${match.measurementPeriod}).\n\nExplore the official chart at https://www.bongo-chart.com${match.targetUrl}`;
  const hashtags =
    (body.hashtags || "").trim() ||
    `#BongoCharts #TanzaniaMusic #BongoFlava #${match.dsp.replace(/[^A-Za-z0-9]/g, "")}`;

  const graphicUrl = buildGraphicUrl({
    title: match.entityTitle,
    artist: match.entityArtist,
    artworkUrl: match.artworkUrl,
    rank: match.rank,
    peakRank: match.peakRank,
    weeksOnChart: match.weeksOnChart,
    chartName: match.chartName,
    period: match.measurementPeriod,
    badge: match.category === "milestone" ? "VERIFIED MILESTONE" : match.rank === 1 ? "NO. 1 IN TANZANIA" : "CHART UPDATE",
    platformTarget,
  });

  const id = `cnt_${crypto.randomBytes(6).toString("hex")}`;
  const now = new Date().toISOString();
  const db = getDb();
  db.prepare(
    `INSERT INTO content_items (
      id, discovery_key, content_type, platform_target, headline, supporting_stat,
      caption, hashtags, entity_title, entity_artist, dsp, chart_name,
      measurement_period, data_timestamp, source_label, verification_status,
      editorial_angle, graphic_url, target_url, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)`
  ).run(
    id,
    match.discoveryKey,
    match.category,
    platformTarget,
    headline,
    match.supportingStat,
    caption,
    hashtags,
    match.entityTitle,
    match.entityArtist,
    match.dsp,
    match.chartName,
    match.measurementPeriod,
    match.dataTimestamp,
    match.sourceLabel,
    match.verificationStatus,
    match.editorialAngle,
    graphicUrl,
    match.targetUrl,
    now,
    now
  );

  await logAdminAction({
    actor: auth.actor,
    action: "content_draft_created",
    resourceType: "content_item",
    resourceId: id,
    payload: { discoveryKey: match.discoveryKey, platformTarget },
  });

  const created = db.prepare("SELECT * FROM content_items WHERE id = ?").get(id);
  return NextResponse.json({ ok: true, item: created });
}

export async function PATCH(request: NextRequest) {
  const auth = await verifyAdminRequest(request, "data_curator");
  if (!auth.ok) return auth.response;

  const body = (await request.json()) as {
    id?: string;
    caption?: string;
    hashtags?: string;
    headline?: string;
    status?: "draft" | "pending_approval" | "approved" | "scheduled" | "published";
    scheduledFor?: string | null;
  };

  if (!body.id) {
    return NextResponse.json({ ok: false, error: "Missing content item id" }, { status: 400 });
  }

  const db = getDb();
  const existing = db.prepare("SELECT * FROM content_items WHERE id = ?").get(body.id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Content item not found" }, { status: 404 });
  }

  const nextStatus = body.status || String(existing.status);
  // Enforce approval gate: cannot schedule or publish unapproved content
  if (
    (nextStatus === "scheduled" || nextStatus === "published") &&
    existing.status !== "approved" &&
    existing.status !== "scheduled"
  ) {
    return NextResponse.json(
      { ok: false, error: "Administrator approval is required before scheduling or publishing." },
      { status: 403 }
    );
  }

  const now = new Date().toISOString();
  const approvedBy =
    nextStatus === "approved" ? auth.actor.email : (existing.approved_by as string | null);
  const approvedAt =
    nextStatus === "approved" ? now : (existing.approved_at as string | null);

  db.prepare(
    `UPDATE content_items
     SET headline = ?, caption = ?, hashtags = ?, status = ?,
         approved_by = ?, approved_at = ?, scheduled_for = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    body.headline !== undefined ? body.headline.trim() : String(existing.headline),
    body.caption !== undefined ? body.caption.trim() : String(existing.caption),
    body.hashtags !== undefined ? body.hashtags.trim() : String(existing.hashtags),
    nextStatus,
    approvedBy,
    approvedAt,
    body.scheduledFor !== undefined ? body.scheduledFor : (existing.scheduled_for as string | null),
    now,
    body.id
  );

  await logAdminAction({
    actor: auth.actor,
    action: `content_${nextStatus}`,
    resourceType: "content_item",
    resourceId: body.id,
  });

  const updated = db.prepare("SELECT * FROM content_items WHERE id = ?").get(body.id);
  return NextResponse.json({ ok: true, item: updated });
}

export async function DELETE(request: NextRequest) {
  const auth = await verifyAdminRequest(request, "data_curator");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 });
  }

  const db = getDb();
  db.prepare("DELETE FROM content_items WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}
