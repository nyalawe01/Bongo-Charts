const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

export interface AudiomackTrackItem {
  rank: number;
  id: string;
  title: string;
  artist: string;
  featuring?: string;
  artworkUrl: string | null;
  plays: number | null;
  urlSlug?: string;
}

export interface AudiomackArtistCatalog {
  slug: string;
  name: string;
  profileUrl: string;
  songs: AudiomackTrackItem[];
  albums: AudiomackTrackItem[];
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

export async function fetchAudiomackTanzaniaWeekly100(): Promise<AudiomackTrackItem[]> {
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

export async function fetchAudiomackArtistProfile(
  profileUrlOrSlug: string
): Promise<AudiomackArtistCatalog> {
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
