import { verifyAdminRequest } from "@/lib/admin-auth";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { normalizeArtistName, slugify } from "@/lib/normalize";
import {
  extractSpotifyIdFromInput,
  fetchSpotifyArtistCatalog,
  hasSpotifyCredentials,
  resolveSpotifyOembed,
} from "@/lib/connectors/spotify";
import { parseYouTubeChannelInput } from "@/lib/connectors/youtube";
import { recomputeChartsForWeek } from "@/lib/pipeline";

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req, "read_only");
  if (!auth.ok) return auth.response;

  const db = getDb();
  const { searchParams } = new URL(req.url);
  const filter = searchParams.get("filter") || "tanzanian";
  const q = (searchParams.get("q") || "").trim().toLowerCase();

  let sql = `
    SELECT
      a.*,
      (SELECT COUNT(*) FROM songs s WHERE s.primary_artist_id = a.id) as song_count,
      (SELECT COUNT(*) FROM albums al WHERE al.primary_artist_id = a.id) as album_count
    FROM artists a
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (filter === "tanzanian") {
    sql += " AND a.is_tanzanian = 1";
  } else if (filter === "unverified") {
    sql += " AND a.verified_by_admin = 0";
  } else if (filter === "non_tz") {
    sql += " AND a.is_tanzanian = 0";
  }

  if (q) {
    sql += " AND LOWER(a.name) LIKE ?";
    params.push(`%${q}%`);
  }

  sql += " ORDER BY song_count DESC, a.verified_by_admin DESC, a.name ASC LIMIT 250";

  const artists = db.prepare(sql).all(...params).map((row) => ({
    ...row,
    genres: JSON.parse(String(row.genres || "[]")),
  }));

  return NextResponse.json({ artists });
}

export async function POST(req: NextRequest) {
  const auth = await verifyAdminRequest(req, "data_curator");
  if (!auth.ok) return auth.response;

  const db = getDb();
  const body = (await req.json()) as {
    name?: string;
    spotifyInput?: string;
    youtubeInput?: string;
    isTanzanian?: boolean;
    countryCode?: string;
  };

  let artistName = (body.name || "").trim();
  let spotifyId: string | null = null;
  let imageUrl: string | null = null;
  let followers: number | null = null;
  let popularity: number | null = null;
  let genres: string[] = [];

  if (body.spotifyInput?.trim()) {
    const parsedSp = extractSpotifyIdFromInput(body.spotifyInput);
    if (parsedSp.type === "artist") spotifyId = parsedSp.id;

    if (hasSpotifyCredentials()) {
      const cat = await fetchSpotifyArtistCatalog(body.spotifyInput);
      if (cat) {
        artistName = artistName || cat.artist.name;
        spotifyId = cat.artist.spotifyId;
        imageUrl = cat.artist.imageUrl;
        followers = cat.artist.followers;
        popularity = cat.artist.popularity;
        genres = cat.artist.genres;
      }
    } else if (body.spotifyInput.includes("open.spotify.com/")) {
      const oembed = await resolveSpotifyOembed(body.spotifyInput.trim());
      if (oembed) {
        artistName = artistName || oembed.title;
        imageUrl = oembed.thumbnailUrl;
      }
    }
  }

  if (!artistName) {
    return NextResponse.json(
      { ok: false, error: "Artist name or valid Spotify URL is required" },
      { status: 400 }
    );
  }

  const yt = parseYouTubeChannelInput(body.youtubeInput || "");
  const norm = normalizeArtistName(artistName);
  const now = new Date().toISOString();
  const isTz = body.isTanzanian !== false ? 1 : 0;
  const country = body.countryCode || (isTz ? "TZ" : "INTL");

  const existing = db
    .prepare("SELECT id FROM artists WHERE normalized_name = ? LIMIT 1")
    .get(norm) as { id: string } | undefined;

  let artistId: string;
  if (existing) {
    artistId = existing.id;
    db.prepare(
      `UPDATE artists
       SET name = ?, is_tanzanian = ?, country_code = ?,
           spotify_id = COALESCE(?, spotify_id),
           youtube_channel_id = COALESCE(?, youtube_channel_id),
           youtube_handle = COALESCE(?, youtube_handle),
           image_url = COALESCE(?, image_url),
           spotify_followers = COALESCE(?, spotify_followers),
           spotify_popularity = COALESCE(?, spotify_popularity),
           verified_by_admin = 1, updated_at = ?
       WHERE id = ?`
    ).run(
      artistName,
      isTz,
      country,
      spotifyId,
      yt.channelId,
      yt.handle,
      imageUrl,
      followers,
      popularity,
      now,
      artistId
    );
  } else {
    artistId = `art_${slugify(artistName)}`;
    db.prepare(
      `INSERT INTO artists (
        id, name, normalized_name, is_tanzanian, country_code,
        spotify_id, youtube_channel_id, youtube_handle, image_url,
        spotify_followers, spotify_popularity, genres, verified_by_admin,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(
      artistId,
      artistName,
      norm,
      isTz,
      country,
      spotifyId,
      yt.channelId,
      yt.handle,
      imageUrl,
      followers,
      popularity,
      JSON.stringify(genres),
      now,
      now
    );
  }

  // Cascade Tanzanian eligibility to this artist's songs & albums
  db.prepare("UPDATE songs SET is_tanzanian = ?, updated_at = ? WHERE primary_artist_id = ?").run(
    isTz,
    now,
    artistId
  );
  db.prepare("UPDATE albums SET is_tanzanian = ?, updated_at = ? WHERE primary_artist_id = ?").run(
    isTz,
    now,
    artistId
  );

  recomputeChartsForWeek(db);

  return NextResponse.json({ ok: true, artistId });
}

export async function PATCH(req: NextRequest) {
  const auth = await verifyAdminRequest(req, "data_curator");
  if (!auth.ok) return auth.response;

  const db = getDb();
  const body = (await req.json()) as {
    id: string;
    isTanzanian?: boolean;
    youtubeInput?: string;
    spotifyInput?: string;
  };
  if (!body.id) {
    return NextResponse.json({ ok: false, error: "Missing artist id" }, { status: 400 });
  }

  const now = new Date().toISOString();
  if (typeof body.isTanzanian === "boolean") {
    const isTz = body.isTanzanian ? 1 : 0;
    db.prepare(
      `UPDATE artists
       SET is_tanzanian = ?, country_code = ?, verified_by_admin = 1, updated_at = ?
       WHERE id = ?`
    ).run(isTz, isTz ? "TZ" : "INTL", now, body.id);

    db.prepare(
      "UPDATE songs SET is_tanzanian = ?, updated_at = ? WHERE primary_artist_id = ?"
    ).run(isTz, now, body.id);
    db.prepare(
      "UPDATE albums SET is_tanzanian = ?, updated_at = ? WHERE primary_artist_id = ?"
    ).run(isTz, now, body.id);
  }

  if (typeof body.youtubeInput === "string") {
    const yt = parseYouTubeChannelInput(body.youtubeInput);
    db.prepare(
      `UPDATE artists
       SET youtube_channel_id = ?, youtube_handle = ?, verified_by_admin = 1, updated_at = ?
       WHERE id = ?`
    ).run(yt.channelId, yt.handle, now, body.id);
  }

  if (typeof body.spotifyInput === "string" && body.spotifyInput.trim()) {
    const sp = extractSpotifyIdFromInput(body.spotifyInput);
    let imageUrl: string | null = null;
    if (body.spotifyInput.includes("open.spotify.com/")) {
      const oem = await resolveSpotifyOembed(body.spotifyInput);
      imageUrl = oem?.thumbnailUrl ?? null;
    }
    db.prepare(
      `UPDATE artists
       SET spotify_id = ?, image_url = COALESCE(?, image_url), verified_by_admin = 1, updated_at = ?
       WHERE id = ?`
    ).run(sp.id, imageUrl, now, body.id);
  }

  recomputeChartsForWeek(db);
  return NextResponse.json({ ok: true });
}
