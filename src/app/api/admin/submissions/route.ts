import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { logAdminAction, verifyAdminRequest } from "@/lib/admin-auth";
import { normalizeArtistName } from "@/lib/normalize";
import {
  DSP_KEYS,
  SOCIAL_KEYS,
  type DspKey,
  type SocialKey,
  extractAppleArtistId,
  extractAudiomackSlug,
  extractDeezerArtistId,
  extractSocialHandle,
  extractSpotifyArtistId,
  extractYoutubeInfo,
  validateSubmissionLinks,
} from "@/lib/submission-validator";

interface SubmissionRow {
  id: number;
  role: "artist" | "creator";
  full_name: string;
  email: string;
  phone: string;
  stage_name: string;
  social_links_json: string;
  dsp_links_json: string;
  notes: string | null;
  status: "pending" | "flagged" | "approved" | "rejected";
  validation_json: string;
  flagged_count: number;
  admin_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  connected_entity_id: string | null;
  created_at: string;
  updated_at: string | null;
}

function safeParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function sanitizeLinks<K extends string>(
  raw: unknown,
  allowedKeys: readonly K[]
): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  if (!raw || typeof raw !== "object") return out;
  const obj = raw as Record<string, unknown>;
  for (const key of allowedKeys) {
    const val = String(obj[key] ?? "").trim();
    if (!val) continue;
    out[key] = val.slice(0, 300);
  }
  return out;
}

function makeSlugId(prefix: string, name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${prefix}_${base || "entry"}_${rand}`;
}

function mapSubmission(r: SubmissionRow) {
  return {
    id: r.id,
    role: r.role,
    fullName: r.full_name,
    email: r.email,
    phone: r.phone,
    stageName: r.stage_name,
    socialLinks: safeParse<Partial<Record<SocialKey, string>>>(r.social_links_json, {}),
    dspLinks: safeParse<Partial<Record<DspKey, string>>>(r.dsp_links_json, {}),
    notes: r.notes,
    status: r.status,
    validation: safeParse<Record<string, unknown>>(r.validation_json, {}),
    flaggedCount: r.flagged_count || 0,
    adminNotes: r.admin_notes,
    reviewedBy: r.reviewed_by,
    reviewedAt: r.reviewed_at,
    connectedEntityId: r.connected_entity_id,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function GET(request: NextRequest) {
  const auth = await verifyAdminRequest(request, "read_only");
  if (!auth.ok) return auth.response;

  const db = getDb();
  const statusFilter = (new URL(request.url).searchParams.get("status") || "all").toLowerCase();

  const countRows = db
    .prepare("SELECT status, COUNT(*) AS c FROM profile_submissions GROUP BY status")
    .all() as Array<{ status: string; c: number }>;

  const counts = { all: 0, pending: 0, flagged: 0, approved: 0, rejected: 0 };
  for (const r of countRows) {
    counts.all += r.c;
    if (r.status === "pending") counts.pending = r.c;
    else if (r.status === "flagged") counts.flagged = r.c;
    else if (r.status === "approved") counts.approved = r.c;
    else if (r.status === "rejected") counts.rejected = r.c;
  }

  const rows = (
    ["pending", "flagged", "approved", "rejected"].includes(statusFilter)
      ? db
          .prepare(
            "SELECT * FROM profile_submissions WHERE status = ? ORDER BY created_at DESC LIMIT 200"
          )
          .all(statusFilter)
      : db
          .prepare(
            `SELECT * FROM profile_submissions
             ORDER BY CASE status WHEN 'flagged' THEN 0 WHEN 'pending' THEN 1 WHEN 'approved' THEN 2 ELSE 3 END,
                      created_at DESC
             LIMIT 200`
          )
          .all()
  ) as unknown as SubmissionRow[];

  return NextResponse.json({
    ok: true,
    counts,
    submissions: rows.map(mapSubmission),
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await verifyAdminRequest(request, "data_curator");
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      id?: number;
      action?: "recheck" | "flag" | "reject" | "approve_and_connect";
      stageName?: string;
      socialLinks?: Record<string, unknown>;
      dspLinks?: Record<string, unknown>;
      adminNotes?: string;
    };

    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ ok: false, error: "Invalid submission ID." }, { status: 400 });
    }

    const db = getDb();
    const row = db
      .prepare("SELECT * FROM profile_submissions WHERE id = ?")
      .get(id) as unknown as SubmissionRow | undefined;

    if (!row) {
      return NextResponse.json({ ok: false, error: "Submission not found." }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    const stageName = body.stageName !== undefined ? String(body.stageName).trim() || row.stage_name : row.stage_name;
    const socialLinks =
      body.socialLinks !== undefined
        ? sanitizeLinks(body.socialLinks, SOCIAL_KEYS)
        : safeParse<Partial<Record<SocialKey, string>>>(row.social_links_json, {});
    // Strict separation: content creators never persist DSP links
    const dspLinks =
      row.role === "artist"
        ? body.dspLinks !== undefined
          ? sanitizeLinks(body.dspLinks, DSP_KEYS)
          : safeParse<Partial<Record<DspKey, string>>>(row.dsp_links_json, {})
        : {};
    const adminNotes =
      body.adminNotes !== undefined ? String(body.adminNotes).trim().slice(0, 1500) || null : row.admin_notes;

    if (body.action === "recheck") {
      const validation = await validateSubmissionLinks(row.role, socialLinks, dspLinks);
      const nextStatus =
        row.status === "approved" || row.status === "rejected"
          ? row.status
          : validation.flaggedCount > 0
          ? "flagged"
          : "pending";
      db.prepare(
        `UPDATE profile_submissions
         SET stage_name = ?, social_links_json = ?, dsp_links_json = ?,
             validation_json = ?, flagged_count = ?, status = ?, admin_notes = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        stageName,
        JSON.stringify(socialLinks),
        JSON.stringify(dspLinks),
        JSON.stringify(validation.results),
        validation.flaggedCount,
        nextStatus,
        adminNotes,
        nowIso,
        id
      );
      const updated = db.prepare("SELECT * FROM profile_submissions WHERE id = ?").get(id) as unknown as SubmissionRow;
      return NextResponse.json({ ok: true, submission: mapSubmission(updated) });
    }

    if (body.action === "flag") {
      db.prepare(
        `UPDATE profile_submissions
         SET status = 'flagged', stage_name = ?, social_links_json = ?, dsp_links_json = ?,
             admin_notes = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        stageName,
        JSON.stringify(socialLinks),
        JSON.stringify(dspLinks),
        adminNotes,
        auth.actor.email,
        nowIso,
        nowIso,
        id
      );
      await logAdminAction({
        actor: auth.actor,
        action: "flag_submission",
        resourceType: "profile_submission",
        resourceId: String(id),
        payload: { stageName, adminNotes },
      });
      const updated = db.prepare("SELECT * FROM profile_submissions WHERE id = ?").get(id) as unknown as SubmissionRow;
      return NextResponse.json({ ok: true, submission: mapSubmission(updated) });
    }

    if (body.action === "reject") {
      db.prepare(
        `UPDATE profile_submissions
         SET status = 'rejected', admin_notes = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
         WHERE id = ?`
      ).run(adminNotes, auth.actor.email, nowIso, nowIso, id);
      await logAdminAction({
        actor: auth.actor,
        action: "reject_submission",
        resourceType: "profile_submission",
        resourceId: String(id),
        payload: { stageName, adminNotes },
      });
      const updated = db.prepare("SELECT * FROM profile_submissions WHERE id = ?").get(id) as unknown as SubmissionRow;
      return NextResponse.json({ ok: true, submission: mapSubmission(updated) });
    }

    if (body.action === "approve_and_connect") {
      // Re-validate first so stored validation reflects any admin edits
      const validation = await validateSubmissionLinks(row.role, socialLinks, dspLinks);
      let connectedId = "";

      if (row.role === "artist") {
        const normName = normalizeArtistName(stageName);
        const spotifyId = dspLinks.spotify ? extractSpotifyArtistId(dspLinks.spotify) : null;
        const appleId = dspLinks.apple_music ? extractAppleArtistId(dspLinks.apple_music) : null;
        const deezerId = dspLinks.deezer ? extractDeezerArtistId(dspLinks.deezer) : null;
        const audiomackSlug = dspLinks.audiomack ? extractAudiomackSlug(dspLinks.audiomack) : null;
        const yt = socialLinks.youtube ? extractYoutubeInfo(socialLinks.youtube) : { channelId: null, handle: null };

        const existing = db
          .prepare("SELECT id, spotify_id, apple_artist_id, youtube_channel_id, youtube_handle, deezer_artist_id FROM artists WHERE normalized_name = ? LIMIT 1")
          .get(normName) as
          | {
              id: string;
              spotify_id: string | null;
              apple_artist_id: string | null;
              youtube_channel_id: string | null;
              youtube_handle: string | null;
              deezer_artist_id: string | null;
            }
          | undefined;

        if (existing) {
          connectedId = existing.id;
          db.prepare(
            `UPDATE artists
             SET is_tanzanian = 1,
                 verified_by_admin = 1,
                 spotify_id = COALESCE(?, spotify_id),
                 apple_artist_id = COALESCE(?, apple_artist_id),
                 youtube_channel_id = COALESCE(?, youtube_channel_id),
                 youtube_handle = COALESCE(?, youtube_handle),
                 deezer_artist_id = COALESCE(?, deezer_artist_id),
                 updated_at = ?
             WHERE id = ?`
          ).run(
            spotifyId,
            appleId,
            yt.channelId,
            yt.handle,
            deezerId,
            nowIso,
            existing.id
          );
        } else {
          connectedId = makeSlugId("art", stageName);
          db.prepare(
            `INSERT INTO artists (
              id, name, normalized_name, is_tanzanian, country_code,
              spotify_id, apple_artist_id, youtube_channel_id, youtube_handle, deezer_artist_id,
              verified_by_admin, created_at, updated_at
            ) VALUES (?, ?, ?, 1, 'TZ', ?, ?, ?, ?, ?, 1, ?, ?)`
          ).run(
            connectedId,
            stageName,
            normName,
            spotifyId,
            appleId,
            yt.channelId,
            yt.handle,
            deezerId,
            nowIso,
            nowIso
          );
        }

        // Upsert approved DSP mappings for every valid/non-invalid submitted DSP link
        const upsertMap = db.prepare(`
          INSERT INTO dsp_mappings (
            id, dsp, entity_type, external_key, external_id, external_title, external_artist,
            external_url, canonical_id, confidence, match_reason, status, reviewed_at, created_at, updated_at
          ) VALUES (?, ?, 'artist', ?, ?, ?, ?, ?, ?, 1.0, 'admin_approved_submission', 'approved', ?, ?, ?)
          ON CONFLICT(dsp, entity_type, external_key) DO UPDATE SET
            external_id = excluded.external_id,
            external_url = excluded.external_url,
            canonical_id = excluded.canonical_id,
            status = 'approved',
            reviewed_at = excluded.reviewed_at,
            updated_at = excluded.updated_at
        `);

        for (const key of DSP_KEYS) {
          const rawUrl = dspLinks[key];
          if (!rawUrl) continue;
          const vr = validation.results[key];
          if (vr?.status === "invalid") continue; // Never bind an invalid link
          const canonicalUrl = vr?.normalizedUrl || rawUrl;
          const extId =
            key === "spotify"
              ? spotifyId || canonicalUrl
              : key === "apple_music"
              ? appleId || canonicalUrl
              : key === "audiomack"
              ? audiomackSlug || canonicalUrl
              : key === "deezer"
              ? deezerId || canonicalUrl
              : canonicalUrl;
          const extKey = `${key}::artist::${extId}`;
          const mapId = `map_${key}_${connectedId}_${Math.random().toString(36).slice(2, 6)}`;
          upsertMap.run(mapId, key, extKey, extId, stageName, stageName, canonicalUrl, connectedId, nowIso, nowIso, nowIso);
        }

        // Register Audiomack slug so next automated Audiomack catalog sync tracks this artist
        if (audiomackSlug && validation.results.audiomack?.status !== "invalid") {
          db.prepare(
            `INSERT INTO audiomack_tracked_artists (slug, name, profile_url, songs_found, albums_found, added_at)
             VALUES (?, ?, ?, 0, 0, ?)
             ON CONFLICT(slug) DO UPDATE SET name = excluded.name, profile_url = excluded.profile_url`
          ).run(audiomackSlug, stageName, `https://audiomack.com/${audiomackSlug}`, nowIso);
        }
      } else {
        // Content Creator (social links ONLY)
        const igUser = socialLinks.instagram && validation.results.instagram?.status !== "invalid"
          ? extractSocialHandle(socialLinks.instagram)
          : null;
        const tiktokHandle = socialLinks.tiktok && validation.results.tiktok?.status !== "invalid"
          ? extractSocialHandle(socialLinks.tiktok)
          : null;
        const fbUrl = socialLinks.facebook && validation.results.facebook?.status !== "invalid"
          ? validation.results.facebook?.normalizedUrl || socialLinks.facebook
          : null;
        const yt = socialLinks.youtube && validation.results.youtube?.status !== "invalid"
          ? extractYoutubeInfo(socialLinks.youtube)
          : { channelId: null, handle: null };

        const existing = (
          igUser
            ? db.prepare("SELECT id FROM creators WHERE LOWER(ig_username) = LOWER(?) LIMIT 1").get(igUser)
            : db.prepare("SELECT id FROM creators WHERE LOWER(name) = LOWER(?) LIMIT 1").get(stageName)
        ) as { id: string } | undefined;

        if (existing) {
          connectedId = existing.id;
          db.prepare(
            `UPDATE creators
             SET name = ?,
                 ig_username = COALESCE(?, ig_username),
                 tiktok_handle = COALESCE(?, tiktok_handle),
                 fb_page_url = COALESCE(?, fb_page_url),
                 youtube_channel_id = COALESCE(?, youtube_channel_id),
                 is_tanzanian = 1,
                 active = 1,
                 updated_at = ?
             WHERE id = ?`
          ).run(stageName, igUser, tiktokHandle, fbUrl, yt.channelId, nowIso, existing.id);
        } else {
          connectedId = makeSlugId("crt", igUser || stageName);
          db.prepare(
            `INSERT INTO creators (
              id, name, category, ig_username, tiktok_handle, fb_page_url, youtube_channel_id,
              is_tanzanian, active, created_at, updated_at
            ) VALUES (?, ?, 'Creator', ?, ?, ?, ?, 1, 1, ?, ?)`
          ).run(connectedId, stageName, igUser, tiktokHandle, fbUrl, yt.channelId, nowIso, nowIso);
        }
      }

      db.prepare(
        `UPDATE profile_submissions
         SET status = 'approved',
             stage_name = ?,
             social_links_json = ?,
             dsp_links_json = ?,
             validation_json = ?,
             flagged_count = ?,
             admin_notes = ?,
             connected_entity_id = ?,
             reviewed_by = ?,
             reviewed_at = ?,
             updated_at = ?
         WHERE id = ?`
      ).run(
        stageName,
        JSON.stringify(socialLinks),
        JSON.stringify(dspLinks),
        JSON.stringify(validation.results),
        validation.flaggedCount,
        adminNotes,
        connectedId,
        auth.actor.email,
        nowIso,
        nowIso,
        id
      );

      await logAdminAction({
        actor: auth.actor,
        action: "approve_connect_submission",
        resourceType: row.role === "artist" ? "artist" : "creator",
        resourceId: connectedId,
        payload: { submissionId: id, stageName },
      });

      const updated = db.prepare("SELECT * FROM profile_submissions WHERE id = ?").get(id) as unknown as SubmissionRow;
      return NextResponse.json({
        ok: true,
        connectedId,
        submission: mapSubmission(updated),
      });
    }

    return NextResponse.json({ ok: false, error: "Invalid action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to update submission." },
      { status: 500 }
    );
  }
}
