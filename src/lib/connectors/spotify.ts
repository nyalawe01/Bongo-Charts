export interface SpotifyArtistProfile {
  spotifyId: string;
  name: string;
  followers: number;
  popularity: number;
  genres: string[];
  imageUrl: string | null;
}

export interface SpotifyCatalogTrack {
  spotifyTrackId: string;
  title: string;
  isrc: string | null;
  durationMs: number;
  popularity: number;
  releaseDate: string | null;
  artworkUrl: string | null;
  artistNames: string[];
  albumSpotifyId: string | null;
  albumTitle: string | null;
}

export interface SpotifyCatalogAlbum {
  spotifyAlbumId: string;
  title: string;
  releaseDate: string | null;
  artworkUrl: string | null;
  albumType: string;
}

let cachedToken: { token: string; expiresAt: number } | null = null;

export function hasSpotifyCredentials(): boolean {
  return Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);
}

export function extractSpotifyIdFromInput(input: string): {
  type: "artist" | "track" | "album" | null;
  id: string;
} {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/open\.spotify\.com\/(artist|track|album)\/([A-Za-z0-9]+)/i);
  if (urlMatch) {
    return {
      type: urlMatch[1].toLowerCase() as "artist" | "track" | "album",
      id: urlMatch[2],
    };
  }
  const uriMatch = trimmed.match(/spotify:(artist|track|album):([A-Za-z0-9]+)/i);
  if (uriMatch) {
    return {
      type: uriMatch[1].toLowerCase() as "artist" | "track" | "album",
      id: uriMatch[2],
    };
  }
  if (/^[A-Za-z0-9]{22}$/.test(trimmed)) {
    return { type: "artist", id: trimmed };
  }
  return { type: null, id: trimmed };
}

async function getSpotifyToken(): Promise<string | null> {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;

  if (cachedToken && Date.now() < cachedToken.expiresAt - 30_000) {
    return cachedToken.token;
  }

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = {
    token: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  return cachedToken.token;
}

/**
 * Free unauthenticated Spotify oEmbed lookup when an admin pastes a Spotify URL
 * before configuring SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET.
 */
export async function resolveSpotifyOembed(spotifyUrl: string): Promise<{
  title: string;
  thumbnailUrl: string | null;
} | null> {
  try {
    const res = await fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(spotifyUrl)}`,
      { cache: "no-store" }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string; thumbnail_url?: string };
    if (!data.title) return null;
    return {
      title: data.title,
      thumbnailUrl: data.thumbnail_url ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Fetches canonical artist profile, top tracks (with ISRC), and albums from Spotify Web API
 * for market=TZ.
 */
export async function fetchSpotifyArtistCatalog(queryOrSpotifyId: string): Promise<{
  artist: SpotifyArtistProfile;
  topTracks: SpotifyCatalogTrack[];
  albums: SpotifyCatalogAlbum[];
} | null> {
  const token = await getSpotifyToken();
  if (!token) return null;

  const parsed = extractSpotifyIdFromInput(queryOrSpotifyId);
  let artistId = parsed.type === "artist" ? parsed.id : null;

  if (!artistId) {
    const searchUrl = `https://api.spotify.com/v1/search?${new URLSearchParams({
      q: queryOrSpotifyId,
      type: "artist",
      market: "TZ",
      limit: "1",
    }).toString()}`;
    const sRes = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!sRes.ok) return null;
    const sJson = (await sRes.json()) as {
      artists?: { items?: Array<{ id: string }> };
    };
    artistId = sJson.artists?.items?.[0]?.id ?? null;
  }

  if (!artistId) return null;

  const [artistRes, tracksRes, albumsRes] = await Promise.all([
    fetch(`https://api.spotify.com/v1/artists/${artistId}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    }),
    fetch(`https://api.spotify.com/v1/artists/${artistId}/top-tracks?market=TZ`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    }),
    fetch(
      `https://api.spotify.com/v1/artists/${artistId}/albums?include_groups=album,single&market=TZ&limit=20`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      }
    ),
  ]);

  if (!artistRes.ok) return null;
  const aJson = (await artistRes.json()) as {
    id: string;
    name: string;
    followers?: { total?: number };
    popularity?: number;
    genres?: string[];
    images?: Array<{ url: string }>;
  };

  const artist: SpotifyArtistProfile = {
    spotifyId: aJson.id,
    name: aJson.name,
    followers: aJson.followers?.total ?? 0,
    popularity: aJson.popularity ?? 0,
    genres: aJson.genres ?? [],
    imageUrl: aJson.images?.[0]?.url ?? null,
  };

  const topTracks: SpotifyCatalogTrack[] = [];
  if (tracksRes.ok) {
    const tJson = (await tracksRes.json()) as {
      tracks?: Array<{
        id: string;
        name: string;
        duration_ms: number;
        popularity: number;
        external_ids?: { isrc?: string };
        artists: Array<{ name: string }>;
        album?: {
          id: string;
          name: string;
          release_date?: string;
          images?: Array<{ url: string }>;
        };
      }>;
    };
    for (const tr of tJson.tracks ?? []) {
      topTracks.push({
        spotifyTrackId: tr.id,
        title: tr.name,
        isrc: tr.external_ids?.isrc ?? null,
        durationMs: tr.duration_ms,
        popularity: tr.popularity,
        releaseDate: tr.album?.release_date ?? null,
        artworkUrl: tr.album?.images?.[0]?.url ?? null,
        artistNames: tr.artists.map((a) => a.name),
        albumSpotifyId: tr.album?.id ?? null,
        albumTitle: tr.album?.name ?? null,
      });
    }
  }

  const albums: SpotifyCatalogAlbum[] = [];
  if (albumsRes.ok) {
    const alJson = (await albumsRes.json()) as {
      items?: Array<{
        id: string;
        name: string;
        release_date?: string;
        album_type: string;
        images?: Array<{ url: string }>;
      }>;
    };
    for (const al of alJson.items ?? []) {
      albums.push({
        spotifyAlbumId: al.id,
        title: al.name,
        releaseDate: al.release_date ?? null,
        artworkUrl: al.images?.[0]?.url ?? null,
        albumType: al.album_type,
      });
    }
  }

  return { artist, topTracks, albums };
}
