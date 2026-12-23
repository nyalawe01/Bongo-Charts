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
  }>;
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
