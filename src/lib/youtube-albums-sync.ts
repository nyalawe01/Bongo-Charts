import { getDb } from "./db";
import { normalizeAlbumTitle, normalizeArtistName } from "./normalize";
import {
  type AlbumVideoType,
  classifyYouTubeAlbumVideo,
  doesVideoMatchTrack,
  normalizeAlbumTrackTitle,
} from "./youtube-albums-classifier";

const YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3";

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function makeAlbumId(artistName: string, title: string): string {
  const a = normalizeArtistName(artistName).replace(/[^a-z0-9]+/g, "_").slice(0, 24);
  const t = normalizeAlbumTitle(title).replace(/[^a-z0-9]+/g, "_").slice(0, 32);
  const rand = Math.random().toString(36).slice(2, 6);
  return `alb_${a || "tz"}_${t || "album"}_${rand}`;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function isTzOwnedCollection(
  artistName: string,
  collectionArtistName: string
): boolean {
  const a = normalizeArtistName(artistName);
  const c = normalizeArtistName(collectionArtistName);
  if (!a || !c) return false;
  if (c === a) return true;
  if (c.startsWith(`${a} `) || c.startsWith(`${a}&`) || c.startsWith(`${a},`)) return true;
  return false;
}

/* ---------------------------------------------------------
   PHASE A: Populate TZ Artist-Owned Albums & Tracklists ($0 iTunes API)
--------------------------------------------------------- */

interface ItunesAlbum {
  collectionId: number;
  collectionName: string;
  collectionType?: string;
  artistName: string;
  artistId?: number;
  trackCount?: number;
  releaseDate?: string;
  artworkUrl100?: string;
}

interface ItunesTrack {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  trackName?: string;
  artistName?: string;
  trackNumber?: number;
  trackTimeMillis?: number;
  isrc?: string;
}

async function fetchJson<T>(url: string, timeoutMs = 10000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveAppleArtistId(name: string): Promise<string | null> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(name)}&entity=musicArtist&limit=5&country=tz`;
  const data = await fetchJson<{ results?: Array<{ artistId?: number; artistName?: string }> }>(url);
  if (!data?.results?.length) return null;
  const target = normalizeArtistName(name);
  const exact = data.results.find((r) => r.artistName && normalizeArtistName(r.artistName) === target);
  return exact?.artistId ? String(exact.artistId) : null;
}

export async function syncAllTzAlbumTracklists(opts?: {
  maxArtists?: number;
}): Promise<{
  artistsScanned: number;
  albumsEnsured: number;
  tracksInserted: number;
  songsLinked: number;
}> {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const limit = opts?.maxArtists ?? 200;

  const artists = db
    .prepare(
      `SELECT id, name, apple_artist_id
       FROM artists
       WHERE is_tanzanian = 1
       ORDER BY verified_by_admin DESC, spotify_followers DESC NULLS LAST, name ASC
       LIMIT ?`
    )
    .all(limit) as Array<{ id: string; name: string; apple_artist_id: string | null }>;

  let albumsEnsured = 0;
  let tracksInserted = 0;
  let songsLinked = 0;

  const upsertAlbumMapping = db.prepare(`
    INSERT INTO dsp_mappings (
      id, dsp, entity_type, external_key, external_id, external_title, external_artist,
      external_url, artwork_url, canonical_id, confidence, match_reason, status, reviewed_at, created_at, updated_at
    ) VALUES (?, 'apple_music', 'album', ?, ?, ?, ?, ?, ?, ?, 1.0, 'itunes_lookup_tz_owner', 'approved', ?, ?, ?)
    ON CONFLICT(dsp, entity_type, external_key) DO UPDATE SET
      external_id = excluded.external_id,
      canonical_id = excluded.canonical_id,
      artwork_url = COALESCE(excluded.artwork_url, dsp_mappings.artwork_url),
      updated_at = excluded.updated_at
  `);

  const insertTrack = db.prepare(`
    INSERT OR IGNORE INTO album_tracks (
      album_id, track_number, title, normalized_title, artist_name,
      duration_ms, isrc, source, external_track_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'apple_music', ?, ?)
  `);

  for (const artist of artists) {
    let appleId = artist.apple_artist_id;
    if (!appleId) {
      appleId = await resolveAppleArtistId(artist.name);
      if (appleId) {
        db.prepare("UPDATE artists SET apple_artist_id = ?, updated_at = ? WHERE id = ?").run(
          appleId,
          nowIso,
          artist.id
        );
      }
      await sleep(80);
    }
    if (!appleId) continue;

    // Lookup artist's albums on iTunes TZ (fallback to US if TZ returns 0)
    let lookup = await fetchJson<{ results?: ItunesAlbum[] }>(
      `https://itunes.apple.com/lookup?id=${appleId}&entity=album&limit=50&country=tz`
    );
    if (!lookup?.results || lookup.results.length <= 1) {
      lookup = await fetchJson<{ results?: ItunesAlbum[] }>(
        `https://itunes.apple.com/lookup?id=${appleId}&entity=album&limit=50&country=us`
      );
    }
    await sleep(90);

    const albums = (lookup?.results || []).filter(
      (r) =>
        r.collectionType === "Album" &&
        r.collectionId &&
        r.collectionName &&
        !/(?:\s-\s*Single)$/i.test(r.collectionName) &&
        ((r.trackCount ?? 0) >= 2 || /\b(ep|album|deluxe)\b/i.test(r.collectionName)) &&
        isTzOwnedCollection(artist.name, r.artistName || "")
    );

    for (const alb of albums) {
      const cleanTitle = alb.collectionName.replace(/\s*-\s*EP$/i, "").trim();
      const normTitle = normalizeAlbumTitle(cleanTitle);
      if (!normTitle) continue;
      const artwork = alb.artworkUrl100
        ? alb.artworkUrl100.replace("100x100bb", "600x600bb")
        : null;
      const releaseDate = alb.releaseDate ? alb.releaseDate.slice(0, 10) : null;

      let existingAlbum = db
        .prepare(
          "SELECT id, artwork_url FROM albums WHERE primary_artist_id = ? AND normalized_title = ? LIMIT 1"
        )
        .get(artist.id, normTitle) as { id: string; artwork_url: string | null } | undefined;

      if (!existingAlbum) {
        const newId = makeAlbumId(artist.name, cleanTitle);
        try {
          db.prepare(
            `INSERT INTO albums (
              id, title, normalized_title, primary_artist_id, artist_credit, release_date,
              artwork_url, is_tanzanian, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
          ).run(newId, cleanTitle, normTitle, artist.id, artist.name, releaseDate, artwork, nowIso, nowIso);
          existingAlbum = { id: newId, artwork_url: artwork };
          albumsEnsured += 1;
        } catch {
          existingAlbum = db
            .prepare(
              "SELECT id, artwork_url FROM albums WHERE primary_artist_id = ? AND normalized_title = ? LIMIT 1"
            )
            .get(artist.id, normTitle) as { id: string; artwork_url: string | null } | undefined;
        }
      } else if (artwork && !existingAlbum.artwork_url) {
        db.prepare("UPDATE albums SET artwork_url = ?, updated_at = ? WHERE id = ?").run(
          artwork,
          nowIso,
          existingAlbum.id
        );
      }

      if (!existingAlbum) continue;

      upsertAlbumMapping.run(
        `map_am_alb_${alb.collectionId}`,
        `apple_music::album::${alb.collectionId}`,
        String(alb.collectionId),
        cleanTitle,
        artist.name,
        `https://music.apple.com/tz/album/${alb.collectionId}`,
        artwork,
        existingAlbum.id,
        nowIso,
        nowIso,
        nowIso
      );

      // Skip tracklist fetch if already populated
      const existingTrackCount = (
        db.prepare("SELECT COUNT(*) AS c FROM album_tracks WHERE album_id = ?").get(existingAlbum.id) as {
          c: number;
        }
      ).c;
      if (existingTrackCount > 0) continue;

      const trackRes = await fetchJson<{ results?: ItunesTrack[] }>(
        `https://itunes.apple.com/lookup?id=${alb.collectionId}&entity=song&limit=100`
      );
      await sleep(70);

      const tracks = (trackRes?.results || []).filter(
        (t) => t.wrapperType === "track" && t.kind === "song" && t.trackName
      );

      for (const t of tracks) {
        const trackTitle = t.trackName!.trim();
        const normTrack = normalizeAlbumTrackTitle(trackTitle);
        if (!normTrack) continue;
        const info = insertTrack.run(
          existingAlbum.id,
          t.trackNumber ?? null,
          trackTitle,
          normTrack,
          t.artistName || artist.name,
          t.trackTimeMillis ?? null,
          t.isrc || null,
          t.trackId ? String(t.trackId) : null,
          nowIso
        );
        if ((info.changes ?? 0) > 0) tracksInserted += 1;

        // Also link canonical song row if unlinked and exact normalized title matches
        const linked = db
          .prepare(
            "UPDATE songs SET album_id = ? WHERE primary_artist_id = ? AND normalized_title = ? AND album_id IS NULL"
          )
          .run(existingAlbum.id, artist.id, normTrack);
        songsLinked += Number(linked.changes ?? 0);
      }
    }
  }

  return {
    artistsScanned: artists.length,
    albumsEnsured,
    tracksInserted,
    songsLinked,
  };
}

/* ---------------------------------------------------------
   PHASE B: Quota-Smart YouTube Channel & Video Discovery
--------------------------------------------------------- */

async function searchYouTubeChannelId(
  apiKey: string,
  query: string
): Promise<{ channelId: string; title: string } | null> {
  const params = new URLSearchParams({
    part: "snippet",
    type: "channel",
    maxResults: "3",
    q: query,
    key: apiKey,
  });
  const data = await fetchJson<{
    items?: Array<{ id?: { channelId?: string }; snippet?: { title?: string } }>;
  }>(`${YOUTUBE_API_BASE}/search?${params.toString()}`);
  const first = data?.items?.[0];
  if (!first?.id?.channelId) return null;
  return { channelId: first.id.channelId, title: first.snippet?.title || query };
}

async function fetchChannelUploadsPlaylistVideos(
  apiKey: string,
  channelId: string,
  maxItems = 150
): Promise<Array<{ videoId: string; title: string; channelId: string; channelTitle: string; description: string; publishedAt: string }>> {
  const uploadsPlaylistId = channelId.startsWith("UC")
    ? `UU${channelId.slice(2)}`
    : null;
  if (!uploadsPlaylistId) return [];

  const collected: Array<{
    videoId: string;
    title: string;
    channelId: string;
    channelTitle: string;
    description: string;
    publishedAt: string;
  }> = [];

  let pageToken: string | undefined;
  while (collected.length < maxItems) {
    const params = new URLSearchParams({
      part: "snippet",
      playlistId: uploadsPlaylistId,
      maxResults: "50",
      key: apiKey,
    });
    if (pageToken) params.set("pageToken", pageToken);

    const data = await fetchJson<{
      nextPageToken?: string;
      items?: Array<{
        snippet?: {
          resourceId?: { videoId?: string };
          title?: string;
          channelId?: string;
          channelTitle?: string;
          description?: string;
          publishedAt?: string;
        };
      }>;
    }>(`${YOUTUBE_API_BASE}/playlistItems?${params.toString()}`);

    if (!data?.items?.length) break;

    for (const item of data.items) {
      const s = item.snippet;
      const vid = s?.resourceId?.videoId;
      if (!vid || !s?.title) continue;
      collected.push({
        videoId: vid,
        title: s.title,
        channelId: s.channelId || channelId,
        channelTitle: s.channelTitle || "",
        description: s.description || "",
        publishedAt: s.publishedAt || "",
      });
    }

    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }

  return collected;
}

async function fetchVideoViewCountsBatch(
  apiKey: string,
  videoIds: string[]
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const unique = [...new Set(videoIds.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    const params = new URLSearchParams({
      part: "statistics",
      id: chunk.join(","),
      key: apiKey,
    });
    const data = await fetchJson<{
      items?: Array<{ id: string; statistics?: { viewCount?: string } }>;
    }>(`${YOUTUBE_API_BASE}/videos?${params.toString()}`);
    if (!data?.items) continue;
    for (const item of data.items) {
      map.set(item.id, parseInt(item.statistics?.viewCount || "0", 10) || 0);
    }
  }
  return map;
}

export async function syncYouTubeAlbums(opts?: {
  skipTracklists?: boolean;
  maxTracklistArtists?: number;
  maxChannelSearches?: number;
  maxTopicSearches?: number;
  maxArtistsToScan?: number;
  maxUploadsPerChannel?: number;
}): Promise<{
  ok: boolean;
  snapshotDate: string;
  tracklists: { artistsScanned: number; albumsEnsured: number; tracksInserted: number; songsLinked: number } | null;
  channelsResolved: number;
  channelsScanned: number;
  videosMatched: number;
  videosRefreshed: number;
  albumsRanked: number;
  note?: string;
}> {
  const snapshotDate = getTodayIso();
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      snapshotDate,
      tracklists: null,
      channelsResolved: 0,
      channelsScanned: 0,
      videosMatched: 0,
      videosRefreshed: 0,
      albumsRanked: 0,
      note: "YOUTUBE_API_KEY not configured",
    };
  }

  const db = getDb();
  const nowIso = new Date().toISOString();

  // Phase A: Tracklists
  const tracklists = opts?.skipTracklists
    ? null
    : await syncAllTzAlbumTracklists({ maxArtists: opts?.maxTracklistArtists ?? 200 });

  // Phase B: Resolve & scan artist channels for all TZ artists with albums
  const maxChannelSearches = opts?.maxChannelSearches ?? 40;
  const maxTopicSearches = opts?.maxTopicSearches ?? 25;
  const maxArtistsToScan = opts?.maxArtistsToScan ?? 200;
  const maxUploadsPerChannel = opts?.maxUploadsPerChannel ?? 150;

  const albumArtists = db
    .prepare(
      `SELECT DISTINCT ar.id, ar.name, ar.youtube_channel_id
       FROM artists ar
       INNER JOIN albums al ON al.primary_artist_id = ar.id AND al.is_tanzanian = 1
       INNER JOIN album_tracks at ON at.album_id = al.id
       WHERE ar.is_tanzanian = 1
       ORDER BY ar.verified_by_admin DESC, ar.spotify_followers DESC NULLS LAST, ar.name ASC
       LIMIT ?`
    )
    .all(maxArtistsToScan) as Array<{
    id: string;
    name: string;
    youtube_channel_id: string | null;
  }>;

  let channelsResolved = 0;
  let channelSearchesUsed = 0;
  let topicSearchesUsed = 0;
  let channelsScanned = 0;
  let videosMatched = 0;

  const upsertVideo = db.prepare(`
    INSERT INTO youtube_album_videos (
      album_id, album_track_id, video_id, video_type, raw_title,
      channel_id, channel_title, published_at, latest_views, last_checked_at, match_reason
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    ON CONFLICT(album_id, video_id) DO UPDATE SET
      video_type = excluded.video_type,
      raw_title = excluded.raw_title,
      last_checked_at = excluded.last_checked_at
  `);

  for (const artist of albumArtists) {
    let channelId = artist.youtube_channel_id;
    if (!channelId && channelSearchesUsed < maxChannelSearches) {
      channelSearchesUsed += 1;
      const found = await searchYouTubeChannelId(apiKey, `${artist.name} official`);
      if (found) {
        channelId = found.channelId;
        db.prepare("UPDATE artists SET youtube_channel_id = ?, updated_at = ? WHERE id = ?").run(
          channelId,
          nowIso,
          artist.id
        );
        channelsResolved += 1;
      }
    }

    const tracks = db
      .prepare(
        `SELECT at.id, at.album_id, at.title
         FROM album_tracks at
         INNER JOIN albums al ON al.id = at.album_id
         WHERE al.primary_artist_id = ? AND al.is_tanzanian = 1`
      )
      .all(artist.id) as Array<{ id: number; album_id: string; title: string }>;

    if (!tracks.length) continue;

    // 1. Scan artist's official YouTube channel uploads playlist (1 unit per 50 videos)
    if (channelId) {
      const uploads = await fetchChannelUploadsPlaylistVideos(
        apiKey,
        channelId,
        maxUploadsPerChannel
      );
      channelsScanned += 1;

      for (const vid of uploads) {
        const vType = classifyYouTubeAlbumVideo(
          vid.title,
          vid.channelTitle,
          vid.description,
          true
        );
        if (!vType) continue;

        for (const tr of tracks) {
          const m = doesVideoMatchTrack({
            videoTitle: vid.title,
            channelTitle: vid.channelTitle,
            trackTitle: tr.title,
            artistName: artist.name,
            description: vid.description,
            isArtistOwnedChannel: true,
          });
          if (m.matched) {
            const info = upsertVideo.run(
              tr.album_id,
              tr.id,
              vid.videoId,
              vType,
              vid.title,
              vid.channelId,
              vid.channelTitle,
              vid.publishedAt,
              nowIso,
              m.reason || "channel_upload"
            );
            if ((info.changes ?? 0) > 0) videosMatched += 1;
          }
        }
      }
    }

    // 2. Scan auto-generated "<Artist> - Topic" channel for official distributor Audio (budgeted)
    if (topicSearchesUsed < maxTopicSearches) {
      // Only spend a Topic search if this artist has tracks missing official_audio
      const missingAudio = (
        db
          .prepare(
            `SELECT COUNT(*) AS c
             FROM album_tracks at
             INNER JOIN albums al ON al.id = at.album_id
             WHERE al.primary_artist_id = ?
               AND NOT EXISTS (
                 SELECT 1 FROM youtube_album_videos yv
                 WHERE yv.album_track_id = at.id AND yv.video_type = 'official_audio'
               )`
          )
          .get(artist.id) as { c: number }
      ).c;

      if (missingAudio > 0) {
        topicSearchesUsed += 1;
        const topic = await searchYouTubeChannelId(apiKey, `${artist.name} - Topic`);
        if (topic && /\s-\s*Topic$/i.test(topic.title)) {
          const topicUploads = await fetchChannelUploadsPlaylistVideos(
            apiKey,
            topic.channelId,
            maxUploadsPerChannel
          );
          for (const vid of topicUploads) {
            const vType = classifyYouTubeAlbumVideo(
              vid.title,
              vid.channelTitle || topic.title,
              vid.description,
              false
            );
            if (vType !== "official_audio") continue;
            for (const tr of tracks) {
              const m = doesVideoMatchTrack({
                videoTitle: vid.title,
                channelTitle: vid.channelTitle || topic.title,
                trackTitle: tr.title,
                artistName: artist.name,
                description: vid.description,
                isArtistOwnedChannel: true,
              });
              if (m.matched) {
                const info = upsertVideo.run(
                  tr.album_id,
                  tr.id,
                  vid.videoId,
                  "official_audio",
                  vid.title,
                  vid.channelId,
                  vid.channelTitle || topic.title,
                  vid.publishedAt,
                  nowIso,
                  `topic_${m.reason || "match"}`
                );
                if ((info.changes ?? 0) > 0) videosMatched += 1;
              }
            }
          }
        }
      }
    }
  }

  // Phase C: Batch-refresh view counts for ALL mapped album videos (1 unit per 50 videos)
  const allMappedVideos = db
    .prepare("SELECT DISTINCT video_id FROM youtube_album_videos")
    .all() as Array<{ video_id: string }>;

  const viewMap = await fetchVideoViewCountsBatch(
    apiKey,
    allMappedVideos.map((v) => v.video_id)
  );

  const upsertSnap = db.prepare(`
    INSERT INTO youtube_album_video_snapshots (video_id, snapshot_date, view_count, captured_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(video_id, snapshot_date) DO UPDATE SET
      view_count = excluded.view_count,
      captured_at = excluded.captured_at
  `);
  const updateViews = db.prepare(
    "UPDATE youtube_album_videos SET latest_views = ?, last_checked_at = ? WHERE video_id = ?"
  );

  let videosRefreshed = 0;
  for (const [vid, views] of viewMap.entries()) {
    updateViews.run(views, nowIso, vid);
    upsertSnap.run(vid, snapshotDate, views, nowIso);
    videosRefreshed += 1;
  }

  // Aggregate YouTube Album totals (Audio + Lyric + Visualizer + Official Video)
  const albumTotals = db
    .prepare(
      `SELECT
         al.id AS album_id,
         al.title,
         al.artist_credit AS artist_name,
         al.artwork_url,
         SUM(yv.latest_views) AS total_views,
         COUNT(DISTINCT yv.video_id) AS video_count
       FROM albums al
       INNER JOIN youtube_album_videos yv ON yv.album_id = al.id
       WHERE al.is_tanzanian = 1 AND yv.latest_views > 0
       GROUP BY al.id
       ORDER BY total_views DESC
       LIMIT 100`
    )
    .all() as Array<{
    album_id: string;
    title: string;
    artist_name: string;
    artwork_url: string | null;
    total_views: number;
    video_count: number;
  }>;

  // Replace today's snapshot in all_time_entries (platform='youtube', category='albums')
  db.prepare(
    "DELETE FROM all_time_entries WHERE platform = 'youtube' AND category = 'albums' AND snapshot_date = ?"
  ).run(snapshotDate);

  const prevRanks = new Map<string, number>();
  const prevSnapDateRow = db
    .prepare(
      "SELECT MAX(snapshot_date) AS d FROM all_time_entries WHERE platform = 'youtube' AND category = 'albums' AND snapshot_date < ?"
    )
    .get(snapshotDate) as { d: string | null } | undefined;
  if (prevSnapDateRow?.d) {
    const prevRows = db
      .prepare(
        "SELECT title, artist, rank FROM all_time_entries WHERE platform = 'youtube' AND category = 'albums' AND snapshot_date = ?"
      )
      .all(prevSnapDateRow.d) as Array<{ title: string; artist: string; rank: number }>;
    for (const pr of prevRows) {
      prevRanks.set(`${pr.title.toLowerCase()}::${pr.artist.toLowerCase()}`, pr.rank);
    }
  }

  const insertAllTime = db.prepare(`
    INSERT INTO all_time_entries (
      platform, category, snapshot_date, rank, previous_rank, peak_rank, first_entry_date,
      entity_key, title, artist, artwork_url, total_streams, streams_delta, breakdown_json
    ) VALUES ('youtube', 'albums', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
  `);

  const insertPerf = db.prepare(`
    INSERT INTO performance_snapshots (
      dsp, entity_type, entity_key, title, artist, metric_type, metric_unit,
      metric_value, previous_value, metric_delta, period_type, measurement_date,
      verification_status, source_url, ingested_at
    ) VALUES ('youtube', 'album', ?, ?, ?, 'views', 'views', ?, NULL, NULL, 'lifetime', ?, 'verified', NULL, ?)
    ON CONFLICT DO NOTHING
  `);

  albumTotals.forEach((alb, idx) => {
    const rank = idx + 1;
    const prevRank = prevRanks.get(`${alb.title.toLowerCase()}::${alb.artist_name.toLowerCase()}`) ?? null;
    const peakRank = prevRank !== null ? Math.min(prevRank, rank) : rank;

    const breakdownRows = db
      .prepare(
        `SELECT video_type, SUM(latest_views) AS views, COUNT(DISTINCT video_id) AS count
         FROM youtube_album_videos
         WHERE album_id = ?
         GROUP BY video_type`
      )
      .all(alb.album_id) as Array<{ video_type: AlbumVideoType; views: number; count: number }>;
    const breakdown: Record<string, { views: number; count: number }> = {
      official_video: { views: 0, count: 0 },
      official_audio: { views: 0, count: 0 },
      lyric_video: { views: 0, count: 0 },
      visualizer: { views: 0, count: 0 },
    };
    for (const br of breakdownRows) {
      breakdown[br.video_type] = { views: br.views, count: br.count };
    }

    insertAllTime.run(
      snapshotDate,
      rank,
      prevRank,
      peakRank,
      snapshotDate,
      `yt_album::${alb.album_id}`,
      alb.title,
      alb.artist_name,
      alb.artwork_url,
      alb.total_views,
      JSON.stringify({ albumId: alb.album_id, videoCount: alb.video_count, breakdown })
    );

    insertPerf.run(
      `yt_album::${alb.album_id}`,
      alb.title,
      alb.artist_name,
      alb.total_views,
      snapshotDate,
      nowIso
    );
  });

  // Compute daily & weekly deltas if sufficient immutable snapshot history exists
  const snapDates = (
    db
      .prepare("SELECT DISTINCT snapshot_date FROM youtube_album_video_snapshots ORDER BY snapshot_date DESC LIMIT 10")
      .all() as Array<{ snapshot_date: string }>
  ).map((r) => r.snapshot_date);

  if (snapDates.length >= 2) {
    const prevDate = snapDates[1];
    const dailyRows = db
      .prepare(
        `SELECT
           yv.album_id,
           al.title,
           al.artist_credit AS artist_name,
           SUM(MAX(0, cur.view_count - prev.view_count)) AS delta_views
         FROM youtube_album_videos yv
         INNER JOIN albums al ON al.id = yv.album_id
         INNER JOIN youtube_album_video_snapshots cur ON cur.video_id = yv.video_id AND cur.snapshot_date = ?
         INNER JOIN youtube_album_video_snapshots prev ON prev.video_id = yv.video_id AND prev.snapshot_date = ?
         WHERE al.is_tanzanian = 1
         GROUP BY yv.album_id
         HAVING delta_views > 0
         ORDER BY delta_views DESC`
      )
      .all(snapshotDate, prevDate) as Array<{
      album_id: string;
      title: string;
      artist_name: string;
      delta_views: number;
    }>;

    const insertDaily = db.prepare(`
      INSERT INTO performance_snapshots (
        dsp, entity_type, entity_key, title, artist, metric_type, metric_unit,
        metric_value, previous_value, metric_delta, period_type, measurement_date,
        verification_status, source_url, ingested_at
      ) VALUES ('youtube', 'album', ?, ?, ?, 'views', 'daily views', ?, NULL, ?, 'daily', ?, 'verified', NULL, ?)
      ON CONFLICT DO NOTHING
    `);
    for (const d of dailyRows) {
      insertDaily.run(
        `yt_album::${d.album_id}`,
        d.title,
        d.artist_name,
        d.delta_views,
        d.delta_views,
        snapshotDate,
        nowIso
      );
    }
  }

  return {
    ok: true,
    snapshotDate,
    tracklists,
    channelsResolved,
    channelsScanned,
    videosMatched,
    videosRefreshed,
    albumsRanked: albumTotals.length,
  };
}
