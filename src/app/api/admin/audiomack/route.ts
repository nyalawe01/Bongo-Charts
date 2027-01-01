import { verifyAdminRequest } from "@/lib/admin-auth";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getRedisClient } from "@/lib/redis";
import {
  fetchAudiomackArtistProfile,
  normalizeAudiomackSlug,
} from "@/lib/connectors/audiomack";

interface TrackedArtistRecord {
  slug: string;
  name: string;
  profileUrl: string;
  songsFound: number;
  albumsFound: number;
  addedAt: string;
}

function ensureTable() {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS audiomack_tracked_artists (
      slug TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      profile_url TEXT NOT NULL,
      songs_found INTEGER NOT NULL DEFAULT 0,
      albums_found INTEGER NOT NULL DEFAULT 0,
      added_at TEXT NOT NULL
    );
  `);
  return db;
}

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request, "read_only");
  if (!auth.ok) return auth.response;

  const map = new Map<string, TrackedArtistRecord>();

  try {
    const redis = getRedisClient();
    if (redis) {
      const raw = await redis.hgetall<Record<string, string>>("bongo:audiomack:artists");
      if (raw) {
        for (const [slug, val] of Object.entries(raw)) {
          try {
            const parsed = typeof val === "string" ? JSON.parse(val) : val;
            map.set(slug, parsed as TrackedArtistRecord);
          } catch {
            // ignore malformed
          }
        }
      }
    }
  } catch (err) {
    console.error("[audiomack-admin] Redis read warning:", err);
  }

  try {
    const db = ensureTable();
    const rows = db
      .prepare(
        `SELECT slug, name, profile_url, songs_found, albums_found, added_at
         FROM audiomack_tracked_artists ORDER BY added_at DESC`
      )
      .all() as Array<{
      slug: string;
      name: string;
      profile_url: string;
      songs_found: number;
      albums_found: number;
      added_at: string;
    }>;

    for (const r of rows) {
      if (!map.has(r.slug)) {
        map.set(r.slug, {
          slug: r.slug,
          name: r.name,
          profileUrl: r.profile_url,
          songsFound: r.songs_found,
          albumsFound: r.albums_found,
          addedAt: r.added_at,
        });
      }
    }
  } catch (err) {
    console.error("[audiomack-admin] SQLite read warning:", err);
  }

  return NextResponse.json({
    ok: true,
    count: map.size,
    artists: Array.from(map.values()),
  });
}

export async function POST(request: Request) {
  const auth = await verifyAdminRequest(request, "data_curator");
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as { profileUrl?: string };
    const slug = normalizeAudiomackSlug(body?.profileUrl || "");
    if (!slug) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Please enter a valid Audiomack artist profile URL (e.g., https://audiomack.com/diamondplatnumz) or username.",
        },
        { status: 400 }
      );
    }

    const catalog = await fetchAudiomackArtistProfile(slug);
    const record: TrackedArtistRecord = {
      slug: catalog.slug,
      name: catalog.name,
      profileUrl: catalog.profileUrl,
      songsFound: catalog.songs.length,
      albumsFound: catalog.albums.length,
      addedAt: new Date().toISOString(),
    };

    try {
      const db = ensureTable();
      db.prepare(
        `INSERT INTO audiomack_tracked_artists (slug, name, profile_url, songs_found, albums_found, added_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(slug) DO UPDATE SET
           name = excluded.name,
           songs_found = excluded.songs_found,
           albums_found = excluded.albums_found`
      ).run(
        record.slug,
        record.name,
        record.profileUrl,
        record.songsFound,
        record.albumsFound,
        record.addedAt
      );
    } catch (err) {
      console.error("[audiomack-admin] SQLite write warning:", err);
    }

    try {
      const redis = getRedisClient();
      if (redis) {
        await redis.hset("bongo:audiomack:artists", {
          [record.slug]: JSON.stringify(record),
        });
      }
    } catch (err) {
      console.error("[audiomack-admin] Redis write warning:", err);
    }

    return NextResponse.json({
      ok: true,
      artist: record,
      message: `Added ${record.name} (${record.songsFound} songs, ${record.albumsFound} albums detected).`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to fetch Audiomack artist profile.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await verifyAdminRequest(request, "chart_admin");
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const slug = normalizeAudiomackSlug(searchParams.get("slug") || "");
    if (!slug) {
      return NextResponse.json({ ok: false, error: "Missing slug" }, { status: 400 });
    }

    try {
      const db = ensureTable();
      db.prepare(`DELETE FROM audiomack_tracked_artists WHERE slug = ?`).run(slug);
    } catch {
      // ignore
    }

    try {
      const redis = getRedisClient();
      if (redis) {
        await redis.hdel("bongo:audiomack:artists", slug);
      }
    } catch {
      // ignore
    }

    return NextResponse.json({ ok: true, removed: slug });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Delete failed" },
      { status: 500 }
    );
  }
}
