import { parseArtistAndTitle } from "../normalize";

export interface YouTubePlaylistEntry {
  rank: number;
  videoId: string;
  title: string;
  artist: string;
  rawTitle: string;
  views: number | null;
  artworkUrl: string;
  externalUrl: string;
}

const DEFAULT_TZ_PLAYLIST_ID = "OLAK5uy_lC2yo7wWtJy0Cq1WFPuApx-1Qb2KVTHUg";

function parseCompactViews(text: string): number | null {
  const m = text.match(/([\d.,]+)\s*([KMB])?\s*views/i);
  if (!m) return null;
  const num = parseFloat(m[1].replace(/,/g, ""));
  if (!Number.isFinite(num)) return null;
  const unit = (m[2] || "").toUpperCase();
  if (unit === "B") return Math.round(num * 1_000_000_000);
  if (unit === "M") return Math.round(num * 1_000_000);
  if (unit === "K") return Math.round(num * 1_000);
  return Math.round(num);
}

/**
 * Fetches today's live YouTube "Trending 20 Tanzania" official chart playlist.
 */
export async function fetchYouTubeOfficialTanzaniaPlaylist(
  playlistId: string = DEFAULT_TZ_PLAYLIST_ID
): Promise<YouTubePlaylistEntry[]> {
  try {
    const res = await fetch(
      `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9",
          Cookie: "CONSENT=YES+cb; SOCS=CAI",
        },
        signal: AbortSignal.timeout(15000),
      }
    );
    if (!res.ok) return [];
    const html = await res.text();
    const marker = "var ytInitialData = ";
    const startIdx = html.indexOf(marker);
    if (startIdx === -1) return [];
    const jsonStart = startIdx + marker.length;
    const endIdx = html.indexOf(";</script>", jsonStart);
    if (endIdx === -1) return [];

    const data = JSON.parse(html.slice(jsonStart, endIdx));
    const renderers: Array<Record<string, unknown>> = [];

    function walk(node: unknown) {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item);
        return;
      }
      const obj = node as Record<string, unknown>;
      if (obj.playlistVideoRenderer) {
        renderers.push(obj.playlistVideoRenderer as Record<string, unknown>);
      }
      for (const val of Object.values(obj)) walk(val);
    }
    walk(data);

    const results: YouTubePlaylistEntry[] = [];
    for (let i = 0; i < renderers.length; i++) {
      const v = renderers[i];
      const videoId = String(v.videoId || "").trim();
      if (!videoId) continue;

      const rawTitle =
        ((v.title as { runs?: Array<{ text?: string }> })?.runs?.[0]?.text || "").trim();
      const channelName =
        ((v.shortBylineText as { runs?: Array<{ text?: string }> })?.runs?.[0]?.text || "")
          .replace(/\s*-\s*Topic$/i, "")
          .trim();
      const infoText = (
        (v.videoInfo as { runs?: Array<{ text?: string }> })?.runs || []
      )
        .map((r) => r.text || "")
        .join("");

      const parsed = parseArtistAndTitle(rawTitle);
      const artist = parsed.artist || channelName || "Unknown Artist";
      const title = parsed.title || rawTitle;
      const views = parseCompactViews(infoText);

      results.push({
        rank: i + 1,
        videoId,
        title,
        artist,
        rawTitle,
        views,
        artworkUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        externalUrl: `https://www.youtube.com/watch?v=${videoId}`,
      });
    }

    return results;
  } catch {
    return [];
  }
}
