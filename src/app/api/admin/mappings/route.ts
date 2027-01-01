import { verifyAdminRequest } from "@/lib/admin-auth";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { recomputeChartsForWeek } from "@/lib/pipeline";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getRedisClient } from "@/lib/redis";

type Db = ReturnType<typeof getDb>;

interface LocalMappingRow {
  id: string;
  dsp: string;
  entity_type: string;
  external_key: string;
  external_id: string | null;
  external_title: string;
  external_artist: string;
  external_url: string | null;
  artwork_url: string | null;
  canonical_id: string | null;
  confidence: number;
  match_reason: string;
  status: string;
  reviewed_at: string | null;
  updated_at: string;
}

interface StoredDecision {
  status: string;
  canonicalId?: string | null;
  dsp?: string;
  externalKey?: string;
  updatedAt: string;
}

const REDIS_DECISIONS_KEY = "bongo:mapping_decisions";

/**
 * Hydrate local ephemeral SQLite dsp_mappings with persisted curator decisions
 * from Supabase PostgreSQL and Upstash Redis so approved/rejected items never
 * reappear on serverless cold starts.
 */
async function hydrateMappingDecisions(db: Db): Promise<void> {
  const applyByKey = db.prepare(
    `UPDATE dsp_mappings
     SET status = ?,
         canonical_id = COALESCE(?, canonical_id),
         reviewed_at = COALESCE(reviewed_at, ?),
         updated_at = ?
     WHERE dsp = ? AND external_key = ? AND status != ?`
  );
  const applyById = db.prepare(
    `UPDATE dsp_mappings
     SET status = ?,
         canonical_id = COALESCE(?, canonical_id),
         reviewed_at = COALESCE(reviewed_at, ?),
         updated_at = ?
     WHERE id = ? AND status != ?`
  );

  // 1. Hydrate from Supabase public.dsp_mappings
  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("dsp_mappings")
        .select("dsp, external_key, canonical_id, mapping_status, approved_at, updated_at")
        .in("mapping_status", ["approved", "rejected"]);

      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const ts = row.approved_at || row.updated_at || new Date().toISOString();
          applyByKey.run(
            row.mapping_status,
            row.canonical_id || null,
            ts,
            ts,
            row.dsp,
            row.external_key,
            row.mapping_status
          );
        }
      }
    } catch {
      // Non-fatal fallback to Redis / SQLite
    }
  }

  // 2. Hydrate from Redis hash
  const redis = getRedisClient();
  if (redis) {
    try {
      const all = await redis.hgetall<Record<string, StoredDecision | string>>(REDIS_DECISIONS_KEY);
      if (all && typeof all === "object") {
        for (const [key, raw] of Object.entries(all)) {
          const dec: StoredDecision | null =
            typeof raw === "string"
              ? (JSON.parse(raw) as StoredDecision)
              : raw && typeof raw === "object"
                ? raw
                : null;
          if (!dec || !dec.status) continue;
          const ts = dec.updatedAt || new Date().toISOString();
          if (dec.dsp && dec.externalKey) {
            applyByKey.run(
              dec.status,
              dec.canonicalId || null,
              ts,
              ts,
              dec.dsp,
              dec.externalKey,
              dec.status
            );
          } else {
            applyById.run(dec.status, dec.canonicalId || null, ts, ts, key, dec.status);
          }
        }
      }
    } catch {
      // Non-fatal
    }
  }
}

/**
 * Persist curator approval/rejection decisions to Supabase PostgreSQL + Upstash Redis.
 */
async function persistMappingDecisions(rows: LocalMappingRow[]): Promise<void> {
  if (rows.length === 0) return;

  // 1. Persist to Supabase public.dsp_mappings
  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const payload = rows
        .filter((r) => Boolean(r.canonical_id))
        .map((r) => ({
          dsp: r.dsp,
          entity_type: r.entity_type,
          external_key: r.external_key,
          external_id: r.external_id || r.external_key,
          external_title: r.external_title,
          external_artist: r.external_artist,
          external_url: r.external_url,
          artwork_url: r.artwork_url,
          canonical_id: r.canonical_id as string,
          match_confidence: Math.min(1, Math.max(0, Number(r.confidence || 0))),
          mapping_status: r.status,
          reason: r.match_reason || "Reviewed by Admin",
          approved_by: "admin",
          approved_at: r.reviewed_at || r.updated_at,
          updated_at: r.updated_at,
        }));

      if (payload.length > 0) {
        await supabase
          .from("dsp_mappings")
          .upsert(payload, { onConflict: "dsp,external_key" });
      }
    } catch {
      // Non-fatal; Redis backup below still persists
    }
  }

  // 2. Persist to Redis hash
  const redis = getRedisClient();
  if (redis) {
    try {
      const entries: Record<string, StoredDecision> = {};
      for (const r of rows) {
        entries[`${r.dsp}::${r.external_key}`] = {
          status: r.status,
          canonicalId: r.canonical_id,
          dsp: r.dsp,
          externalKey: r.external_key,
          updatedAt: r.updated_at,
        };
      }
      await redis.hset(REDIS_DECISIONS_KEY, entries);
    } catch {
      // Non-fatal
    }
  }
}

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req, "read_only");
  if (!auth.ok) return auth.response;

  const db = getDb();
  await hydrateMappingDecisions(db);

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
  const auth = await verifyAdminRequest(req, "data_curator");
  if (!auth.ok) return auth.response;

  const db = getDb();
  await hydrateMappingDecisions(db);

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
    const toApprove = db
      .prepare(
        `SELECT * FROM dsp_mappings WHERE status = 'pending' AND confidence >= ?`
      )
      .all(threshold) as unknown as LocalMappingRow[];

    const res = db
      .prepare(
        `UPDATE dsp_mappings
         SET status = 'approved', reviewed_at = ?, updated_at = ?
         WHERE status = 'pending' AND confidence >= ?`
      )
      .run(now, now, threshold);

    const updatedRows = toApprove.map((r) => ({
      ...r,
      status: "approved",
      reviewed_at: now,
      updated_at: now,
    }));
    await persistMappingDecisions(updatedRows);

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

  const updatedRow = db
    .prepare(`SELECT * FROM dsp_mappings WHERE id = ? LIMIT 1`)
    .get(body.id) as unknown as LocalMappingRow | undefined;

  if (updatedRow) {
    await persistMappingDecisions([updatedRow]);
  }

  recomputeChartsForWeek(db);
  return NextResponse.json({ ok: true });
}
