import * as cheerio from "cheerio";
import { getDb } from "./db";
import { getTrackingWeekEndingThursday } from "./normalize";

export interface ShazamTrackRow {
  rank: number;
  artist: string;
  title: string;
  movementType: "up" | "down" | "same" | "new" | "re-entry";
  movementDelta: number | null;
}

function parseMovement(raw: string): {
  movementType: ShazamTrackRow["movementType"];
  movementDelta: number | null;
} {
  const s = raw.trim().toUpperCase();
  if (s === "NEW" || s === "N") return { movementType: "new", movementDelta: null };
  if (s === "RE" || s === "R") return { movementType: "re-entry", movementDelta: null };
  if (s === "=" || s === "-" || s === "—") return { movementType: "same", movementDelta: 0 };
  const num = parseInt(s, 10);
  if (!Number.isNaN(num)) {
    if (num > 0) return { movementType: "up", movementDelta: num };
    if (num < 0) return { movementType: "down", movementDelta: Math.abs(num) };
    return { movementType: "same", movementDelta: 0 };
  }
  return { movementType: "same", movementDelta: null };
}

export async function fetchShazamTanzaniaTop100(): Promise<ShazamTrackRow[]> {
  const res = await fetch("https://kworb.net/charts/shazam/tz.html", {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; BongoChartsBot/1.0)" },
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Shazam Tanzania feed returned HTTP ${res.status}`);
  }
  const html = await res.text();
  const $ = cheerio.load(html);
  const rows: ShazamTrackRow[] = [];

  $("table tbody tr").each((_, tr) => {
    if (rows.length >= 100) return false;
    const tds = $(tr).find("td");
    if (tds.length < 3) return;
    const rank = parseInt($(tds[0]).text().trim(), 10);
    if (Number.isNaN(rank) || rank < 1) return;
    const moveRaw = $(tds[1]).text().trim();
    const artistTitleRaw = $(tds[2]).text().replace(/\s+/g, " ").trim();
    if (!artistTitleRaw) return;
    const dashIdx = artistTitleRaw.indexOf(" - ");
    const artist = dashIdx > 0 ? artistTitleRaw.slice(0, dashIdx).trim() : "Unknown Artist";
    const title = dashIdx > 0 ? artistTitleRaw.slice(dashIdx + 3).trim() : artistTitleRaw;
    const { movementType, movementDelta } = parseMovement(moveRaw);
    rows.push({ rank, artist, title, movementType, movementDelta });
  });

  return rows;
}

export async function syncShazamTanzaniaCharts(): Promise<{
  songsSynced: number;
  artistsSynced: number;
}> {
  const tracks = await fetchShazamTanzaniaTop100();
  if (tracks.length === 0) {
    return { songsSynced: 0, artistsSynced: 0 };
  }

  const db = getDb();
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const trackingWeek = getTrackingWeekEndingThursday(new Date());

  // Build artwork lookup from existing songs table so Shazam rows get real cover art where known
  const existingSongs = db
    .prepare("SELECT LOWER(title) as lt, artwork_url FROM songs WHERE artwork_url IS NOT NULL AND artwork_url != ''")
    .all() as Array<{ lt: string; artwork_url: string }>;
  const artByTitle = new Map<string, string>();
  for (const s of existingSongs) {
    if (!artByTitle.has(s.lt)) artByTitle.set(s.lt, s.artwork_url);
  }
  const existingArtists = db
    .prepare("SELECT LOWER(name) as ln, image_url FROM artists WHERE image_url IS NOT NULL AND image_url != ''")
    .all() as Array<{ ln: string; image_url: string }>;
  const artByArtist = new Map<string, string>();
  for (const a of existingArtists) {
    if (!artByArtist.has(a.ln)) artByArtist.set(a.ln, a.image_url);
  }

  // Load previous Shazam weekly snapshot for peak & weeks tracking
  const prevRows = db
    .prepare(
      `SELECT canonical_id, rank, peak_rank, weeks_on_chart
       FROM chart_entries
       WHERE chart_slug = 'shazam_songs' AND period_type = 'weekly' AND scope = 'tanzanian' AND tracking_week < ?
       ORDER BY tracking_week DESC`
    )
    .all(trackingWeek) as Array<{
    canonical_id: string;
    rank: number;
    peak_rank: number;
    weeks_on_chart: number;
  }>;
  const prevMap = new Map<string, { rank: number; peak: number; weeks: number }>();
  for (const p of prevRows) {
    if (!prevMap.has(p.canonical_id)) {
      prevMap.set(p.canonical_id, { rank: p.rank, peak: p.peak_rank, weeks: p.weeks_on_chart });
    }
  }

  const writePeriod = (periodType: "daily" | "weekly", periodKey: string, scope: "tanzanian" | "all_tz") => {
    db.prepare(
      "DELETE FROM chart_entries WHERE chart_slug = 'shazam_songs' AND period_type = ? AND tracking_week = ? AND scope = ?"
    ).run(periodType, periodKey, scope);

    const ins = db.prepare(`
      INSERT INTO chart_entries (
        period_type, tracking_week, chart_slug, scope, rank,
        last_week_rank, peak_rank, weeks_on_chart, movement_type, movement_delta,
        has_history, entity_type, canonical_id, primary_artist_id,
        display_title, display_artist, main_artist, featured_artists_json,
        artwork_url, is_tanzanian, verified_match, dsp_count, total_points,
        dsp_breakdown_json, computed_at
      ) VALUES (?, ?, 'shazam_songs', ?, ?, ?, ?, ?, ?, ?, ?, 'song', ?, NULL, ?, ?, ?, '[]', ?, 1, 1, 1, ?, ?, ?)
    `);

    for (const t of tracks.slice(0, 100)) {
      const canonicalId = `shazam_song::${t.title.toLowerCase().trim()}::${t.artist.toLowerCase().trim()}`;
      const prev = prevMap.get(canonicalId);
      const lastWeekRank =
        prev?.rank ??
        (t.movementType === "up" && t.movementDelta != null
          ? t.rank + t.movementDelta
          : t.movementType === "down" && t.movementDelta != null
          ? Math.max(1, t.rank - t.movementDelta)
          : t.movementType === "same"
          ? t.rank
          : null);
      const peakRank = prev ? Math.min(prev.peak, t.rank) : t.rank;
      const weeks = prev ? prev.weeks + 1 : 1;
      const artworkUrl =
        artByTitle.get(t.title.toLowerCase().trim()) ||
        artByTitle.get(t.title.toLowerCase().replace(/\s*\(.*?\)\s*/g, "").trim()) ||
        null;
      const normPoints = Math.max(1, 101 - t.rank);

      ins.run(
        periodType,
        periodKey,
        scope,
        t.rank,
        lastWeekRank,
        peakRank,
        weeks,
        t.movementType,
        t.movementDelta,
        prev ? 1 : 0,
        canonicalId,
        t.title,
        t.artist,
        t.artist.split(/[,&]/)[0].trim(),
        artworkUrl,
        normPoints,
        JSON.stringify({ shazam: { rank: t.rank, chartSize: tracks.length } }),
        now
      );
    }
  };

  for (const scope of ["tanzanian", "all_tz"] as const) {
    writePeriod("daily", today, scope);
    writePeriod("weekly", trackingWeek, scope);
  }

  // Aggregate Shazam top artists by discovery chart presence
  const artistScores = new Map<string, { name: string; score: number; songs: number }>();
  for (const t of tracks) {
    const primary = t.artist.split(/[,&]|\s+feat\.?\s+/i)[0].trim();
    const key = primary.toLowerCase();
    const pts = Math.max(1, 101 - t.rank);
    const existing = artistScores.get(key);
    if (existing) {
      existing.score += pts;
      existing.songs += 1;
    } else {
      artistScores.set(key, { name: primary, score: pts, songs: 1 });
    }
  }
  const rankedArtists = Array.from(artistScores.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 25);

  const writeArtists = (periodType: "daily" | "weekly", periodKey: string, scope: "tanzanian" | "all_tz") => {
    db.prepare(
      "DELETE FROM chart_entries WHERE chart_slug = 'shazam_artists' AND period_type = ? AND tracking_week = ? AND scope = ?"
    ).run(periodType, periodKey, scope);

    const ins = db.prepare(`
      INSERT INTO chart_entries (
        period_type, tracking_week, chart_slug, scope, rank,
        last_week_rank, peak_rank, weeks_on_chart, movement_type, movement_delta,
        has_history, entity_type, canonical_id, primary_artist_id,
        display_title, display_artist, main_artist, featured_artists_json,
        artwork_url, is_tanzanian, verified_match, dsp_count, total_points,
        dsp_breakdown_json, computed_at
      ) VALUES (?, ?, 'shazam_artists', ?, ?, NULL, ?, 1, 'new', NULL, 0, 'artist', ?, NULL, ?, ?, ?, '[]', ?, 1, 1, 1, ?, ?, ?)
    `);

    rankedArtists.forEach((a, idx) => {
      const rank = idx + 1;
      ins.run(
        periodType,
        periodKey,
        scope,
        rank,
        rank,
        `shazam_artist::${a.name.toLowerCase()}`,
        a.name,
        a.name,
        a.name,
        artByArtist.get(a.name.toLowerCase()) || null,
        a.score,
        JSON.stringify({ shazam: { rank }, chartingSongs: a.songs }),
        now
      );
    });
  };

  for (const scope of ["tanzanian", "all_tz"] as const) {
    writeArtists("daily", today, scope);
    writeArtists("weekly", trackingWeek, scope);
  }

  db.prepare(
    `UPDATE dsp_integrations
     SET status = 'operational', include_in_aggregate = 1, last_sync_at = ?, error_status = NULL
     WHERE dsp_slug = 'shazam'`
  ).run(now);

  return { songsSynced: Math.min(tracks.length, 100), artistsSynced: rankedArtists.length };
}
