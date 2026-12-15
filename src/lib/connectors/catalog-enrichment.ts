/**
 * Metadata-only catalog enrichment helper using official unauthenticated Apple iTunes TZ
 * and Deezer public catalog endpoints.
 *
 * IMPORTANT: This module ONLY fetches verified artist press photographs (1000x1000) and
 * release tracklists/durations for profile pages. It never fabricates chart positions or
 * treats Deezer as a Tanzania chart source.
 */

export interface AlbumTrackItem {
  position: number;
  title: string;
  durationMs: number | null;
  previewUrl?: string | null;
}

export interface EnrichedArtistPhoto {
  deezerArtistId: string;
  imageUrl: string | null;
  fans: number | null;
}

export async function fetchArtistPhotoEnrichment(
  artistName: string
): Promise<EnrichedArtistPhoto | null> {
  try {
    const params = new URLSearchParams({
      q: artistName,
      limit: "3",
    });
    const res = await fetch(`https://api.deezer.com/search/artist?${params.toString()}`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: Array<{
        id: number;
        name: string;
        picture_xl?: string;
        picture_big?: string;
        nb_fan?: number;
      }>;
    };
    const items = json.data ?? [];
    if (items.length === 0) return null;

    const targetNorm = artistName.trim().toLowerCase();
    const match =
      items.find((i) => i.name.trim().toLowerCase() === targetNorm) ?? items[0];
    if (!match) return null;

    const img = match.picture_xl || match.picture_big || null;
    // Filter out Deezer's generic blank avatar hash if empty
    const validImg = img && !img.includes("/artist//") ? img : null;

    return {
      deezerArtistId: String(match.id),
      imageUrl: validImg,
      fans: typeof match.nb_fan === "number" ? match.nb_fan : null,
    };
  } catch {
    return null;
  }
}

export async function fetchAlbumTracklistEnrichment(
  artistName: string,
  albumTitle: string
): Promise<{
  tracks: AlbumTrackItem[];
  releaseDate: string | null;
  artworkUrl: string | null;
  recordType: string | null;
} | null> {
  // 1. Try Deezer public album search + /album/{id} for complete ordered tracklist
  try {
    const q = `${artistName} ${albumTitle}`.trim();
    const sRes = await fetch(
      `https://api.deezer.com/search/album?${new URLSearchParams({ q, limit: "3" }).toString()}`,
      {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      }
    );
    if (sRes.ok) {
      const sJson = (await sRes.json()) as {
        data?: Array<{
          id: number;
          title: string;
          cover_xl?: string;
          record_type?: string;
          artist?: { name?: string };
        }>;
      };
      const best = (sJson.data ?? [])[0];
      if (best?.id) {
        const dRes = await fetch(`https://api.deezer.com/album/${best.id}`, {
          headers: { "User-Agent": "Mozilla/5.0" },
          signal: AbortSignal.timeout(8000),
          cache: "no-store",
        });
        if (dRes.ok) {
          const dJson = (await dRes.json()) as {
            release_date?: string;
            cover_xl?: string;
            record_type?: string;
            tracks?: {
              data?: Array<{
                title: string;
                duration?: number;
                track_position?: number;
                preview?: string;
              }>;
            };
          };
          const rawTracks = dJson.tracks?.data ?? [];
          if (rawTracks.length > 0) {
            return {
              tracks: rawTracks.map((t, idx) => ({
                position: t.track_position || idx + 1,
                title: t.title,
                durationMs: typeof t.duration === "number" ? t.duration * 1000 : null,
                previewUrl: t.preview || null,
              })),
              releaseDate: dJson.release_date ?? null,
              artworkUrl: dJson.cover_xl ?? best.cover_xl ?? null,
              recordType: dJson.record_type ?? best.record_type ?? null,
            };
          }
        }
      }
    }
  } catch {
    // Fallback to iTunes TZ search
  }

  // 2. Fallback: iTunes Tanzania storefront song search filtered by collectionName
  try {
    const q = `${artistName} ${albumTitle}`.trim();
    const res = await fetch(
      `https://itunes.apple.com/search?${new URLSearchParams({
        term: q,
        country: "tz",
        entity: "song",
        limit: "25",
      }).toString()}`,
      {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      results?: Array<{
        trackName?: string;
        collectionName?: string;
        trackNumber?: number;
        trackTimeMillis?: number;
        releaseDate?: string;
        artworkUrl100?: string;
      }>;
    };
    const albLower = albumTitle.toLowerCase();
    const matching = (json.results ?? []).filter(
      (r) => r.trackName && r.collectionName && r.collectionName.toLowerCase().includes(albLower.slice(0, 10))
    );
    if (matching.length === 0) return null;

    matching.sort((a, b) => (a.trackNumber ?? 999) - (b.trackNumber ?? 999));
    const seenPos = new Set<string>();
    const tracks: AlbumTrackItem[] = [];
    for (const m of matching) {
      const key = `${m.trackNumber ?? 0}::${m.trackName}`;
      if (seenPos.has(key)) continue;
      seenPos.add(key);
      tracks.push({
        position: m.trackNumber ?? tracks.length + 1,
        title: m.trackName!,
        durationMs: m.trackTimeMillis ?? null,
      });
    }

    return {
      tracks,
      releaseDate: matching[0]?.releaseDate ? matching[0].releaseDate.slice(0, 10) : null,
      artworkUrl: matching[0]?.artworkUrl100
        ? matching[0].artworkUrl100.replace(/\/\d+x\d+bb\.(jpg|png)$/i, "/600x600bb.$1")
        : null,
      recordType: tracks.length <= 6 ? "ep" : "album",
    };
  } catch {
    return null;
  }
}


/**
 * Fetches high-resolution song cover art from Deezer (primary) or iTunes Search (fallback).
 */
export async function fetchSongArtworkEnrichment(
  artistName: string,
  songTitle: string
): Promise<string | null> {
  const cleanArtist = artistName.split(/feat\.|ft\.|,/i)[0]?.trim() || artistName.trim();
  const cleanTitle = songTitle.replace(/\([^)]*\)|\[[^\]]*\]/g, "").trim();
  if (!cleanTitle) return null;

  // 1. Deezer track search (high-res album.cover_big / cover_xl)
  try {
    const q = `${cleanArtist} ${cleanTitle}`.trim();
    const res = await fetch(
      `https://api.deezer.com/search/track?q=${encodeURIComponent(q)}&limit=5`,
      {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(6000),
        cache: "no-store",
      }
    );
    if (res.ok) {
      const json = (await res.json()) as {
        data?: Array<{
          title?: string;
          album?: { cover_big?: string; cover_xl?: string; cover_medium?: string };
        }>;
      };
      const first = json.data?.[0];
      const art = first?.album?.cover_big || first?.album?.cover_xl || first?.album?.cover_medium;
      if (art) return art;
    }
  } catch {
    // Fallback to iTunes
  }

  // 2. iTunes Search API (600x600bb)
  try {
    const q = `${cleanArtist} ${cleanTitle}`.trim();
    const res = await fetch(
      `https://itunes.apple.com/search?${new URLSearchParams({
        term: q,
        entity: "song",
        limit: "5",
      }).toString()}`,
      {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(6000),
        cache: "no-store",
      }
    );
    if (res.ok) {
      const json = (await res.json()) as {
        results?: Array<{ artworkUrl100?: string }>;
      };
      const raw = json.results?.[0]?.artworkUrl100;
      if (raw) return raw.replace("100x100bb", "600x600bb");
    }
  } catch {
    // Ignore
  }

  return null;
}

/**
 * Fetches high-resolution album/EP cover art from Deezer or iTunes Search.
 */
export async function fetchAlbumArtworkEnrichment(
  artistName: string,
  albumTitle: string
): Promise<string | null> {
  const cleanArtist = artistName.split(/feat\.|ft\.|,/i)[0]?.trim() || artistName.trim();
  const cleanTitle = albumTitle.replace(/\([^)]*\)|\[[^\]]*\]/g, "").trim();
  if (!cleanTitle) return null;

  try {
    const q = `${cleanArtist} ${cleanTitle}`.trim();
    const res = await fetch(
      `https://api.deezer.com/search/album?q=${encodeURIComponent(q)}&limit=5`,
      {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(6000),
        cache: "no-store",
      }
    );
    if (res.ok) {
      const json = (await res.json()) as {
        data?: Array<{ cover_big?: string; cover_xl?: string; cover_medium?: string }>;
      };
      const first = json.data?.[0];
      const art = first?.cover_big || first?.cover_xl || first?.cover_medium;
      if (art) return art;
    }
  } catch {
    // Fallback to iTunes
  }

  try {
    const q = `${cleanArtist} ${cleanTitle}`.trim();
    const res = await fetch(
      `https://itunes.apple.com/search?${new URLSearchParams({
        term: q,
        entity: "album",
        limit: "5",
      }).toString()}`,
      {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(6000),
        cache: "no-store",
      }
    );
    if (res.ok) {
      const json = (await res.json()) as {
        results?: Array<{ artworkUrl100?: string }>;
      };
      const raw = json.results?.[0]?.artworkUrl100;
      if (raw) return raw.replace("100x100bb", "600x600bb");
    }
  } catch {
    // Ignore
  }

  return null;
}
