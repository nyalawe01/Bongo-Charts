import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

interface PreviewLookupResult {
  found: boolean;
  provider?: "apple_music";
  catalogId?: string;
  title?: string;
  artistName?: string;
  artworkUrl?: string;
  providerUrl?: string;
  previewUrl?: string;
  previewDurationMs?: number;
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, { expiresAt: number; data: PreviewLookupResult }>();

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/\((feat|ft|featuring|official|video|audio|visualizer|lyrics)[^)]*\)/gi, " ")
    .replace(/\[(feat|ft|featuring|official|video|audio|visualizer|lyrics)[^\]]*\]/gi, " ")
    .replace(/\b(feat|ft|featuring)\.?\b/gi, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreMatch(
  targetTitle: string,
  targetArtist: string,
  candTitle: string,
  candArtist: string
): number {
  const tTitle = normalizeText(targetTitle);
  const tArtist = normalizeText(targetArtist);
  const cTitle = normalizeText(candTitle);
  const cArtist = normalizeText(candArtist);

  let score = 0;
  if (cTitle === tTitle) score += 60;
  else if (cTitle.includes(tTitle) || tTitle.includes(cTitle)) score += 35;

  const primaryArtist = tArtist.split(/\s+/)[0] || "";
  if (cArtist === tArtist) score += 40;
  else if (cArtist.includes(tArtist) || tArtist.includes(cArtist)) score += 28;
  else if (primaryArtist && cArtist.includes(primaryArtist)) score += 15;

  return score;
}

async function searchItunesCatalog(
  title: string,
  artist: string,
  country: "tz" | "us"
): Promise<PreviewLookupResult> {
  const term = encodeURIComponent(`${title} ${artist}`.trim());
  const url = `https://itunes.apple.com/search?term=${term}&country=${country}&entity=song&limit=8`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: 1800 },
  });
  if (!res.ok) return { found: false };

  const json = (await res.json()) as {
    results?: Array<{
      trackId?: number;
      trackName?: string;
      artistName?: string;
      previewUrl?: string;
      trackViewUrl?: string;
      artworkUrl100?: string;
    }>;
  };

  const candidates = (json.results ?? []).filter((r) => Boolean(r.previewUrl));
  if (candidates.length === 0) return { found: false };

  let best = candidates[0];
  let bestScore = -1;
  for (const cand of candidates) {
    const s = scoreMatch(title, artist, cand.trackName ?? "", cand.artistName ?? "");
    if (s > bestScore) {
      bestScore = s;
      best = cand;
    }
  }

  if (bestScore < 20) return { found: false };

  return {
    found: true,
    provider: "apple_music",
    catalogId: best.trackId ? String(best.trackId) : undefined,
    title: best.trackName,
    artistName: best.artistName,
    artworkUrl: best.artworkUrl100?.replace("100x100bb", "400x400bb"),
    providerUrl: best.trackViewUrl,
    previewUrl: best.previewUrl,
    previewDurationMs: 30000,
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const title = (searchParams.get("title") || "").trim();
  const artist = (searchParams.get("artist") || "").trim();

  if (!title) {
    return NextResponse.json({ found: false, error: "Missing title" }, { status: 400 });
  }

  const key = `${normalizeText(title)}::${normalizeText(artist)}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.data, {
      headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" },
    });
  }

  try {
    let result = await searchItunesCatalog(title, artist, "tz");
    if (!result.found) {
      result = await searchItunesCatalog(title, artist, "us");
    }
    cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, data: result });
    return NextResponse.json(result, {
      headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" },
    });
  } catch {
    return NextResponse.json({ found: false }, { status: 200 });
  }
}
