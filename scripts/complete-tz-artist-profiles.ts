import crypto from "node:crypto";
import { getDb } from "../src/lib/db";
import { normalizeArtistName } from "../src/lib/normalize";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const AUDIOMACK_API_BASE = "https://api.audiomack.com/v1";
const AUDIOMACK_CONSUMER_KEY = process.env.AUDIOMACK_CONSUMER_KEY || "audiomack-web";
const AUDIOMACK_CONSUMER_SECRET =
  process.env.AUDIOMACK_CONSUMER_SECRET || "bd8a07e9f23fbe9d808646b730f89b8e";

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function rfc3986Encode(str: string): string {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function buildAudiomackOAuthHeader(
  method: string,
  baseUrl: string,
  queryParams: Record<string, string>
): string {
  const oauthParams: Record<string, string> = {
    oauth_consumer_key: AUDIOMACK_CONSUMER_KEY,
    oauth_nonce: crypto.randomBytes(12).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_version: "1.0",
  };
  const allParams = { ...queryParams, ...oauthParams };
  const paramStr = Object.keys(allParams)
    .sort()
    .map((k) => `${rfc3986Encode(k)}=${rfc3986Encode(String(allParams[k]))}`)
    .join("&");
  const sigBase = [method.toUpperCase(), rfc3986Encode(baseUrl), rfc3986Encode(paramStr)].join("&");
  const signingKey = `${rfc3986Encode(AUDIOMACK_CONSUMER_SECRET)}&`;
  oauthParams.oauth_signature = crypto
    .createHmac("sha1", signingKey)
    .update(sigBase)
    .digest("base64");
  return (
    "OAuth " +
    Object.keys(oauthParams)
      .sort()
      .map((k) => `${k}="${rfc3986Encode(oauthParams[k])}"`)
      .join(", ")
  );
}

async function fetchJson<T>(url: string, headers?: Record<string, string>): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, ...(headers || {}) },
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function stripNoise(s: string): string {
  return s
    .replace(/\bofficial\b/gi, " ")
    .replace(/\btz\b/gi, " ")
    .replace(/\bmusic\b/gi, " ")
    .replace(/\bvevo\b/gi, " ")
    .replace(/\s*-\s*topic$/i, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isStrictNameMatch(target: string, candidate: string): boolean {
  const t = normalizeArtistName(target);
  const c = normalizeArtistName(candidate);
  if (!t || !c) return false;
  if (t === c) return true;
  if (normalizeArtistName(stripNoise(target)) === normalizeArtistName(stripNoise(candidate))) {
    return true;
  }
  return false;
}

async function resolveAppleArtistId(
  name: string,
  sampleSongs: string[]
): Promise<string | null> {
  const targetNorm = normalizeArtistName(name);
  const cleanName = name.replace(/_/g, " ").trim();

  // Strategy 1: Exact song match (most reliable — avoids foreign artist collisions)
  for (const song of sampleSongs.slice(0, 2)) {
    const q = `${cleanName} ${song}`.trim();
    const data = await fetchJson<{
      results?: Array<{ artistId?: number; artistName?: string; trackName?: string }>;
    }>(
      `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=10&country=tz`
    );
    for (const r of data?.results || []) {
      if (!r.artistId || !r.artistName || !r.trackName) continue;
      if (
        normalizeArtistName(r.artistName) === targetNorm ||
        normalizeArtistName(r.artistName).startsWith(`${targetNorm} `)
      ) {
        const sNorm = normalizeArtistName(song);
        const tNorm = normalizeArtistName(r.trackName);
        if (sNorm && tNorm && (tNorm.includes(sNorm) || sNorm.includes(tNorm))) {
          return String(r.artistId);
        }
      }
    }
    await sleep(60);
  }

  // Strategy 2: Direct musicArtist search in TZ, then US
  for (const country of ["tz", "us"]) {
    const data = await fetchJson<{
      results?: Array<{ artistId?: number; artistName?: string; primaryGenreName?: string }>;
    }>(
      `https://itunes.apple.com/search?term=${encodeURIComponent(cleanName)}&entity=musicArtist&limit=10&country=${country}`
    );
    const exact = (data?.results || []).filter(
      (r) => r.artistId && r.artistName && isStrictNameMatch(cleanName, r.artistName)
    );
    if (exact.length === 1 && exact[0].artistId) {
      return String(exact[0].artistId);
    }
    if (exact.length > 1) {
      const afro = exact.find((e) =>
        /africa|afro|bongo|world|gospel|hip.?hop|pop/i.test(e.primaryGenreName || "")
      );
      if (afro?.artistId) return String(afro.artistId);
    }
    await sleep(60);
  }

  return null;
}

async function resolveYouTubeChannelViaV3(
  name: string,
  sampleSongs: string[],
  apiKey: string
): Promise<{ channelId: string; handle: string | null; avatar: string | null } | null> {
  const cleanName = name.replace(/_/g, " ").trim();

  // Strategy 1: Search for artist's known TZ song video to find their real official channel
  for (const song of sampleSongs.slice(0, 2)) {
    const q = `${cleanName} ${song} official`.trim();
    const res = await fetchJson<{
      items?: Array<{
        snippet?: { channelId?: string; channelTitle?: string; title?: string };
      }>;
    }>(
      `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=5&q=${encodeURIComponent(q)}&key=${encodeURIComponent(apiKey)}`
    );
    for (const item of res?.items || []) {
      const cid = item.snippet?.channelId;
      const chTitle = item.snippet?.channelTitle || "";
      if (!cid || !chTitle) continue;
      if (isStrictNameMatch(cleanName, chTitle) || normalizeArtistName(chTitle).includes(normalizeArtistName(cleanName))) {
        if (/\b(?:tv|media|lyrics|mix|entertainment|records|news|vlog|podcast|channel|clips)\b/i.test(chTitle) && !normalizeArtistName(chTitle).startsWith(normalizeArtistName(cleanName))) {
          continue;
        }
        const ch = await fetchJson<{
          items?: Array<{
            id?: string;
            snippet?: {
              title?: string;
              customUrl?: string;
              thumbnails?: { high?: { url?: string }; default?: { url?: string } };
            };
            statistics?: { viewCount?: string };
          }>;
        }>(
          `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${encodeURIComponent(cid)}&key=${encodeURIComponent(apiKey)}`
        );
        const cItem = ch?.items?.[0];
        if (cItem?.id && Number.parseInt(cItem.statistics?.viewCount || "0", 10) > 0) {
          return {
            channelId: cItem.id,
            handle: cItem.snippet?.customUrl || null,
            avatar:
              cItem.snippet?.thumbnails?.high?.url ||
              cItem.snippet?.thumbnails?.default?.url ||
              null,
          };
        }
      }
    }
    await sleep(60);
  }

  // Strategy 2: Direct channel search
  const chSearch = await fetchJson<{
    items?: Array<{
      id?: { channelId?: string };
      snippet?: { channelId?: string; title?: string; description?: string };
    }>;
  }>(
    `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&maxResults=6&q=${encodeURIComponent(`${cleanName} Tanzania`)}&key=${encodeURIComponent(apiKey)}`
  );
  for (const item of chSearch?.items || []) {
    const cid = item.id?.channelId || item.snippet?.channelId;
    const title = item.snippet?.title || "";
    if (!cid || !isStrictNameMatch(cleanName, title)) continue;
    const ch = await fetchJson<{
      items?: Array<{
        id?: string;
        snippet?: {
          title?: string;
          customUrl?: string;
          thumbnails?: { high?: { url?: string }; default?: { url?: string } };
        };
        statistics?: { viewCount?: string };
      }>;
    }>(
      `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${encodeURIComponent(cid)}&key=${encodeURIComponent(apiKey)}`
    );
    const cItem = ch?.items?.[0];
    if (cItem?.id && Number.parseInt(cItem.statistics?.viewCount || "0", 10) > 0) {
      return {
        channelId: cItem.id,
        handle: cItem.snippet?.customUrl || null,
        avatar:
          cItem.snippet?.thumbnails?.high?.url ||
          cItem.snippet?.thumbnails?.default?.url ||
          null,
      };
    }
  }

  return null;
}

async function resolveAudiomackArtist(
  name: string
): Promise<{ id: string; slug: string; name: string; image: string | null } | null> {
  const cleanName = name.replace(/_/g, " ").trim();
  const baseUrl = `${AUDIOMACK_API_BASE}/search`;
  const qp: Record<string, string> = { q: cleanName, show: "artists", limit: "6" };
  const auth = buildAudiomackOAuthHeader("GET", baseUrl, qp);
  const url = `${baseUrl}?${new URLSearchParams(qp).toString()}`;
  const json = await fetchJson<{
    results?: Array<{
      id?: string | number;
      name?: string;
      url_slug?: string;
      image?: string;
      image_base?: string;
      verified?: string | boolean;
    }>;
  }>(url, { Authorization: auth });

  const candidates = (json?.results || []).filter(
    (r) => r.id && r.url_slug && r.name && isStrictNameMatch(cleanName, r.name)
  );
  if (candidates.length === 0) return null;
  const best = candidates.find((c) => c.verified === "yes" || c.verified === true) || candidates[0];
  return {
    id: String(best.id),
    slug: String(best.url_slug),
    name: String(best.name),
    image: best.image || best.image_base || null,
  };
}

async function main() {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const ytKey = (process.env.YOUTUBE_API_KEY || "").trim();

  const artists = db
    .prepare(
      `SELECT id, name, normalized_name, apple_artist_id, spotify_id, youtube_channel_id, youtube_handle, deezer_artist_id, image_url
       FROM artists
       WHERE is_tanzanian = 1
       ORDER BY verified_by_admin DESC, name ASC`
    )
    .all() as Array<{
    id: string;
    name: string;
    normalized_name: string;
    apple_artist_id: string | null;
    spotify_id: string | null;
    youtube_channel_id: string | null;
    youtube_handle: string | null;
    deezer_artist_id: string | null;
    image_url: string | null;
  }>;

  // Map existing audiomack artist mappings by canonical_id
  const amRows = db
    .prepare(
      `SELECT canonical_id, external_id, external_url
       FROM dsp_mappings
       WHERE dsp = 'audiomack' AND entity_type = 'artist' AND canonical_id IS NOT NULL`
    )
    .all() as Array<{ canonical_id: string; external_id: string; external_url: string }>;
  const existingAm = new Set(amRows.map((r) => r.canonical_id));

  // Helper to get sample verified songs for an artist
  const getSongsStmt = db.prepare(
    `SELECT title FROM songs WHERE primary_artist_id = ? AND is_tanzanian = 1 LIMIT 3`
  );
  const getYtSongsStmt = db.prepare(
    `SELECT title FROM youtube_chart_entries WHERE lower(artist) = lower(?) LIMIT 3`
  );

  const upsertAmMap = db.prepare(`
    INSERT INTO dsp_mappings (
      id, dsp, entity_type, external_key, external_id, external_title, external_artist,
      external_url, artwork_url, canonical_id, confidence, match_reason, status, reviewed_at, created_at, updated_at
    ) VALUES (?, 'audiomack', 'artist', ?, ?, ?, ?, ?, ?, ?, 0.95, 'profile_enrichment_exact', 'approved', ?, ?, ?)
    ON CONFLICT(dsp, entity_type, external_key) DO UPDATE SET
      canonical_id = excluded.canonical_id,
      external_url = excluded.external_url,
      status = 'approved',
      updated_at = excluded.updated_at
  `);

  const upsertAmTracked = db.prepare(`
    INSERT OR IGNORE INTO audiomack_tracked_artists (slug, name, profile_url, added_at)
    VALUES (?, ?, ?, ?)
  `);

  let appleAdded = 0;
  let ytAdded = 0;
  let amAdded = 0;
  let imagesAdded = 0;

  // Seed audiomack_tracked_artists from already-mapped TZ artists
  for (const r of amRows) {
    if (!artists.some((a) => a.id === r.canonical_id)) continue;
    const match = r.external_url.match(/audiomack\.com\/([^/?#]+)/i);
    if (match?.[1]) {
      const a = artists.find((x) => x.id === r.canonical_id)!;
      upsertAmTracked.run(match[1].toLowerCase(), a.name, r.external_url, nowIso);
    }
  }

  for (const a of artists) {
    const s1 = (getSongsStmt.all(a.id) as Array<{ title: string }>).map((x) => x.title);
    const s2 = (getYtSongsStmt.all(a.name) as Array<{ title: string }>).map((x) => x.title);
    const sampleSongs = Array.from(new Set([...s1, ...s2])).filter(Boolean);

    // 1. Apple Music artist ID
    if (!a.apple_artist_id || !a.apple_artist_id.trim()) {
      const aid = await resolveAppleArtistId(a.name, sampleSongs);
      if (aid) {
        db.prepare("UPDATE artists SET apple_artist_id = ?, updated_at = ? WHERE id = ?").run(
          aid,
          nowIso,
          a.id
        );
        a.apple_artist_id = aid;
        appleAdded += 1;
      }
      await sleep(70);
    }

    // 2. YouTube channel ID (via Data API v3)
    if (ytKey && (!a.youtube_channel_id || !a.youtube_channel_id.trim())) {
      const yt = await resolveYouTubeChannelViaV3(a.name, sampleSongs, ytKey);
      if (yt) {
        db.prepare(
          `UPDATE artists
           SET youtube_channel_id = ?,
               youtube_handle = COALESCE(youtube_handle, ?),
               image_url = COALESCE(image_url, ?),
               updated_at = ?
           WHERE id = ?`
        ).run(yt.channelId, yt.handle, yt.avatar, nowIso, a.id);
        a.youtube_channel_id = yt.channelId;
        ytAdded += 1;
        if (!a.image_url && yt.avatar) {
          a.image_url = yt.avatar;
          imagesAdded += 1;
        }
      }
      await sleep(80);
    }

    // 3. Audiomack artist profile (OAuth1 API)
    if (!existingAm.has(a.id)) {
      const am = await resolveAudiomackArtist(a.name);
      if (am) {
        const profileUrl = `https://audiomack.com/${am.slug}`;
        const extKey = `audiomack::artists::${am.id}`;
        upsertAmMap.run(
          `map_am_art_${am.id}`,
          extKey,
          am.id,
          am.name,
          a.name,
          profileUrl,
          am.image,
          a.id,
          nowIso,
          nowIso,
          nowIso
        );
        upsertAmTracked.run(am.slug.toLowerCase(), a.name, profileUrl, nowIso);
        existingAm.add(a.id);
        amAdded += 1;
        if (!a.image_url && am.image) {
          db.prepare("UPDATE artists SET image_url = ?, updated_at = ? WHERE id = ?").run(
            am.image,
            nowIso,
            a.id
          );
          a.image_url = am.image;
          imagesAdded += 1;
        }
      }
      await sleep(70);
    }

    // 4. Fill missing image_url from Deezer
    if (!a.image_url && a.deezer_artist_id) {
      const dz = await fetchJson<{ picture_big?: string; picture_medium?: string }>(
        `https://api.deezer.com/artist/${encodeURIComponent(a.deezer_artist_id)}`
      );
      const img = dz?.picture_big || dz?.picture_medium || null;
      if (img) {
        db.prepare("UPDATE artists SET image_url = ?, updated_at = ? WHERE id = ?").run(
          img,
          nowIso,
          a.id
        );
        a.image_url = img;
        imagesAdded += 1;
      }
    }
  }

  console.log(
    JSON.stringify({
      totalTz: artists.length,
      appleAdded,
      ytAdded,
      amAdded,
      imagesAdded,
    })
  );

  db.exec("PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode=DELETE;");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
