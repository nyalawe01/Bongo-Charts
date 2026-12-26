import crypto from "node:crypto";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

const AUDIOMACK_API_BASE = "https://api.audiomack.com/v1";
const AUDIOMACK_CONSUMER_KEY =
  process.env.AUDIOMACK_CONSUMER_KEY || "audiomack-web";
const AUDIOMACK_CONSUMER_SECRET =
  process.env.AUDIOMACK_CONSUMER_SECRET || "bd8a07e9f23fbe9d808646b730f89b8e";

export interface AudiomackTrackItem {
  rank: number;
  id: string;
  title: string;
  artist: string;
  featuring?: string;
  artworkUrl: string | null;
  plays: number | null;
  urlSlug?: string;
  movement?: number | null;
}

export interface AudiomackArtistCatalog {
  slug: string;
  name: string;
  profileUrl: string;
  songs: AudiomackTrackItem[];
  albums: AudiomackTrackItem[];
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
  const sigBase = [
    method.toUpperCase(),
    rfc3986Encode(baseUrl),
    rfc3986Encode(paramStr),
  ].join("&");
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

function unescapeRscJson(raw: string): string {
  return raw
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, "\\")
    .replace(/\\u0026/g, "&")
    .replace(/\\u003c/g, "<")
    .replace(/\\u003e/g, ">");
}

function extractTracksFromHtml(html: string): AudiomackTrackItem[] {
  const results: AudiomackTrackItem[] = [];
  const seen = new Set<string>();

  // Match escaped or unescaped JSON track objects in Next.js RSC payload
  const normalized = unescapeRscJson(html);
  const trackRegex =
    /\{"id":"(\d+)","title":"([^"]+)","image":"([^"]*)","artistName":"([^"]+)"[^}]*?\}/g;

  let m: RegExpExecArray | null;
  let rank = 1;
  while ((m = trackRegex.exec(normalized)) !== null) {
    const id = m[1];
    const title = m[2].trim();
    const image = m[3]?.trim() || null;
    const artist = m[4].trim();
    if (
      !id ||
      !title ||
      !artist ||
      seen.has(id) ||
      artist.toLowerCase() === "weekly 100 geo charts" ||
      title.toLowerCase() === "weekly 100: tanzania"
    ) {
      continue;
    }
    seen.add(id);

    const chunk = m[0];
    const featMatch = chunk.match(/"featuring":"([^"]*)"/);
    const playsMatch = chunk.match(/"plays":(\d+)/);
    const slugMatch = chunk.match(/"url_slug":"([^"]*)"/);

    results.push({
      rank: rank++,
      id,
      title,
      artist,
      featuring: featMatch?.[1]?.trim() || undefined,
      artworkUrl: image && image.startsWith("http") ? image : null,
      plays: playsMatch ? Number(playsMatch[1]) : null,
      urlSlug: slugMatch?.[1] || undefined,
    });
  }

  return results;
}

export function normalizeAudiomackSlug(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/audiomack\.com\/([a-zA-Z0-9._-]+)/i);
  if (urlMatch?.[1]) {
    const slug = urlMatch[1].toLowerCase();
    if (["charts", "top", "geo-charts", "search", "trending"].includes(slug)) {
      return null;
    }
    return slug;
  }
  if (/^[a-zA-Z0-9._-]{2,64}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return null;
}

interface AudiomackApiSong {
  id?: number | string;
  title?: string;
  artist?: string;
  featuring?: string;
  image?: string;
  image_base?: string;
  url_slug?: string;
  stats?: { "plays-raw"?: number | string | null };
  rank_data?: { rank?: number | string | null; dailyChange?: number | string | null };
}

/**
 * Fetches the live Tanzania Top Songs chart that powers https://audiomack.com/top/songs
 * for listeners geolocated in Tanzania (country=TZ), directly via Audiomack's official v1 API.
 */
export async function fetchAudiomackTanzaniaTopSongs(
  limit = 100
): Promise<AudiomackTrackItem[]> {
  const baseUrl = `${AUDIOMACK_API_BASE}/chart/songs/daily`;
  const pageSize = 50;
  const pagesNeeded = Math.max(1, Math.ceil(Math.min(limit, 100) / pageSize));
  const out: AudiomackTrackItem[] = [];
  const seen = new Set<string>();

  for (let page = 1; page <= pagesNeeded; page++) {
    const params: Record<string, string> = {
      country: "TZ",
      limit: String(pageSize),
      page: String(page),
    };
    const qs = new URLSearchParams(params).toString();
    const res = await fetch(`${baseUrl}?${qs}`, {
      headers: {
        Authorization: buildAudiomackOAuthHeader("GET", baseUrl, params),
        "User-Agent": UA,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`Audiomack v1 Top Songs TZ page ${page} returned HTTP ${res.status}`);
    }

    const json = (await res.json()) as { results?: AudiomackApiSong[] };
    const rows = json.results ?? [];
    if (rows.length === 0) break;

    for (const item of rows) {
      const id = String(item.id ?? "").trim();
      const title = (item.title ?? "").trim();
      const artist = (item.artist ?? "").trim();
      if (!id || !title || !artist || seen.has(id)) continue;
      seen.add(id);

      const rawPlays = Number(item.stats?.["plays-raw"]);
      const rawRank = Number(item.rank_data?.rank);
      const rawChange = parseInt(String(item.rank_data?.dailyChange ?? ""), 10);
      const feat = (item.featuring ?? "").trim();
      const featAlreadyInArtist =
        feat.length > 0 && artist.toLowerCase().includes(feat.toLowerCase());
      const artwork = item.image || item.image_base || null;

      out.push({
        rank: Number.isFinite(rawRank) && rawRank > 0 ? rawRank : out.length + 1,
        id,
        title,
        artist,
        featuring: feat && !featAlreadyInArtist ? feat : undefined,
        artworkUrl: artwork && artwork.startsWith("http") ? artwork : null,
        plays: Number.isFinite(rawPlays) && rawPlays > 0 ? rawPlays : null,
        urlSlug: item.url_slug || undefined,
        movement: Number.isFinite(rawChange) ? rawChange : null,
      });

      if (out.length >= limit) break;
    }

    if (out.length >= limit || rows.length < pageSize) break;
  }

  return out;
}

/**
 * Fetches the live Tanzania Top Albums chart that powers https://audiomack.com/top/albums
 * for listeners geolocated in Tanzania (country=TZ), directly via Audiomack's official v1 API.
 */
export async function fetchAudiomackTanzaniaTopAlbums(
  limit = 50
): Promise<AudiomackTrackItem[]> {
  const baseUrl = `${AUDIOMACK_API_BASE}/chart/albums/daily`;
  const pageSize = 50;
  const pagesNeeded = Math.max(1, Math.ceil(Math.min(limit, 100) / pageSize));
  const out: AudiomackTrackItem[] = [];
  const seen = new Set<string>();

  for (let page = 1; page <= pagesNeeded; page++) {
    const params: Record<string, string> = {
      country: "TZ",
      limit: String(pageSize),
      page: String(page),
    };
    const qs = new URLSearchParams(params).toString();
    const res = await fetch(`${baseUrl}?${qs}`, {
      headers: {
        Authorization: buildAudiomackOAuthHeader("GET", baseUrl, params),
        "User-Agent": UA,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`Audiomack v1 Top Albums TZ page ${page} returned HTTP ${res.status}`);
    }

    const json = (await res.json()) as { results?: AudiomackApiSong[] };
    const rows = json.results ?? [];
    if (rows.length === 0) break;

    for (const item of rows) {
      const id = String(item.id ?? "").trim();
      const title = (item.title ?? "").trim();
      const artist = (item.artist ?? "").trim();
      if (!id || !title || !artist || seen.has(id)) continue;
      seen.add(id);

      const rawPlays = Number(item.stats?.["plays-raw"]);
      const rawRank = Number(item.rank_data?.rank);
      const rawChange = parseInt(String(item.rank_data?.dailyChange ?? ""), 10);
      const feat = (item.featuring ?? "").trim();
      const featAlreadyInArtist =
        feat.length > 0 && artist.toLowerCase().includes(feat.toLowerCase());
      const artwork = item.image || item.image_base || null;

      out.push({
        rank: Number.isFinite(rawRank) && rawRank > 0 ? rawRank : out.length + 1,
        id,
        title,
        artist,
        featuring: feat && !featAlreadyInArtist ? feat : undefined,
        artworkUrl: artwork && artwork.startsWith("http") ? artwork : null,
        plays: Number.isFinite(rawPlays) && rawPlays > 0 ? rawPlays : null,
        urlSlug: item.url_slug || undefined,
        movement: Number.isFinite(rawChange) ? rawChange : null,
      });

      if (out.length >= limit) break;
    }

    if (out.length >= limit || rows.length < pageSize) break;
  }

  return out;
}

export interface AudiomackArtistChartItem {
  rank: number;
  id: string;
  name: string;
  avatarUrl: string | null;
  urlSlug?: string;
  followersCount: number | null;
  movement?: number | null;
}

interface AudiomackApiArtist {
  id?: number | string;
  name?: string;
  image?: string;
  image_base?: string;
  url_slug?: string;
  followers_count?: number | string | null;
  rank_data?: { rank?: number | string | null; dailyChange?: number | string | null };
}

/**
 * Fetches the live Tanzania Top Artists chart that powers https://audiomack.com/top/artists
 * for listeners geolocated in Tanzania (country=TZ), directly via Audiomack's official v1 API.
 */
export async function fetchAudiomackTanzaniaTopArtists(
  limit = 50
): Promise<AudiomackArtistChartItem[]> {
  const baseUrl = `${AUDIOMACK_API_BASE}/chart/artists/daily`;
  const pageSize = 50;
  const pagesNeeded = Math.max(1, Math.ceil(Math.min(limit, 100) / pageSize));
  const out: AudiomackArtistChartItem[] = [];
  const seen = new Set<string>();

  for (let page = 1; page <= pagesNeeded; page++) {
    const params: Record<string, string> = {
      country: "TZ",
      limit: String(pageSize),
      page: String(page),
    };
    const qs = new URLSearchParams(params).toString();
    const res = await fetch(`${baseUrl}?${qs}`, {
      headers: {
        Authorization: buildAudiomackOAuthHeader("GET", baseUrl, params),
        "User-Agent": UA,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`Audiomack v1 Top Artists TZ page ${page} returned HTTP ${res.status}`);
    }

    const json = (await res.json()) as { results?: AudiomackApiArtist[] };
    const rows = json.results ?? [];
    if (rows.length === 0) break;

    for (const item of rows) {
      const id = String(item.id ?? "").trim();
      const name = (item.name ?? "").trim();
      if (!id || !name || seen.has(id)) continue;
      seen.add(id);

      const rawRank = Number(item.rank_data?.rank);
      const rawFollowers = Number(item.followers_count);
      const rawChange = parseInt(String(item.rank_data?.dailyChange ?? ""), 10);
      const avatar = item.image || item.image_base || null;

      out.push({
        rank: Number.isFinite(rawRank) && rawRank > 0 ? rawRank : out.length + 1,
        id,
        name,
        avatarUrl: avatar && avatar.startsWith("http") ? avatar : null,
        urlSlug: item.url_slug || undefined,
        followersCount: Number.isFinite(rawFollowers) && rawFollowers > 0 ? rawFollowers : null,
        movement: Number.isFinite(rawChange) ? rawChange : null,
      });

      if (out.length >= limit) break;
    }

    if (out.length >= limit || rows.length < pageSize) break;
  }

  return out;
}

export async function fetchAudiomackTanzaniaWeekly100(): Promise<AudiomackTrackItem[]> {
  try {
    const live = await fetchAudiomackTanzaniaTopSongs(100);
    if (live.length > 0) return live;
  } catch (err) {
    console.warn("[audiomack] Official v1 Top Songs TZ failed, falling back to geo-charts playlist:", err);
  }

  const res = await fetch("https://audiomack.com/geo-charts/playlist/tanzania", {
    headers: {
      "User-Agent": UA,
      "Accept-Language": "en-US,en;q=0.9",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Audiomack Weekly 100 TZ HTTP ${res.status}`);
  }

  const html = await res.text();
  return extractTracksFromHtml(html).slice(0, 100);
}

export interface AudiomackCatalogTrack extends AudiomackTrackItem {
  role: "solo_or_lead" | "featured";
  uploaderSlug?: string;
}

export interface AudiomackFullArtistCatalog {
  slug: string;
  id: string;
  name: string;
  avatarUrl: string | null;
  verified: boolean;
  followersCount: number | null;
  accountPlays: number;
  soloAndLeadSongPlays: number;
  featuredSongPlays: number;
  albumPlaysTotal: number;
  overallSongPlays: number;
  songs: AudiomackCatalogTrack[];
  albums: AudiomackTrackItem[];
  profileUrl: string;
}

interface AudiomackApiUploadItem extends AudiomackApiSong {
  type?: string;
  uploader?: { slug?: string; name?: string; verified?: string };
}

function artistCreditMatchesName(credit: string, artistName: string): boolean {
  const cleanName = artistName.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!cleanName || cleanName.length < 2) return false;
  const normCredit = ` ${credit.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
  return normCredit.includes(` ${cleanName} `);
}

function isLikelyReuploadTitle(title: string): boolean {
  return /\b(official\s+music\s+audio|official\s+audio|lyric\s+video|slowed|reverb|sped\s+up|reup|re-?upload|snippet|teaser|instrumental\s+by)\b/i.test(
    title
  );
}

/**
 * Fetches an artist's full Audiomack catalog via the official v1 API:
 * - Solo & lead songs from the artist's own /uploads
 * - Verified featured songs uploaded by other verified accounts (exact credit match, deduped by track id)
 * - ONLY albums owned/uploaded directly by the artist (never albums where they are merely featured)
 */
export async function fetchAudiomackArtistCatalogV1(
  profileUrlOrSlug: string,
  opts: { maxUploadPages?: number; includeFeatured?: boolean; knownArtistNames?: string[] } = {}
): Promise<AudiomackFullArtistCatalog> {
  const slug = normalizeAudiomackSlug(profileUrlOrSlug);
  if (!slug) {
    throw new Error("Invalid Audiomack artist profile URL or username.");
  }

  const maxUploadPages = opts.maxUploadPages ?? 4;
  const includeFeatured = opts.includeFeatured ?? true;

  // 1. Official artist profile (lifetime accountPlays = stats["plays-raw"])
  const profileUrl = `${AUDIOMACK_API_BASE}/artist/${encodeURIComponent(slug)}`;
  const profRes = await fetch(profileUrl, {
    headers: {
      Authorization: buildAudiomackOAuthHeader("GET", profileUrl, {}),
      "User-Agent": UA,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  if (!profRes.ok) {
    throw new Error(`Audiomack v1 artist '${slug}' returned HTTP ${profRes.status}`);
  }
  const profJson = (await profRes.json()) as {
    results?: {
      id?: number | string;
      name?: string;
      image?: string;
      image_base?: string;
      verified?: string;
      followers_count?: number | string | null;
      stats?: { "plays-raw"?: number | string | null };
    };
  };
  const prof = profJson.results;
  if (!prof?.name) {
    throw new Error(`Audiomack v1 artist '${slug}' returned empty profile`);
  }

  const artistName = prof.name.trim();
  const avatar = prof.image || prof.image_base || null;
  const rawAccountPlays = Number(prof.stats?.["plays-raw"]);
  const accountPlays =
    Number.isFinite(rawAccountPlays) && rawAccountPlays > 0 ? rawAccountPlays : 0;
  const rawFollowers = Number(prof.followers_count);

  // 2. Artist's own uploads (solo/lead songs + ONLY albums owned by this artist)
  const seenSongIds = new Set<string>();
  const seenAlbumIds = new Set<string>();
  const ownNormSongTitles = new Set<string>();
  const songs: AudiomackCatalogTrack[] = [];
  const albums: AudiomackTrackItem[] = [];
  let soloAndLeadSongPlays = 0;
  let albumPlaysTotal = 0;

  const uploadsBase = `${AUDIOMACK_API_BASE}/artist/${encodeURIComponent(slug)}/uploads`;
  for (let page = 1; page <= maxUploadPages; page++) {
    const params: Record<string, string> = {
      limit: "50",
      page: String(page),
      sort: "popular",
    };
    const qs = new URLSearchParams(params).toString();
    const res = await fetch(`${uploadsBase}?${qs}`, {
      headers: {
        Authorization: buildAudiomackOAuthHeader("GET", uploadsBase, params),
        "User-Agent": UA,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    if (!res.ok) break;
    const json = (await res.json()) as { results?: AudiomackApiUploadItem[] };
    const rows = json.results ?? [];
    if (rows.length === 0) break;

    for (const item of rows) {
      const id = String(item.id ?? "").trim();
      const title = (item.title ?? "").trim();
      const artist = (item.artist ?? artistName).trim();
      if (!id || !title) continue;
      const rawPlays = Number(item.stats?.["plays-raw"]);
      const plays = Number.isFinite(rawPlays) && rawPlays > 0 ? rawPlays : null;
      const artwork = item.image || item.image_base || null;
      const feat = (item.featuring ?? "").trim();
      const featIncluded =
        feat.length > 0 && artist.toLowerCase().includes(feat.toLowerCase());

      if (item.type === "album") {
        // Strictly artist-owned albums (uploaded on this artist's own account)
        if (seenAlbumIds.has(id)) continue;
        seenAlbumIds.add(id);
        if (plays) albumPlaysTotal += plays;
        albums.push({
          rank: albums.length + 1,
          id,
          title,
          artist,
          featuring: feat && !featIncluded ? feat : undefined,
          artworkUrl: artwork && artwork.startsWith("http") ? artwork : null,
          plays,
          urlSlug: item.url_slug || undefined,
        });
      } else {
        if (seenSongIds.has(id)) continue;
        seenSongIds.add(id);
        if (plays) soloAndLeadSongPlays += plays;
        ownNormSongTitles.add(title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
        songs.push({
          rank: songs.length + 1,
          id,
          title,
          artist,
          featuring: feat && !featIncluded ? feat : undefined,
          artworkUrl: artwork && artwork.startsWith("http") ? artwork : null,
          plays,
          urlSlug: item.url_slug || undefined,
          role: "solo_or_lead",
          uploaderSlug: item.uploader?.slug || slug,
        });
      }
    }

    if (rows.length < 50) break;
  }

  // 3. Featured songs uploaded by OTHER verified accounts (exact credit match, no re-uploads)
  let featuredSongPlays = 0;
  if (includeFeatured) {
    const searchBase = `${AUDIOMACK_API_BASE}/search`;
    const searchParams: Record<string, string> = {
      q: artistName,
      show: "songs",
      limit: "50",
      sort: "popular",
    };
    const qs = new URLSearchParams(searchParams).toString();
    try {
      const sRes = await fetch(`${searchBase}?${qs}`, {
        headers: {
          Authorization: buildAudiomackOAuthHeader("GET", searchBase, searchParams),
          "User-Agent": UA,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(15000),
        cache: "no-store",
      });
      if (sRes.ok) {
        const sJson = (await sRes.json()) as { results?: AudiomackApiUploadItem[] };
        const sRows = sJson.results ?? [];
        const knownSet = new Set(
          (opts.knownArtistNames ?? []).map((n) =>
            n.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
          )
        );
        for (const item of sRows) {
          if (item.type && item.type !== "song") continue;
          const id = String(item.id ?? "").trim();
          const title = (item.title ?? "").trim();
          const artist = (item.artist ?? "").trim();
          const feat = (item.featuring ?? "").trim();
          const uploaderSlug = (item.uploader?.slug ?? "").toLowerCase();
          if (!id || !title || !artist) continue;
          if (seenSongIds.has(id) || uploaderSlug === slug.toLowerCase()) continue;
          if (isLikelyReuploadTitle(title)) continue;

          // Skip fan re-uploads: require verified uploader OR known artist uploader
          const uploaderNorm = (item.uploader?.name ?? "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, " ")
            .trim();
          if (item.uploader?.verified !== "yes" && !knownSet.has(uploaderNorm)) {
            continue;
          }

          // Require exact word-boundary artist credit match
          const fullCredit = `${artist} ${feat}`;
          if (!artistCreditMatchesName(fullCredit, artistName)) continue;

          // Skip duplicate re-uploads of an already-collected own track with the same normalized title
          const normTitle = title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
          if (ownNormSongTitles.has(normTitle)) continue;

          const rawPlays = Number(item.stats?.["plays-raw"]);
          const plays = Number.isFinite(rawPlays) && rawPlays > 0 ? rawPlays : null;
          if (!plays) continue;

          seenSongIds.add(id);
          featuredSongPlays += plays;
          const artwork = item.image || item.image_base || null;
          const featIncluded =
            feat.length > 0 && artist.toLowerCase().includes(feat.toLowerCase());

          songs.push({
            rank: songs.length + 1,
            id,
            title,
            artist,
            featuring: feat && !featIncluded ? feat : undefined,
            artworkUrl: artwork && artwork.startsWith("http") ? artwork : null,
            plays,
            urlSlug: item.url_slug || undefined,
            role: "featured",
            uploaderSlug,
          });
        }
      }
    } catch {
      // Featured search is best-effort; preserve artist's verified uploads & accountPlays
    }
  }

  // Sort songs & albums by plays descending for clean ranking
  songs.sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0));
  albums.sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0));
  songs.forEach((s, i) => (s.rank = i + 1));
  albums.forEach((a, i) => (a.rank = i + 1));

  // Avoid double-counting: accountPlays already covers solo + lead + own-album uploads
  const baseOwnPlays = accountPlays > 0 ? accountPlays : soloAndLeadSongPlays;
  const overallSongPlays = baseOwnPlays + featuredSongPlays;

  return {
    slug,
    id: String(prof.id ?? slug),
    name: artistName,
    avatarUrl: avatar && avatar.startsWith("http") ? avatar : null,
    verified: prof.verified === "yes",
    followersCount:
      Number.isFinite(rawFollowers) && rawFollowers > 0 ? rawFollowers : null,
    accountPlays: baseOwnPlays,
    soloAndLeadSongPlays,
    featuredSongPlays,
    albumPlaysTotal,
    overallSongPlays,
    songs,
    albums,
    profileUrl: `https://audiomack.com/${slug}`,
  };
}

export async function fetchAudiomackArtistProfile(
  profileUrlOrSlug: string
): Promise<AudiomackArtistCatalog> {
  try {
    const v1 = await fetchAudiomackArtistCatalogV1(profileUrlOrSlug, {
      maxUploadPages: 4,
      includeFeatured: true,
    });
    return {
      slug: v1.slug,
      name: v1.name,
      profileUrl: v1.profileUrl,
      songs: v1.songs,
      albums: v1.albums,
    };
  } catch {
    // Fallback to HTML parser if v1 API is unreachable
  }

  const slug = normalizeAudiomackSlug(profileUrlOrSlug);
  if (!slug) {
    throw new Error("Invalid Audiomack artist profile URL or username.");
  }

  const [songsRes, albumsRes] = await Promise.all([
    fetch(`https://audiomack.com/${slug}/songs`, {
      headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" },
      cache: "no-store",
    }),
    fetch(`https://audiomack.com/${slug}/albums`, {
      headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" },
      cache: "no-store",
    }),
  ]);

  if (!songsRes.ok) {
    throw new Error(`Audiomack artist profile '${slug}' returned HTTP ${songsRes.status}`);
  }

  const [songsHtml, albumsHtml] = await Promise.all([
    songsRes.text(),
    albumsRes.ok ? albumsRes.text() : Promise.resolve(""),
  ]);

  const titleMatch = songsHtml.match(/<title>([^<]+)<\/title>/i);
  const rawName = titleMatch?.[1]?.split(" - ")[0]?.trim() || slug;

  const songs = extractTracksFromHtml(songsHtml);
  const albums = albumsHtml ? extractTracksFromHtml(albumsHtml) : [];

  return {
    slug,
    name: rawName,
    profileUrl: `https://audiomack.com/${slug}`,
    songs,
    albums,
  };
}
