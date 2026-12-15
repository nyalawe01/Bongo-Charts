import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { recomputeChartsForWeek } from "@/lib/pipeline";

export async function GET(req: NextRequest) {
  const db = getDb();
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || "pending";
  const dsp = searchParams.get("dsp") || "all";
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const pageSize = Math.min(
    50,
    Math.max(10, parseInt(searchParams.get("pageSize") || "25", 10) || 25)
  );
  const offset = (page - 1) * pageSize;

  let whereSql = " WHERE 1=1";
  const params: unknown[] = [];

  if (status !== "all") {
    whereSql += " AND m.status = ?";
    params.push(status);
  }
  if (dsp !== "all") {
    whereSql += " AND m.dsp = ?";
    params.push(dsp);
  }
  if (q) {
    whereSql +=
      " AND (LOWER(m.external_title) LIKE ? OR LOWER(m.external_artist) LIKE ?)";
    params.push(`%${q}%`, `%${q}%`);
  }

  const countRow = db
    .prepare(`SELECT COUNT(*) as total FROM dsp_mappings m ${whereSql}`)
    .get(...params) as { total: number };
  const total = countRow?.total ?? 0;

  const sql = `
    SELECT
      m.*,
      CASE
        WHEN m.entity_type = 'song' THEN s.title
        WHEN m.entity_type = 'album' THEN al.title
      END as canonical_title,
      CASE
        WHEN m.entity_type = 'song' THEN s.artist_credit
        WHEN m.entity_type = 'album' THEN al.artist_credit
      END as canonical_artist,
      CASE
        WHEN m.entity_type = 'song' THEN s.is_tanzanian
        WHEN m.entity_type = 'album' THEN al.is_tanzanian
      END as canonical_is_tanzanian,
      CASE
        WHEN m.entity_type = 'song' THEN s.isrc
        ELSE NULL
      END as canonical_isrc
    FROM dsp_mappings m
    LEFT JOIN songs s ON m.entity_type = 'song' AND m.canonical_id = s.id
    LEFT JOIN albums al ON m.entity_type = 'album' AND m.canonical_id = al.id
    ${whereSql}
    ORDER BY COALESCE(s.is_tanzanian, al.is_tanzanian, 0) DESC, m.confidence DESC, m.updated_at DESC
    LIMIT ? OFFSET ?
  `;

  const mappings = db.prepare(sql).all(...params, pageSize, offset);

  const canonicalSongs = db
    .prepare(
      "SELECT id, title, artist_credit, is_tanzanian FROM songs ORDER BY is_tanzanian DESC, title ASC LIMIT 300"
    )
    .all();
  const canonicalAlbums = db
    .prepare(
      "SELECT id, title, artist_credit, is_tanzanian FROM albums ORDER BY is_tanzanian DESC, title ASC LIMIT 200"
    )
    .all();

  return NextResponse.json({
    mappings,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    canonicalSongs,
    canonicalAlbums,
  });
}

export async function PATCH(req: NextRequest) {
  const db = getDb();
  const body = (await req.json()) as {
    action?: "single" | "bulk_approve";
    id?: string;
    status?: "approved" | "rejected" | "pending";
    canonicalId?: string;
    minConfidence?: number;
  };
  const now = new Date().toISOString();

  if (body.action === "bulk_approve") {
    const threshold = body.minConfidence ?? 0.95;
    const res = db
      .prepare(
        `UPDATE dsp_mappings
         SET status = 'approved', reviewed_at = ?, updated_at = ?
         WHERE status = 'pending' AND confidence >= ?`
      )
      .run(now, now, threshold);
    recomputeChartsForWeek(db);
    return NextResponse.json({ ok: true, approvedCount: res.changes });
  }

  if (!body.id || !body.status) {
    return NextResponse.json(
      { ok: false, error: "Missing mapping id or target status" },
      { status: 400 }
    );
  }

  if (body.canonicalId) {
    db.prepare(
      `UPDATE dsp_mappings
       SET status = ?, canonical_id = ?, confidence = 1.0,
           match_reason = 'Manually verified & remapped by Admin',
           reviewed_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(body.status, body.canonicalId, now, now, body.id);
  } else {
    db.prepare(
      `UPDATE dsp_mappings
       SET status = ?, reviewed_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(body.status, now, now, body.id);
  }

  recomputeChartsForWeek(db);
  return NextResponse.json({ ok: true });
}
