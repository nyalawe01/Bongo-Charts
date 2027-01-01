/**
 * Boomplay RapidAPI Connector for Tanzania (TZ) geo-localized charts.
 * Compatible with omkarcloud/boomplay-scraper on RapidAPI:
 * Default host: best-boomplay-scraper-free-1000-calls.p.rapidapi.com
 * Override host via BOOMPLAY_RAPIDAPI_HOST env var if using a different provider.
 */

export interface BoomplaySongRow {
  id: string;
  title: string;
  artist: string;
  artworkUrl: string | null;
  rank: number;
  rankChange: number | null;
  playCount: number | null;
  favoriteCount: number | null;
  albumName: string | null;
}

export interface BoomplayArtistRow {
  id: string;
  name: string;
  avatarUrl: string | null;
  rank: number;
  playCount: number | null;
  followerCount: number | null;
}

export interface BoomplayAlbumRow {
  id: string;
  title: string;
  artist: string;
  artworkUrl: string | null;
  rank: number;
  playCount: number | null;
}

export const BOOMPLAY_TZ_PLAYLISTS = {
  weekly: "EQGL0iRik5-RrlgWhI3fTyXa", // Top 100 Tanzania
  daily: "EQFXchHBskjNVk24oAs_B7Tl", // Daily 100 Tanzania
};

function getConfig() {
  const localUrl = (process.env.BOOMPLAY_LOCAL_URL || "").trim().replace(/\/+$/, "");
  const apiKey = process.env.RAPIDAPI_KEY || "";
  const host =
    process.env.BOOMPLAY_RAPIDAPI_HOST ||
    "best-boomplay-scraper-free-1000-calls.p.rapidapi.com";
  return { localUrl, apiKey, host };
}

export function hasBoomplayCredentials(): boolean {
  return Boolean(process.env.BOOMPLAY_LOCAL_URL || process.env.RAPIDAPI_KEY);
}

async function boomplayGet<T>(pathAndQuery: string): Promise<T | null> {
  const { localUrl, apiKey, host } = getConfig();
  if (!localUrl && !apiKey) return null;

  const url = localUrl ? `${localUrl}${pathAndQuery}` : `https://${host}${pathAndQuery}`;
  const headers: Record<string, string> = localUrl
    ? {}
    : {
        "x-rapidapi-key": apiKey,
        "x-rapidapi-host": host,
      };

  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(20000),
    cache: "no-store",
  });
  if (!res.ok) {
    let bodySnippet = "";
    try {
      const text = await res.text();
      bodySnippet = text.replace(/\s+/g, " ").trim().slice(0, 160);
    } catch {
      bodySnippet = "";
    }
    const suffix = bodySnippet ? ` — ${bodySnippet}` : "";
    throw new Error(`Boomplay API ${pathAndQuery} returned HTTP ${res.status}${suffix}`);
  }
  return (await res.json()) as T;
}

function parsePlaylistSongs(json: unknown): BoomplaySongRow[] {
  const data = json as {
    tracks?: Array<{
      id?: number | string;
      web_id?: string;
      name?: string;
      rank?: number | null;
      position?: number | null;
      rank_change?: number | null;
      stats?: { play_count?: number | null; favorite_count?: number | null };
      artist?: { name?: string | null } | null;
      album?: { name?: string | null } | null;
      images?: { large?: string | null; medium?: string | null; small?: string | null };
    }>;
  };
  const tracks = data?.tracks || [];
  return tracks
    .map((t, idx) => {
      if (!t?.name) return null;
      const playCount = Number(t.stats?.play_count);
      const favCount = Number(t.stats?.favorite_count);
      return {
        id: String(t.web_id || t.id || `${idx + 1}`),
        title: t.name.trim(),
        artist: (t.artist?.name || "Unknown Artist").trim(),
        artworkUrl: t.images?.large || t.images?.medium || t.images?.small || null,
        rank: Number(t.rank || t.position || idx + 1),
        rankChange: typeof t.rank_change === "number" ? t.rank_change : null,
        playCount: Number.isFinite(playCount) && playCount > 0 ? playCount : null,
        favoriteCount: Number.isFinite(favCount) && favCount > 0 ? favCount : null,
        albumName: t.album?.name || null,
      };
    })
    .filter((x): x is BoomplaySongRow => Boolean(x))
    .slice(0, 100);
}

export async function fetchBoomplayTanzaniaData(): Promise<{
  weeklySongs: BoomplaySongRow[];
  dailySongs: BoomplaySongRow[];
  weeklyArtists: BoomplayArtistRow[];
  weeklyAlbums: BoomplayAlbumRow[];
  errors: string[];
}> {
  if (!hasBoomplayCredentials()) {
    return {
      weeklySongs: [],
      dailySongs: [],
      weeklyArtists: [],
      weeklyAlbums: [],
      errors: ["RAPIDAPI_KEY is not configured"],
    };
  }

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const errors: string[] = [];
  let fatalAuthError = false;

  const safeGet = async (path: string) => {
    if (fatalAuthError) return null;
    try {
      return await boomplayGet<unknown>(path);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(msg);
      if (/HTTP (401|403)\b/.test(msg)) {
        fatalAuthError = true;
      }
      return null;
    }
  };

  const weeklyVal = await safeGet(`/playlists/details?playlist=${BOOMPLAY_TZ_PLAYLISTS.weekly}&country=TZ`);
  if (!fatalAuthError) await sleep(1100);
  const dailyVal = await safeGet(`/playlists/details?playlist=${BOOMPLAY_TZ_PLAYLISTS.daily}&country=TZ`);
  if (!fatalAuthError) await sleep(1100);
  const artistsVal = await safeGet(`/artists/rankings?period=week&country=TZ&page=1`);
  if (!fatalAuthError) await sleep(1100);
  const chartsVal = await safeGet(`/charts?country=TZ`);

  const weeklyRes = { status: "fulfilled" as const, value: weeklyVal };
  const dailyRes = { status: "fulfilled" as const, value: dailyVal };
  const artistsRes = { status: "fulfilled" as const, value: artistsVal };
  const chartsRes = { status: "fulfilled" as const, value: chartsVal };

  const weeklySongs =
    weeklyRes.value ? parsePlaylistSongs(weeklyRes.value) : [];
  const dailySongs =
    dailyRes.value ? parsePlaylistSongs(dailyRes.value) : [];

  let weeklyArtists: BoomplayArtistRow[] = [];
  if (artistsRes.status === "fulfilled" && artistsRes.value) {
    const raw = artistsRes.value as {
      artists?: Array<{
        id?: number | string;
        web_id?: string;
        name?: string;
        stats?: { play_count?: number | null; follower_count?: number | null };
        images?: { large?: string | null; medium?: string | null; small?: string | null };
      }>;
    };
    weeklyArtists = (raw.artists || [])
      .map((a, idx) => {
        if (!a?.name) return null;
        const pc = Number(a.stats?.play_count);
        const fc = Number(a.stats?.follower_count);
        return {
          id: String(a.web_id || a.id || `${idx + 1}`),
          name: a.name.trim(),
          avatarUrl: a.images?.large || a.images?.medium || a.images?.small || null,
          rank: idx + 1,
          playCount: Number.isFinite(pc) && pc > 0 ? pc : null,
          followerCount: Number.isFinite(fc) && fc > 0 ? fc : null,
        };
      })
      .filter((x): x is BoomplayArtistRow => Boolean(x))
      .slice(0, 50);
  }

  let weeklyAlbums: BoomplayAlbumRow[] = [];
  if (chartsRes.status === "fulfilled" && chartsRes.value) {
    const raw = chartsRes.value as {
      charts?: Array<{
        chart?: string;
        items?: Array<{
          id?: number | string;
          web_id?: string;
          name?: string;
          artist?: { name?: string | null } | null;
          stats?: { play_count?: number | null };
          images?: { large?: string | null; medium?: string | null; small?: string | null };
        }>;
      }>;
    };
    const albumShelf = (raw.charts || []).find((c) => c.chart === "top-albums");
    weeklyAlbums = (albumShelf?.items || [])
      .map((alb, idx) => {
        if (!alb?.name) return null;
        const pc = Number(alb.stats?.play_count);
        return {
          id: String(alb.web_id || alb.id || `${idx + 1}`),
          title: alb.name.trim(),
          artist: (alb.artist?.name || "Unknown Artist").trim(),
          artworkUrl: alb.images?.large || alb.images?.medium || alb.images?.small || null,
          rank: idx + 1,
          playCount: Number.isFinite(pc) && pc > 0 ? pc : null,
        };
      })
      .filter((x): x is BoomplayAlbumRow => Boolean(x))
      .slice(0, 50);
  }

  if (weeklySongs.length === 0 && dailySongs.length === 0) {
    try {
      const { execFileSync } = await import("child_process");
      const pathMod = await import("path");
      const scriptPath = pathMod.join(process.cwd(), "scripts", "fetch-boomplay-tz-charts.py");
      const stdout = execFileSync("python3", [scriptPath], {
        encoding: "utf8",
        timeout: 95000,
        maxBuffer: 10 * 1024 * 1024,
      });
      const parsed = JSON.parse(stdout) as {
        weeklySongs?: BoomplaySongRow[];
        dailySongs?: BoomplaySongRow[];
        weeklyArtists?: BoomplayArtistRow[];
        weeklyAlbums?: BoomplayAlbumRow[];
        errors?: string[];
      };
      return {
        weeklySongs: parsed.weeklySongs || [],
        dailySongs: parsed.dailySongs || [],
        weeklyArtists: parsed.weeklyArtists || [],
        weeklyAlbums: parsed.weeklyAlbums || [],
        errors: [...errors, ...(parsed.errors || [])],
      };
    } catch (pwErr) {
      errors.push(
        `Playwright Boomplay fallback failed: ${pwErr instanceof Error ? pwErr.message : String(pwErr)}`
      );
    }
  }

  return { weeklySongs, dailySongs, weeklyArtists, weeklyAlbums, errors };
}
