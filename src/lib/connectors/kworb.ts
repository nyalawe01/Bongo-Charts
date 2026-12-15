import * as cheerio from "cheerio";
import { splitCombinedArtistTitle } from "../normalize";

export interface KworbRow {
  rank: number;
  movement: string;
  rawArtist: string;
  rawTitle: string;
  combinedText: string;
  metricValue?: number;
  metricDelta?: number;
  upstreamWeeks?: number;
  upstreamPeak?: number;
}

export interface KworbChartResult {
  dsp: "apple_music" | "shazam" | "youtube_trending" | "youtube_weekly";
  chartKind: "songs" | "albums";
  sourceUrl: string;
  lastModifiedHeader: string | null;
  inPageNote: string | null;
  isStaleWarning: boolean;
  rows: KworbRow[];
}

const USER_AGENT =
  "Mozilla/5.0 (compatible; BongoCharts/1.0; +https://kworb.net)";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchKworbHtml(
  url: string,
  retries = 2
): Promise<{ html: string; lastModified: string | null }> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 18000);
      const res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT },
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} fetching ${url}`);
      }
      const html = await res.text();
      return {
        html,
        lastModified: res.headers.get("last-modified"),
      };
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await sleep(2200 * (attempt + 1));
      }
    }
  }
  throw lastErr;
}

function parseSimpleRankTable(html: string, tableIndex = 0, limit = 150): KworbRow[] {
  const $ = cheerio.load(html);
  const tables = $("table");
  if (tables.length <= tableIndex) return [];

  const rows: KworbRow[] = [];
  tables
    .eq(tableIndex)
    .find("tr")
    .each((_, tr) => {
      if (rows.length >= limit) return;
      const cells = $(tr)
        .find("td")
        .map((__, td) => $(td).text().replace(/\s+/g, " ").trim())
        .get();
      if (cells.length < 3) return;
      const rank = parseInt(cells[0], 10);
      if (!Number.isFinite(rank) || rank <= 0) return;

      const movement = cells[1] || "=";
      const combinedText = cells[2];
      if (!combinedText) return;

      const parsed = splitCombinedArtistTitle(combinedText);
      rows.push({
        rank,
        movement,
        rawArtist: parsed.rawArtist,
        rawTitle: parsed.rawTitle,
        combinedText,
      });
    });

  return rows;
}

function parseYouTubeWeeklyTable(html: string, limit = 100): {
  rows: KworbRow[];
  weekEnding: string | null;
} {
  const $ = cheerio.load(html);
  const bodyText = $("body").text().replace(/\s+/g, " ");
  const weekMatch = bodyText.match(/Week ending\s+(\d{4}\/\d{2}\/\d{2})/i);
  const weekEnding = weekMatch ? weekMatch[1].replace(/\//g, "-") : null;

  const rows: KworbRow[] = [];
  $("table")
    .first()
    .find("tr")
    .each((_, tr) => {
      if (rows.length >= limit) return;
      const cells = $(tr)
        .find("td")
        .map((__, td) => $(td).text().replace(/\s+/g, " ").trim())
        .get();
      // Columns: Pos, P+, Track, Wks, Pk, (x?), Streams, Streams+
      if (cells.length < 7) return;
      const rank = parseInt(cells[0], 10);
      if (!Number.isFinite(rank) || rank <= 0) return;

      const movement = cells[1] || "=";
      const combinedText = cells[2];
      const wks = parseInt(cells[3] || "", 10);
      const pk = parseInt(cells[4] || "", 10);
      const streams = parseFloat((cells[6] || "").replace(/,/g, ""));
      const delta = parseFloat((cells[7] || "").replace(/[,+]/g, ""));
      const parsed = splitCombinedArtistTitle(combinedText);

      rows.push({
        rank,
        movement,
        rawArtist: parsed.rawArtist,
        rawTitle: parsed.rawTitle,
        combinedText,
        metricValue: Number.isFinite(streams) ? streams : undefined,
        metricDelta: Number.isFinite(delta) ? delta : undefined,
        upstreamWeeks: Number.isFinite(wks) && wks > 0 ? wks : undefined,
        upstreamPeak: Number.isFinite(pk) && pk > 0 ? pk : undefined,
      });
    });

  return { rows, weekEnding };
}

/**
 * Fetches all live Tanzania charts available on kworb.net with polite 2.0s spacing
 * to respect server rate limits and avoid TCP connection throttling.
 */
export async function fetchAllKworbTanzaniaCharts(): Promise<KworbChartResult[]> {
  const results: KworbChartResult[] = [];

  // 1. Apple Music TZ Top Songs (Top 200 -> keep Top 120)
  const appleSongsUrl = "https://kworb.net/charts/apple_s/tz.html";
  const appleSongsRes = await fetchKworbHtml(appleSongsUrl);
  results.push({
    dsp: "apple_music",
    chartKind: "songs",
    sourceUrl: appleSongsUrl,
    lastModifiedHeader: appleSongsRes.lastModified,
    inPageNote: "Apple Music Tanzania Top Songs",
    isStaleWarning: false,
    rows: parseSimpleRankTable(appleSongsRes.html, 0, 120),
  });

  await sleep(2000);

  // 2. Apple Music TZ Top Albums (Top 200 -> keep Top 120)
  const appleAlbumsUrl = "https://kworb.net/charts/apple_a/tz.html";
  const appleAlbumsRes = await fetchKworbHtml(appleAlbumsUrl);
  results.push({
    dsp: "apple_music",
    chartKind: "albums",
    sourceUrl: appleAlbumsUrl,
    lastModifiedHeader: appleAlbumsRes.lastModified,
    inPageNote: "Apple Music Tanzania Top Albums",
    isStaleWarning: false,
    rows: parseSimpleRankTable(appleAlbumsRes.html, 0, 120),
  });

  await sleep(2000);

  // 3. Shazam TZ Top Songs (Top 200 -> keep Top 120)
  const shazamUrl = "https://kworb.net/charts/shazam/tz.html";
  const shazamRes = await fetchKworbHtml(shazamUrl);
  results.push({
    dsp: "shazam",
    chartKind: "songs",
    sourceUrl: shazamUrl,
    lastModifiedHeader: shazamRes.lastModified,
    inPageNote: "Shazam Tanzania Top Songs",
    isStaleWarning: false,
    rows: parseSimpleRankTable(shazamRes.html, 0, 120),
  });

  await sleep(2000);

  // 4. YouTube Trending Music Videos in Tanzania (Table 1 = Music tab, ~30 items)
  const ytTrendingUrl = "https://kworb.net/youtube/trending/tz.html";
  const ytTrendingRes = await fetchKworbHtml(ytTrendingUrl);
  const $trend = cheerio.load(ytTrendingRes.html);
  const trendText = $trend("body").text().replace(/\s+/g, " ");
  const tsMatch = trendText.match(/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s+EST)/i);
  const musicTableIdx = $trend("table").length > 1 ? 1 : 0;
  results.push({
    dsp: "youtube_trending",
    chartKind: "songs",
    sourceUrl: ytTrendingUrl,
    lastModifiedHeader: ytTrendingRes.lastModified,
    inPageNote: tsMatch ? `YouTube TZ Music Trending (${tsMatch[1]})` : "YouTube TZ Music Trending",
    isStaleWarning: false,
    rows: parseSimpleRankTable(ytTrendingRes.html, musicTableIdx, 50),
  });

  await sleep(2000);

  // 5. YouTube Weekly Chart Tanzania (Top 100) — check week-ending lag
  const ytWeeklyUrl = "https://kworb.net/youtube/insights/tz.html";
  const ytWeeklyRes = await fetchKworbHtml(ytWeeklyUrl);
  const { rows: ytWeeklyRows, weekEnding } = parseYouTubeWeeklyTable(ytWeeklyRes.html, 100);

  let isStale = false;
  if (weekEnding) {
    const ageDays = (Date.now() - new Date(weekEnding).getTime()) / (1000 * 60 * 60 * 24);
    if (ageDays > 14) isStale = true;
  }

  results.push({
    dsp: "youtube_weekly",
    chartKind: "songs",
    sourceUrl: ytWeeklyUrl,
    lastModifiedHeader: ytWeeklyRes.lastModified,
    inPageNote: weekEnding
      ? `YouTube TZ Weekly Chart (Week ending ${weekEnding}${isStale ? " — upstream lag detected" : ""})`
      : "YouTube TZ Weekly Chart",
    isStaleWarning: isStale,
    rows: ytWeeklyRows,
  });

  return results;
}
