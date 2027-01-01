/**
 * Spotify RapidAPI (spotify23) Connector for Tanzanian Music Charts.
 * - Uses official Spotify OAuth Client Credentials (FREE, 0 RapidAPI quota) to resolve artist IDs.
 * - Uses spotify23.p.rapidapi.com/artist_overview (1 req/artist) to fetch:
 *   - Exact live monthlyListeners & followers
 *   - Top 10 tracks per artist with exact Spotify playcount
 *   - Albums & EPs metadata
 */

export interface SpotifyRapidArtistOverview {
  spotifyArtistId: string;
  name: string;
  avatarUrl: string | null;
  monthlyListeners: number;
  followers: number;
  topTracks: Array<{
    spotifyTrackId: string;
    title: string;
    artists: string[];
    playcount: number;
    artworkUrl: string | null;
    albumName: string | null;
    albumId: string | null;
  }>;
  albums: Array<{
    albumId: string;
    name: string;
    artworkUrl: string | null;
    releaseYear: number | null;
    albumType?: string | null;
    totalTracks?: number | null;
  }>;
}

export interface SpotifyRapidAlbumTracksResult {
  albumId: string;
  totalStreams: number;
  trackCount: number;
  tracks: Array<{
    trackId: string;
    title: string;
    artists: string[];
    playcount: number;
  }>;
}

const SPOTIFY23_HOST =
  process.env.SPOTIFY_RAPIDAPI_HOST || "spotify81.p.rapidapi.com";
const RAPID_SPACING_MS = 250;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function hasRapidApiKey(): boolean {
  return Boolean(process.env.RAPIDAPI_KEY);
}

async function rapidSpotifyGet(
  pathAndQuery: string
): Promise<{ status: number; json: unknown } | null> {
  const rapidKey = process.env.RAPIDAPI_KEY;
  if (!rapidKey) return null;

  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await sleep(RAPID_SPACING_MS * 2);
    try {
      const res = await fetch(`https://${SPOTIFY23_HOST}${pathAndQuery}`, {
        headers: {
          "x-rapidapi-key": rapidKey,
          "x-rapidapi-host": SPOTIFY23_HOST,
        },
        signal: AbortSignal.timeout(15000),
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) {
        const body = await res.text().catch(() => "");
        console.warn(`[spotify-rapidapi] ${res.status} on ${pathAndQuery}: ${body.slice(0, 160)}`);
        return { status: res.status, json: null };
      }
      if (!res.ok) {
        if (attempt === 0) continue;
        const body = await res.text().catch(() => "");
        console.warn(`[spotify-rapidapi] ${res.status} on ${pathAndQuery}: ${body.slice(0, 160)}`);
        return { status: res.status, json: null };
      }
      const json = (await res.json()) as unknown;
      return { status: res.status, json };
    } catch (err) {
      if (attempt === 0) continue;
      console.warn(`[spotify-rapidapi] fetch error on ${pathAndQuery}:`, err);
      return null;
    }
  }
  return null;
}

function parseArtistOverviewJson(
  json: unknown,
  spotifyArtistId: string,
  fallbackName: string
): SpotifyRapidArtistOverview | null {
  const data = json as {
    data?: {
      artist?: {
        id?: string;
        profile?: { name?: string };
        visuals?: {
          avatarImage?: { sources?: Array<{ url?: string }> };
        };
        stats?: {
          followers?: number;
          monthlyListeners?: number;
        };
        discography?: {
          topTracks?: {
            items?: Array<{
              track?: {
                id?: string;
                name?: string;
                playcount?: string | number;
                artists?: {
                  items?: Array<{ profile?: { name?: string } }>;
                };
                albumOfTrack?: {
                  id?: string;
                  name?: string;
                  coverArt?: { sources?: Array<{ url?: string }> };
                };
              };
            }>;
          };
          albums?: {
            items?: Array<{
              releases?: {
                items?: Array<{
                  id?: string;
                  name?: string;
                  type?: string;
                  tracks?: { totalCount?: number };
                  date?: { year?: number };
                  coverArt?: { sources?: Array<{ url?: string }> };
                }>;
              };
            }>;
          };
          singles?: {
            items?: Array<{
              releases?: {
                items?: Array<{
                  id?: string;
                  name?: string;
                  type?: string;
                  tracks?: { totalCount?: number };
                  date?: { year?: number };
                  coverArt?: { sources?: Array<{ url?: string }> };
                }>;
              };
            }>;
          };
        };
      };
    };
  };

  const rawData = data?.data as
    | { artist?: typeof data.data extends { artist?: infer A } ? A : never; artistUnion?: typeof data.data extends { artist?: infer A } ? A : never }
    | undefined;
  const artist = rawData?.artist ?? rawData?.artistUnion;
  if (!artist) {
    console.warn(
      `[spotify-rapidapi] parseArtistOverviewJson missing artist/artistUnion for ${spotifyArtistId}; keys=${Object.keys((json as Record<string, unknown>) || {}).join(",")}`
    );
    return null;
  }

  const monthlyListeners = Number(artist.stats?.monthlyListeners ?? 0);
  const followers = Number(artist.stats?.followers ?? 0);
  const avatarUrl = artist.visuals?.avatarImage?.sources?.[0]?.url ?? null;

  const topTracks = (artist.discography?.topTracks?.items ?? [])
    .map((item) => {
      const t = item.track;
      if (!t?.id || !t?.name) return null;
      const playcount = Number(t.playcount ?? 0);
      const artists = (t.artists?.items ?? [])
        .map((a) => a.profile?.name)
        .filter((n): n is string => Boolean(n));
      return {
        spotifyTrackId: t.id,
        title: t.name,
        artists: artists.length ? artists : [fallbackName],
        playcount: Number.isFinite(playcount) ? playcount : 0,
        artworkUrl:
          (t as { album?: { coverArt?: { sources?: Array<{ url?: string }> } } }).album?.coverArt?.sources?.[0]?.url ??
          t.albumOfTrack?.coverArt?.sources?.[0]?.url ??
          null,
        albumName: t.albumOfTrack?.name ?? null,
        albumId: t.albumOfTrack?.id ?? null,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const seenAlbums = new Set<string>();
  const rawReleaseGroups = [
    ...(artist.discography?.albums?.items ?? []),
    ...(artist.discography?.singles?.items ?? []),
  ];
  const albums: SpotifyRapidArtistOverview["albums"] = [];
  for (const group of rawReleaseGroups) {
    for (const r of group.releases?.items ?? []) {
      if (!r?.id || !r?.name || seenAlbums.has(r.id)) continue;
      const relType = r.type ? r.type.toUpperCase() : null;
      const totalCount =
        typeof r.tracks?.totalCount === "number" ? r.tracks.totalCount : null;
      const keep =
        totalCount == null ||
        totalCount >= 3 ||
        relType === "ALBUM" ||
        relType === "EP";
      if (!keep) continue;
      seenAlbums.add(r.id);
      albums.push({
        albumId: r.id,
        name: r.name,
        artworkUrl: r.coverArt?.sources?.[0]?.url ?? null,
        releaseYear: r.date?.year ?? null,
        albumType: relType,
        totalTracks: totalCount,
      });
    }
  }

  return {
    spotifyArtistId,
    name: artist.profile?.name || fallbackName,
    avatarUrl,
    monthlyListeners: Number.isFinite(monthlyListeners) ? monthlyListeners : 0,
    followers: Number.isFinite(followers) ? followers : 0,
    topTracks,
    albums,
  };
}

export async function fetchSpotifyRapidArtistOverview(
  spotifyArtistId: string,
  fallbackName: string
): Promise<SpotifyRapidArtistOverview | null> {
  if (!hasRapidApiKey() || !spotifyArtistId) return null;
  await sleep(RAPID_SPACING_MS);
  const res = await rapidSpotifyGet(
    `/artist_overview?id=${encodeURIComponent(spotifyArtistId)}`
  );
  if (!res || !res.json) return null;
  return parseArtistOverviewJson(res.json, spotifyArtistId, fallbackName);
}

export async function fetchSpotifyRapidAlbumTracks(
  albumId: string
): Promise<SpotifyRapidAlbumTracksResult | null> {
  if (!hasRapidApiKey() || !albumId) return null;
  await sleep(RAPID_SPACING_MS);
  const res =
    (await rapidSpotifyGet(`/partner/album?id=${encodeURIComponent(albumId)}`)) ??
    (await rapidSpotifyGet(
      `/album_tracks?id=${encodeURIComponent(albumId)}&offset=0&limit=50`
    ));
  if (!res || !res.json) return null;

  const json = res.json as {
    data?: {
      album?: { tracks?: { items?: unknown[] } };
      albumUnion?: {
        tracks?: { items?: unknown[] };
        tracksV2?: { items?: unknown[] };
      };
    };
    items?: unknown[];
  };

  const items =
    json?.data?.album?.tracks?.items ??
    json?.data?.albumUnion?.tracks?.items ??
    json?.data?.albumUnion?.tracksV2?.items ??
    json?.items ??
    [];

  if (!Array.isArray(items) || items.length === 0) return null;

  const seenTrackIds = new Set<string>();
  const tracks: SpotifyRapidAlbumTracksResult["tracks"] = [];
  let totalStreams = 0;

  for (const rawItem of items) {
    const item = rawItem as { track?: Record<string, unknown> } & Record<string, unknown>;
    const t = (item?.track ?? item) as {
      id?: string;
      uri?: string;
      name?: string;
      playcount?: string | number;
      playCount?: string | number;
      artists?:
        | { items?: Array<{ profile?: { name?: string }; name?: string }> }
        | Array<{ name?: string; profile?: { name?: string } }>;
    };
    if (!t) continue;

    let trackId = typeof t.id === "string" && t.id ? t.id : "";
    if (!trackId && typeof t.uri === "string") {
      const m = t.uri.match(/spotify:track:([A-Za-z0-9]+)/);
      if (m) trackId = m[1];
    }
    if (!trackId || !t.name || seenTrackIds.has(trackId)) continue;
    seenTrackIds.add(trackId);

    const rawPlay = t.playcount ?? t.playCount ?? 0;
    const playcountNum = Number(rawPlay);
    const playcount = Number.isFinite(playcountNum) && playcountNum > 0 ? Math.floor(playcountNum) : 0;

    let artists: string[] = [];
    if (Array.isArray(t.artists)) {
      artists = t.artists
        .map((a) => a?.name || a?.profile?.name)
        .filter((n): n is string => Boolean(n));
    } else if (t.artists?.items && Array.isArray(t.artists.items)) {
      artists = t.artists.items
        .map((a) => a?.profile?.name || a?.name)
        .filter((n): n is string => Boolean(n));
    }

    totalStreams += playcount;
    tracks.push({
      trackId,
      title: t.name,
      artists,
      playcount,
    });
  }

  return {
    albumId,
    totalStreams,
    trackCount: tracks.length,
    tracks,
  };
}

const TRACKED_TZ_SPOTIFY_ARTISTS: string[] = [
  "Diamond Platnumz",
  "Rayvanny",
  "Harmonize",
  "Zuchu",
  "Marioo",
  "Mbosso",
  "Alikiba",
  "Jux",
  "Nandy",
  "Jay Melody",
  "D Voice",
  "Ibraah",
  "Lava Lava",
  "Aslay",
  "Billnass",
  "Barnaba Classic",
  "Kusah",
  "Abigail Chams",
  "Whozu",
  "Platform TZ",
  "Darassa",
  "Phina",
  "Kontawa",
  "Joel Lwaga",
  "Zabron Singers",
  "Christina Shusho",
  "Rose Muhando",
  "S2Kizzy",
];

async function getSpotifyOAuthToken(): Promise<string | null> {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { access_token?: string };
  return json.access_token ?? null;
}

async function resolveSpotifyArtistId(
  name: string,
  token: string
): Promise<string | null> {
  try {
    const url = `https://api.spotify.com/v1/search?q=${encodeURIComponent(
      name
    )}&type=artist&market=TZ&limit=3`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      artists?: { items?: Array<{ id: string; name: string }> };
    };
    const items = json.artists?.items ?? [];
    if (!items.length) return null;
    const exact = items.find(
      (i) => i.name.trim().toLowerCase() === name.trim().toLowerCase()
    );
    return (exact ?? items[0]).id;
  } catch {
    return null;
  }
}

export async function fetchSpotifyRapidTanzaniaCatalog(
  artistNames: string[] = TRACKED_TZ_SPOTIFY_ARTISTS
): Promise<SpotifyRapidArtistOverview[]> {
  const rapidKey = process.env.RAPIDAPI_KEY;
  if (!rapidKey) return [];

  const token = await getSpotifyOAuthToken();
  if (!token) return [];

  const results: SpotifyRapidArtistOverview[] = [];

  for (const name of artistNames) {
    const artistId = await resolveSpotifyArtistId(name, token);
    if (!artistId) continue;

    try {
      const res = await fetch(
        `https://spotify23.p.rapidapi.com/artist_overview/?id=${encodeURIComponent(
          artistId
        )}`,
        {
          headers: {
            "x-rapidapi-key": rapidKey,
            "x-rapidapi-host": "spotify23.p.rapidapi.com",
          },
          signal: AbortSignal.timeout(15000),
          cache: "no-store",
        }
      );
      if (!res.ok) continue;

      const json = (await res.json()) as {
        data?: {
          artist?: {
            id?: string;
            profile?: { name?: string };
            visuals?: {
              avatarImage?: { sources?: Array<{ url?: string }> };
            };
            stats?: {
              followers?: number;
              monthlyListeners?: number;
            };
            discography?: {
              topTracks?: {
                items?: Array<{
                  track?: {
                    id?: string;
                    name?: string;
                    playcount?: string | number;
                    artists?: {
                      items?: Array<{ profile?: { name?: string } }>;
                    };
                    albumOfTrack?: {
                      id?: string;
                      name?: string;
                      coverArt?: { sources?: Array<{ url?: string }> };
                    };
                  };
                }>;
              };
              albums?: {
                items?: Array<{
                  releases?: {
                    items?: Array<{
                      id?: string;
                      name?: string;
                      date?: { year?: number };
                      coverArt?: { sources?: Array<{ url?: string }> };
                    }>;
                  };
                }>;
              };
            };
          };
        };
      };

      const artist = json.data?.artist;
      if (!artist) continue;

      const monthlyListeners = Number(artist.stats?.monthlyListeners ?? 0);
      const followers = Number(artist.stats?.followers ?? 0);
      const avatarUrl =
        artist.visuals?.avatarImage?.sources?.[0]?.url ?? null;

      const topTracks = (artist.discography?.topTracks?.items ?? [])
        .map((item) => {
          const t = item.track;
          if (!t?.id || !t?.name) return null;
          const playcount = Number(t.playcount ?? 0);
          const artists = (t.artists?.items ?? [])
            .map((a) => a.profile?.name)
            .filter((n): n is string => Boolean(n));
          return {
            spotifyTrackId: t.id,
            title: t.name,
            artists: artists.length ? artists : [name],
            playcount: Number.isFinite(playcount) ? playcount : 0,
            artworkUrl:
              (t as { album?: { coverArt?: { sources?: Array<{ url?: string }> } } }).album?.coverArt?.sources?.[0]?.url ??
              t.albumOfTrack?.coverArt?.sources?.[0]?.url ??
              null,
            albumName: t.albumOfTrack?.name ?? null,
            albumId: t.albumOfTrack?.id ?? null,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const albums = (artist.discography?.albums?.items ?? [])
        .map((item) => {
          const r = item.releases?.items?.[0];
          if (!r?.id || !r?.name) return null;
          return {
            albumId: r.id,
            name: r.name,
            artworkUrl: r.coverArt?.sources?.[0]?.url ?? null,
            releaseYear: r.date?.year ?? null,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      results.push({
        spotifyArtistId: artistId,
        name: artist.profile?.name || name,
        avatarUrl,
        monthlyListeners: Number.isFinite(monthlyListeners)
          ? monthlyListeners
          : 0,
        followers: Number.isFinite(followers) ? followers : 0,
        topTracks,
        albums,
      });
    } catch {
      // Skip individual artist error and continue
    }
  }

  return results;
}
