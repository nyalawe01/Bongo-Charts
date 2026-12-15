import { splitCombinedArtistTitle, stripTitleNoise } from "../normalize";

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
  const m = text.match(/([\d.,]+)\s*([KMB])?(?:\s*views)?/i);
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
    const items =
      data?.contents?.twoColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content
        ?.sectionListRenderer?.contents?.[0]?.itemSectionRenderer?.contents || [];

    const results: YouTubePlaylistEntry[] = [];
    let rank = 0;

    for (const item of items) {
      const lockup = item?.lockupViewModel;
      if (!lockup) continue;

      const videoId = String(lockup.contentId || "").trim();
      if (!videoId) continue;

      const rawTitle = String(
        lockup.metadata?.lockupMetadataViewModel?.title?.content || ""
      ).trim();
      if (!rawTitle) continue;

      const rows =
        lockup.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel
          ?.metadataRows || [];

      const row0Parts: string[] = (rows[0]?.metadataParts || [])
        .map((p: { text?: { content?: string } }) => p?.text?.content || "")
        .filter(Boolean);
      const row1Parts: string[] = (rows[1]?.metadataParts || [])
        .map((p: { text?: { content?: string } }) => p?.text?.content || "")
        .filter(Boolean);

      const channelArtist = row0Parts.join(" ").replace(/\s*-\s*Topic$/i, "").trim();
      const viewsText = row1Parts[0] || "";
      const views = parseCompactViews(viewsText);

      const parsed = splitCombinedArtistTitle(rawTitle);
      const artist = parsed.rawArtist || channelArtist || "Unknown Artist";
      const title = stripTitleNoise(parsed.rawTitle || rawTitle);

      rank += 1;
      results.push({
        rank,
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
