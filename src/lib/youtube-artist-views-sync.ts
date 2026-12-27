import { getDb } from "./db";
import { normalizeArtistName } from "./normalize";
import { getYtmInnertubeKey } from "./connectors/youtube-music-charts";

const YT_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const YTM_ORIGIN = "https://music.youtube.com";
const YTM_CLIENT_VERSION = "1.20261201.01.00";
const YTM_ARTIST_SEARCH_PARAMS = "EgWKAQIgAWoKEAkQChADEAUQBA%3D%3D";

export interface YouTubeChannelAboutStats {
  canonicalChannelId: string | null;
  channelTitle: string | null;
  totalViews: number;
  subscribers: number | null;
  videoCount: number | null;
}

export interface YouTubeArtistViewsSyncResult {
  snapshotDate: string;
  artistsScanned: number;
  channelsPrefilledFromCharts: number;
  channelsResolvedViaSearch: number;
  snapshotsSaved: number;
  backfilledRows: number;
  failed: number;
  allTimeArtistsUpdated: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeJsonEscapes(raw: string): string {
  return raw
    .replace(/\\u0026/g, "&")
    .replace(/\\u0027/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\\//g, "/")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim();
}

function parseCompactCount(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/,/g, "").trim();
  const match = cleaned.match(/([0-9]+(?:\.[0-9]+)?)\s*([KMB])?/i);
  if (!match) return null;
  const num = Number.parseFloat(match[1]);
  if (!Number.isFinite(num) || num < 0) return null;
  const suffix = (match[2] || "").toUpperCase();
  if (suffix === "B") return Math.round(num * 1_000_000_000);
  if (suffix === "M") return Math.round(num * 1_000_000);
  if (suffix === "K") return Math.round(num * 1_000);
  return Math.round(num);
}

function parseExactInt(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const digits = raw.replace(/,/g, "").match(/\d+/);
  if (!digits) return null;
  const n = Number.parseInt(digits[0], 10);
  return Number.isFinite(n) ? n : null;
}

function isChannelTitleMatch(artistName: string, channelTitle: string | null): boolean {
  if (!channelTitle) return false;
  const a = normalizeArtistName(artistName);
  const c = normalizeArtistName(
    channelTitle
      .replace(/\s*-\s*topic$/i, "")
      .replace(/\s*(?:official|vevo|music|tv|tz|channel)\b/gi, " ")
      .replace(/\s+/g, " ")
  );
  if (!a || !c) return false;
  if (c === a) return true;
  if (c.startsWith(`${a} `) || c.endsWith(` ${a}`)) return true;
  const rawNorm = normalizeArtistName(channelTitle);
  if (rawNorm === a) return true;
  if (
    rawNorm.startsWith(`${a} `) &&
    /\b(?:official|vevo|music|tz)\b/i.test(channelTitle)
  ) {
    return true;
  }
  return false;
}

/**
 * Fetches public lifetime channel stats from a YouTube channel's /about page ($0, no API key).
 */
export async function fetchYouTubeChannelAbout(target: {
  channelId?: string | null;
  handle?: string | null;
}): Promise<YouTubeChannelAboutStats | null> {
  const channelId = (target.channelId || "").trim();
  const handle = (target.handle || "").trim();

  let url: string | null = null;
  if (channelId && /^UC[a-zA-Z0-9_-]{20,}$/.test(channelId)) {
    url = `https://www.youtube.com/channel/${encodeURIComponent(channelId)}/about`;
  } else if (handle) {
    const normalizedHandle = handle.startsWith("@") ? handle : `@${handle}`;
    url = `https://www.youtube.com/${encodeURI(normalizedHandle)}/about`;
  }
  if (!url) return null;

  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        "User-Agent": YT_USER_AGENT,
        "Accept-Language": "en-US,en;q=0.9",
        Cookie: "CONSENT=YES+cb; SOCS=CAI",
      },
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
  } catch {
    return null;
  }
  if (!res.ok) return null;

  const html = await res.text();
  if (!html) return null;

  const viewsMatch =
    html.match(/"viewCountText":"([0-9,]+)\s+views?"/i) ||
    html.match(/"viewCountText":\{"simpleText":"([0-9,]+)\s+views?"/i) ||
    html.match(/"viewCountText":\{"runs":\[\{"text":"([0-9,]+)\s*views?"/i);

  const totalViews = parseExactInt(viewsMatch?.[1]);
  if (!totalViews || totalViews <= 0) return null;

  const subsMatch =
    html.match(/"subscriberCountText":"([0-9.,]+[KMB]?)\s+subscribers?"/i) ||
    html.match(/"subscriberCountText":\{"simpleText":"([0-9.,]+[KMB]?)\s+subscribers?"/i) ||
    html.match(/"subscriberCountText":\{"accessibility":\{"accessibilityData":\{"label":"([0-9.,]+\s*(?:thousand|million|billion|[KMB])?)\s+subscribers?"/i);

  const vidsMatch =
    html.match(/"videoCountText":"([0-9,]+)\s+videos?"/i) ||
    html.match(/"videoCountText":\{"simpleText":"([0-9,]+)\s+videos?"/i) ||
    html.match(/"videoCountText":\{"runs":\[\{"text":"([0-9,]+)"/i);

  const titleMatch =
    html.match(/"channelMetadataRenderer":\{"title":"([^"]+)"/) ||
    html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i);

  const canonicalMatch =
    html.match(/"externalId":"(UC[a-zA-Z0-9_-]{20,})"/) ||
    html.match(/"channelId":"(UC[a-zA-Z0-9_-]{20,})"/) ||
    html.match(/<link\s+rel="canonical"\s+href="https:\/\/www\.youtube\.com\/channel\/(UC[^"]+)"/i);

  const channelTitle = titleMatch?.[1] ? decodeJsonEscapes(titleMatch[1]) : null;
  const videoCount = parseExactInt(vidsMatch?.[1]);
  const subscribers = parseCompactCount(subsMatch?.[1]);
  const canonicalChannelId = canonicalMatch?.[1] || (channelId || null);

  return {
    canonicalChannelId,
    channelTitle,
    totalViews,
    subscribers,
    videoCount,
  };
}

function collectObjects(node: unknown, out: Array<Record<string, unknown>>): void {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectObjects(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  out.push(obj);
  for (const val of Object.values(obj)) {
    collectObjects(val, out);
  }
}

async function discoverArtistChannelViaYtm(artistName: string): Promise<string | null> {
  let key: string;
  try {
    key = await getYtmInnertubeKey();
  } catch {
    return null;
  }

  let json: Record<string, unknown>;
  try {
    const res = await fetch(`${YTM_ORIGIN}/youtubei/v1/search?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: YTM_ORIGIN,
        "User-Agent": YT_USER_AGENT,
        "Accept-Language": "en-US,en;q=0.9",
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: "WEB_REMIX",
            clientVersion: YTM_CLIENT_VERSION,
            hl: "en",
            gl: "TZ",
          },
        },
        query: artistName,
        params: YTM_ARTIST_SEARCH_PARAMS,
      }),
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    json = (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }

  const targetNorm = normalizeArtistName(artistName);
  if (!targetNorm) return null;

  const objects: Array<Record<string, unknown>> = [];
  collectObjects(json, objects);

  for (const obj of objects) {
    const renderer = obj.musicResponsiveListItemRenderer as
      | {
          navigationEndpoint?: { browseEndpoint?: { browseId?: string } };
          flexColumns?: Array<{
            musicResponsiveListItemFlexColumnRenderer?: {
              text?: { runs?: Array<{ text?: string }> };
            };
          }>;
        }
      | undefined;
    if (!renderer) continue;
    const browseId = renderer.navigationEndpoint?.browseEndpoint?.browseId;
    if (!browseId || !/^UC[a-zA-Z0-9_-]{20,}$/.test(browseId)) continue;
    const nameText =
      renderer.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs
        ?.map((r) => r.text || "")
        .join("")
        .trim() || "";
    if (!nameText) continue;
    if (normalizeArtistName(nameText) === targetNorm) {
      return browseId;
    }
  }

  return null;
}

/**
 * Daily automated sync of official YouTube channel views (global lifetime, subscribers, video count)
 * for all verified Tanzanian artists. Safe historical backfill preserves verified 2026-12-21..23 rows.
 */
export async function syncYouTubeArtistChannelViews(opts?: {
  maxChannelLookups?: number;
}): Promise<YouTubeArtistViewsSyncResult> {
  const db = getDb();
  const maxChannelLookups = opts?.maxChannelLookups ?? 40;
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);

  // 1. Pre-fill missing youtube_channel_id from latest youtube_artists_weekly_tz chart entries
  let channelsPrefilledFromCharts = 0;
  const chartArtists = db
    .prepare(
      `SELECT e.artist, e.channel_id
       FROM youtube_chart_entries e
       INNER JOIN youtube_chart_snapshots s ON s.id = e.snapshot_id
       WHERE s.source_key = 'youtube_artists_weekly_tz'
         AND e.channel_id IS NOT NULL
         AND TRIM(e.channel_id) != ''
       ORDER BY s.reporting_date DESC, e.rank ASC`
    )
    .all() as Array<{ artist: string; channel_id: string }>;

  const chartChannelByNorm = new Map<string, string>();
  for (const row of chartArtists) {
    const norm = normalizeArtistName(row.artist);
    if (norm && !chartChannelByNorm.has(norm) && /^UC[a-zA-Z0-9_-]{20,}$/.test(row.channel_id)) {
      chartChannelByNorm.set(norm, row.channel_id.trim());
    }
  }

  const missingChartArtists = db
    .prepare(
      `SELECT id, normalized_name
       FROM artists
       WHERE is_tanzanian = 1 AND (youtube_channel_id IS NULL OR TRIM(youtube_channel_id) = '')`
    )
    .all() as Array<{ id: string; normalized_name: string }>;

  const updateArtistChannel = db.prepare(
    `UPDATE artists SET youtube_channel_id = ?, updated_at = ? WHERE id = ? AND (youtube_channel_id IS NULL OR TRIM(youtube_channel_id) = '')`
  );

  for (const a of missingChartArtists) {
    const cid = chartChannelByNorm.get(a.normalized_name);
    if (cid) {
      updateArtistChannel.run(cid, nowIso, a.id);
      channelsPrefilledFromCharts += 1;
    }
  }

  // 2. Load all verified Tanzanian artists
  const artists = db
    .prepare(
      `SELECT id, name, normalized_name, youtube_channel_id, youtube_handle, image_url
       FROM artists
       WHERE is_tanzanian = 1
       ORDER BY verified_by_admin DESC, spotify_followers DESC NULLS LAST, name ASC`
    )
    .all() as Array<{
    id: string;
    name: string;
    normalized_name: string;
    youtube_channel_id: string | null;
    youtube_handle: string | null;
    image_url: string | null;
  }>;

  // 3. Optional search discovery for artists lacking both channel_id and handle (bounded)
  let channelsResolvedViaSearch = 0;
  const needDiscovery = artists
    .filter(
      (a) =>
        (!a.youtube_channel_id || !a.youtube_channel_id.trim()) &&
        (!a.youtube_handle || !a.youtube_handle.trim())
    )
    .slice(0, maxChannelLookups);

  for (let i = 0; i < needDiscovery.length; i += 4) {
    const batch = needDiscovery.slice(i, i + 4);
    await Promise.all(
      batch.map(async (artist) => {
        const candidateId = await discoverArtistChannelViaYtm(artist.name);
        if (!candidateId) return;
        const stats = await fetchYouTubeChannelAbout({ channelId: candidateId });
        if (!stats || !stats.canonicalChannelId) return;
        if (!isChannelTitleMatch(artist.name, stats.channelTitle)) return;
        artist.youtube_channel_id = stats.canonicalChannelId;
        updateArtistChannel.run(stats.canonicalChannelId, nowIso, artist.id);
        channelsResolvedViaSearch += 1;
      })
    );
    if (i + 4 < needDiscovery.length) await sleep(80);
  }

async function fetchYouTubeChannelsBatchV3(
  channelIds: string[]
): Promise<Map<string, YouTubeChannelAboutStats>> {
  const map = new Map<string, YouTubeChannelAboutStats>();
  const apiKey = (process.env.YOUTUBE_API_KEY || "").trim();
  if (!apiKey || channelIds.length === 0) return map;

  const uniqueIds = Array.from(
    new Set(channelIds.filter((id) => /^UC[a-zA-Z0-9_-]{20,}$/.test(id)))
  );

  for (let i = 0; i < uniqueIds.length; i += 50) {
    const batch = uniqueIds.slice(i, i + 50);
    try {
      const url =
        `https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet` +
        `&id=${encodeURIComponent(batch.join(","))}&key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(15000),
        cache: "no-store",
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        items?: Array<{
          id?: string;
          snippet?: { title?: string };
          statistics?: {
            viewCount?: string;
            subscriberCount?: string;
            videoCount?: string;
          };
        }>;
      };
      for (const item of json.items || []) {
        const id = item.id;
        const totalViews = Number.parseInt(item.statistics?.viewCount || "0", 10);
        if (!id || !Number.isFinite(totalViews) || totalViews <= 0) continue;
        const subs = item.statistics?.subscriberCount
          ? Number.parseInt(item.statistics.subscriberCount, 10)
          : null;
        const vids = item.statistics?.videoCount
          ? Number.parseInt(item.statistics.videoCount, 10)
          : null;
        map.set(id, {
          canonicalChannelId: id,
          channelTitle: item.snippet?.title || null,
          totalViews,
          subscribers: Number.isFinite(subs as number) ? subs : null,
          videoCount: Number.isFinite(vids as number) ? vids : null,
        });
      }
    } catch {
      // Fallback to /about for any missing IDs
    }
  }
  return map;
}

  // 4. Fetch channel stats: prefer YouTube Data API v3 (less caching lag), fall back to /about
  const targets = artists.filter(
    (a) =>
      (a.youtube_channel_id && a.youtube_channel_id.trim() !== "") ||
      (a.youtube_handle && a.youtube_handle.trim() !== "")
  );

  // Batch-fetch all known channel IDs + chart cross-check IDs via Data API v3 in ~3 calls total
  const allCandidateIds: string[] = [];
  for (const a of targets) {
    if (a.youtube_channel_id && a.youtube_channel_id.trim()) {
      allCandidateIds.push(a.youtube_channel_id.trim());
    }
    const chartCid = chartChannelByNorm.get(a.normalized_name);
    if (chartCid) allCandidateIds.push(chartCid);
  }
  const v3StatsMap = await fetchYouTubeChannelsBatchV3(allCandidateIds);

  const upsertSnap = db.prepare(`
    INSERT INTO youtube_artist_channel_snapshots (
      artist_id, snapshot_date, channel_id, channel_title, total_views,
      subscribers, video_count, source, captured_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(artist_id, snapshot_date) DO UPDATE SET
      channel_id = excluded.channel_id,
      channel_title = COALESCE(excluded.channel_title, youtube_artist_channel_snapshots.channel_title),
      total_views = CASE
        WHEN excluded.source = 'youtube_data_api_v3' AND excluded.total_views >= youtube_artist_channel_snapshots.total_views THEN excluded.total_views
        WHEN excluded.total_views > youtube_artist_channel_snapshots.total_views THEN excluded.total_views
        ELSE youtube_artist_channel_snapshots.total_views
      END,
      subscribers = COALESCE(excluded.subscribers, youtube_artist_channel_snapshots.subscribers),
      video_count = COALESCE(excluded.video_count, youtube_artist_channel_snapshots.video_count),
      source = CASE
        WHEN excluded.source = 'youtube_data_api_v3' THEN excluded.source
        ELSE youtube_artist_channel_snapshots.source
      END,
      captured_at = excluded.captured_at
  `);

  const selectBackfill = db.prepare(`
    SELECT snapshot_date, total_streams
    FROM all_time_entries
    WHERE platform = 'youtube'
      AND category = 'artists'
      AND snapshot_date >= '2026-12-21'
      AND snapshot_date < ?
      AND entity_key = ?
    ORDER BY snapshot_date ASC
  `);

  const insertBackfill = db.prepare(`
    INSERT OR IGNORE INTO youtube_artist_channel_snapshots (
      artist_id, snapshot_date, channel_id, channel_title, total_views,
      subscribers, video_count, source, captured_at
    ) VALUES (?, ?, ?, ?, ?, NULL, NULL, 'all_time_backfill', ?)
  `);

  let snapshotsSaved = 0;
  let backfilledRows = 0;
  let failed = 0;

  const CONCURRENCY = 6;
  for (let i = 0; i < targets.length; i += CONCURRENCY) {
    const batch = targets.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (artist) => {
        const storedCid = artist.youtube_channel_id?.trim() || "";
        let sourceTag = "youtube_data_api_v3";
        let stats: YouTubeChannelAboutStats | null =
          storedCid ? v3StatsMap.get(storedCid) ?? null : null;

        if (!stats) {
          sourceTag = "youtube_about_direct";
          stats = await fetchYouTubeChannelAbout({
            channelId: storedCid || null,
            handle: artist.youtube_handle,
          });
        }

        // Cross-check official youtube_artists_weekly_tz channel ID when it differs
        // (catches stale/fan channel IDs like Nandy 84K vs OAC 407.5M, Lava Lava 84M vs 388M)
        const chartCid = chartChannelByNorm.get(artist.normalized_name);
        if (chartCid && chartCid !== storedCid) {
          const chartV3 = v3StatsMap.get(chartCid) ?? null;
          const chartStats =
            chartV3 ?? (await fetchYouTubeChannelAbout({ channelId: chartCid }));
          if (
            chartStats &&
            (!stats || chartStats.totalViews > stats.totalViews * 1.05)
          ) {
            const preservedSubs = chartStats.subscribers ?? stats?.subscribers ?? null;
            stats = { ...chartStats, subscribers: preservedSubs };
            sourceTag = chartV3 ? "youtube_data_api_v3" : "youtube_about_direct";
            artist.youtube_channel_id = chartCid;
            db.prepare(
              "UPDATE artists SET youtube_channel_id = ?, updated_at = ? WHERE id = ?"
            ).run(chartCid, nowIso, artist.id);
          }
        }

        if (!stats || !stats.canonicalChannelId) {
          failed += 1;
          return;
        }

        // Persist canonical channel ID if missing
        if (!artist.youtube_channel_id || artist.youtube_channel_id.trim() === "") {
          artist.youtube_channel_id = stats.canonicalChannelId;
          updateArtistChannel.run(stats.canonicalChannelId, nowIso, artist.id);
        }

        upsertSnap.run(
          artist.id,
          today,
          stats.canonicalChannelId,
          stats.channelTitle,
          stats.totalViews,
          stats.subscribers,
          stats.videoCount,
          sourceTag,
          nowIso
        );
        snapshotsSaved += 1;

        // 5. Safe historical backfill from all_time_entries (2026-12-21..yesterday)
        const minAllowed = Math.floor(stats.totalViews * 0.8);
        const histRows = selectBackfill.all(today, `artist::${artist.normalized_name}`) as Array<{
          snapshot_date: string;
          total_streams: number;
        }>;
        for (const h of histRows) {
          if (
            h.total_streams > 0 &&
            h.total_streams <= stats.totalViews &&
            h.total_streams >= minAllowed
          ) {
            const info = insertBackfill.run(
              artist.id,
              h.snapshot_date,
              stats.canonicalChannelId,
              stats.channelTitle,
              Math.round(h.total_streams),
              nowIso
            );
            if (info.changes > 0) backfilledRows += 1;
          }
        }
      })
    );
    if (i + CONCURRENCY < targets.length) await sleep(80);
  }

  // 6. Refresh all_time_entries (platform='youtube', category='artists') for today
  const topRows = db
    .prepare(
      `SELECT s.artist_id, s.total_views, a.name, a.normalized_name, a.image_url
       FROM youtube_artist_channel_snapshots s
       INNER JOIN artists a ON a.id = s.artist_id
       WHERE s.snapshot_date = ? AND a.is_tanzanian = 1 AND s.total_views > 0
       ORDER BY s.total_views DESC
       LIMIT 50`
    )
    .all(today) as Array<{
    artist_id: string;
    total_views: number;
    name: string;
    normalized_name: string;
    image_url: string | null;
  }>;

  let allTimeArtistsUpdated = 0;
  if (topRows.length > 0) {
    const prevDateRow = db
      .prepare(
        `SELECT MAX(snapshot_date) AS d
         FROM all_time_entries
         WHERE platform = 'youtube' AND category = 'artists' AND snapshot_date < ?`
      )
      .get(today) as { d: string | null };

    const prevMap = new Map<string, { rank: number; total_streams: number }>();
    if (prevDateRow?.d) {
      const prevRows = db
        .prepare(
          `SELECT entity_key, rank, total_streams
           FROM all_time_entries
           WHERE platform = 'youtube' AND category = 'artists' AND snapshot_date = ?`
        )
        .all(prevDateRow.d) as Array<{
        entity_key: string;
        rank: number;
        total_streams: number;
      }>;
      for (const r of prevRows) prevMap.set(r.entity_key, r);
    }

    const histMetaRows = db
      .prepare(
        `SELECT entity_key, MIN(rank) AS peak_rank, MIN(snapshot_date) AS first_date
         FROM all_time_entries
         WHERE platform = 'youtube' AND category = 'artists'
         GROUP BY entity_key`
      )
      .all() as Array<{ entity_key: string; peak_rank: number; first_date: string }>;
    const histMetaMap = new Map(histMetaRows.map((r) => [r.entity_key, r]));

    db.prepare(
      `DELETE FROM all_time_entries WHERE platform = 'youtube' AND category = 'artists' AND snapshot_date = ?`
    ).run(today);

    const insertAt = db.prepare(`
      INSERT INTO all_time_entries (
        platform, category, snapshot_date, rank, previous_rank, peak_rank,
        first_entry_date, entity_key, title, artist, artwork_url,
        total_streams, streams_delta, breakdown_json
      ) VALUES ('youtube', 'artists', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    topRows.forEach((row, idx) => {
      const rank = idx + 1;
      const entityKey = `artist::${row.normalized_name}`;
      const prev = prevMap.get(entityKey);
      const hist = histMetaMap.get(entityKey);
      const prevRank = prev?.rank ?? null;
      const peakRank = hist ? Math.min(hist.peak_rank, rank) : rank;
      const firstDate = hist?.first_date ?? today;
      const delta =
        prev && row.total_views >= prev.total_streams
          ? row.total_views - prev.total_streams
          : null;

      insertAt.run(
        today,
        rank,
        prevRank,
        peakRank,
        firstDate,
        entityKey,
        row.name,
        row.name,
        row.image_url,
        row.total_views,
        delta,
        JSON.stringify({ youtube: row.total_views })
      );
      allTimeArtistsUpdated += 1;
    });
  }

  return {
    snapshotDate: today,
    artistsScanned: artists.length,
    channelsPrefilledFromCharts,
    channelsResolvedViaSearch,
    snapshotsSaved,
    backfilledRows,
    failed,
    allTimeArtistsUpdated,
  };
}
