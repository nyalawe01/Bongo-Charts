import * as cheerio from "cheerio";
import { getDb } from "./db";
import { getTrackingWeekEndingThursday, normalizeArtistName, slugify } from "./normalize";
import { SEED_ARTISTS } from "./seed-artists";

export interface ShazamTrackRow {
  nationalRank: number;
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

/**
 * Extracts every credited artist (solo, lead, co-lead, and featured)
 * from both the artist string and any "(feat. ...)" / "(ft. ...)" / "(with ...)" clause in the title.
 */
function extractAllCreditedArtists(artistStr: string, titleStr: string): string[] {
  const candidates: string[] = [artistStr];
  const featRegex = /[\(\[]\s*(?:feat\.?|ft\.?|featuring|with)\s+([^)\]]+)[\)\]]/gi;
  let m: RegExpExecArray | null;
  let titleWithoutParenFeat = titleStr;
  while ((m = featRegex.exec(titleStr)) !== null) {
    if (m[1]) candidates.push(m[1]);
    titleWithoutParenFeat = titleWithoutParenFeat.replace(m[0], " ");
  }
  const inlineFeat = titleWithoutParenFeat.match(/\b(?:feat\.?|ft\.?|featuring)\s+([^(\[\])]+)$/i);
  if (inlineFeat?.[1]) candidates.push(inlineFeat[1]);

  const names: string[] = [];
  for (const chunk of candidates) {
    const cleaned = chunk.replace(/\s+(?:feat\.?|ft\.?|featuring)\s+/gi, ",");
    const parts = cleaned.split(/,|&|\s+x\s+|\s+\+\s+|\s+and\s+/i);
    for (const part of parts) {
      const trimmed = part.replace(/^["'\s()\[\]]+|["'\s()\[\]]+$/g, "").trim();
      if (trimmed) names.push(trimmed);
    }
  }
  return names;
}

export async function fetchShazamTanzaniaTop200(): Promise<ShazamTrackRow[]> {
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
    if (rows.length >= 200) return false;
    const tds = $(tr).find("td");
    if (tds.length < 3) return;
    const nationalRank = parseInt($(tds[0]).text().trim(), 10);
    if (Number.isNaN(nationalRank) || nationalRank < 1) return;
    const moveRaw = $(tds[1]).text().trim();
    const artistTitleRaw = $(tds[2]).text().replace(/\s+/g, " ").trim();
    if (!artistTitleRaw) return;
    const dashIdx = artistTitleRaw.indexOf(" - ");
    const artist = dashIdx > 0 ? artistTitleRaw.slice(0, dashIdx).trim() : "Unknown Artist";
    const title = dashIdx > 0 ? artistTitleRaw.slice(dashIdx + 3).trim() : artistTitleRaw;
    const { movementType, movementDelta } = parseMovement(moveRaw);
    rows.push({ nationalRank, artist, title, movementType, movementDelta });
  });

  return rows;
}

// Keep alias for any callers using the previous name
export const fetchShazamTanzaniaTop100 = fetchShazamTanzaniaTop200;

export async function syncShazamTanzaniaCharts(): Promise<{
  songsSynced: number;
  artistsSynced: number;
  scannedTotal: number;
}> {
  const allTracks = await fetchShazamTanzaniaTop200();
  if (allTracks.length === 0) {
    return { songsSynced: 0, artistsSynced: 0, scannedTotal: 0 };
  }

  const db = getDb();
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const trackingWeek = getTrackingWeekEndingThursday(new Date());

  // 0. Ensure canonical Tanzanian SEED_ARTISTS exist and are flagged is_tanzanian = 1
  //    (existing rows previously auto-inserted with is_tanzanian = 0 get promoted).
  const insSeedArtist = db.prepare(`
    INSERT OR IGNORE INTO artists (
      id, name, normalized_name, is_tanzanian, country_code,
      genres, verified_by_admin, created_at, updated_at
    ) VALUES (?, ?, ?, 1, 'TZ', ?, 1, ?, ?)
  `);
  const promoteSeedArtist = db.prepare(`
    UPDATE artists
    SET is_tanzanian = 1, country_code = 'TZ', verified_by_admin = 1, updated_at = ?
    WHERE normalized_name = ? AND is_tanzanian = 0
  `);
  for (const sa of SEED_ARTISTS) {
    if (sa.is_tanzanian !== 1) continue;
    const norm = normalizeArtistName(sa.name);
    if (!norm) continue;
    promoteSeedArtist.run(now, norm);
    insSeedArtist.run(
      `art_${slugify(sa.name)}`,
      sa.name,
      norm,
      JSON.stringify(sa.genres || []),
      now,
      now
    );
  }

  // 1. Load all verified/registered Tanzanian artists from the DB
  const tzArtistRows = db
    .prepare("SELECT name, normalized_name, image_url FROM artists WHERE is_tanzanian = 1")
    .all() as Array<{ name: string; normalized_name: string; image_url: string | null }>;

  const tzArtistByNorm = new Map<string, { name: string; imageUrl: string | null }>();
  for (const a of tzArtistRows) {
    const norm = a.normalized_name || normalizeArtistName(a.name);
    if (!norm) continue;
    tzArtistByNorm.set(norm, { name: a.name, imageUrl: a.image_url });
  }

  // 2. Filter strictly to tracks where at least one credited artist (solo, lead, or featured) is Tanzanian
  const tzTracks: Array<
    ShazamTrackRow & {
      rank: number;
      matchedTzArtists: Array<{ name: string; norm: string }>;
    }
  > = [];

  for (const t of allTracks) {
    const credited = extractAllCreditedArtists(t.artist, t.title);
    const matchedTzArtists: Array<{ name: string; norm: string }> = [];
    const seenNorm = new Set<string>();

    for (const rawName of credited) {
      const norm = normalizeArtistName(rawName);
      if (!norm || seenNorm.has(norm)) continue;
      const hit = tzArtistByNorm.get(norm);
      if (hit) {
        seenNorm.add(norm);
        matchedTzArtists.push({ name: hit.name, norm });
      }
    }

    if (matchedTzArtists.length > 0) {
      tzTracks.push({
        ...t,
        rank: tzTracks.length + 1,
        matchedTzArtists,
      });
    }
  }

  // Cap at Top 100 Tanzanian Shazam entries
  const filteredTracks = tzTracks.slice(0, 100);

  // Build artwork lookup from songs, spotify_catalog_cache, and all_time_entries + iTunes Search API fallback
  const artByTitle = new Map<string, string>();
  const registerArt = (rawT: string | null, url: string | null) => {
    if (!rawT || !url || !url.startsWith("http")) return;
    const low = rawT.toLowerCase().trim();
    const clean = low.replace(/\s*[\(\[].*?[\)\]]\s*/g, " ").replace(/\s+/g, " ").trim();
    if (low && !artByTitle.has(low)) artByTitle.set(low, url);
    if (clean && !artByTitle.has(clean)) artByTitle.set(clean, url);
  };
  for (const s of db
    .prepare("SELECT title, artwork_url FROM songs WHERE artwork_url IS NOT NULL AND artwork_url != ''")
    .all() as Array<{ title: string; artwork_url: string }>) {
    registerArt(s.title, s.artwork_url);
  }
  for (const c of db
    .prepare("SELECT title, artwork_url FROM spotify_catalog_cache WHERE artwork_url IS NOT NULL AND artwork_url != ''")
    .all() as Array<{ title: string; artwork_url: string }>) {
    registerArt(c.title, c.artwork_url);
  }
  for (const a of db
    .prepare("SELECT title, artwork_url FROM all_time_entries WHERE artwork_url IS NOT NULL AND artwork_url != ''")
    .all() as Array<{ title: string; artwork_url: string }>) {
    registerArt(a.title, a.artwork_url);
  }

  // Fetch cover art from Apple iTunes Search API ($0, public) for any Shazam track still missing cover art
  const tracksNeedingItunes = filteredTracks.filter((t) => {
    const low = t.title.toLowerCase().trim();
    const clean = low.replace(/\s*[\(\[].*?[\)\]]\s*/g, " ").replace(/\s+/g, " ").trim();
    return !artByTitle.has(low) && !artByTitle.has(clean);
  });
  for (let i = 0; i < tracksNeedingItunes.length; i += 6) {
    const batch = tracksNeedingItunes.slice(i, i + 6);
    await Promise.all(
      batch.map(async (t) => {
        try {
          const q = `${t.artist.split(/[,&]/)[0].trim()} ${t.title.replace(/\s*[\(\[].*?[\)\]]\s*/g, " ").trim()}`;
          const res = await fetch(
            `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=tz&entity=song&limit=3`,
            { signal: AbortSignal.timeout(5000), cache: "no-store" }
          );
          if (!res.ok) return;
          const data = (await res.json()) as {
            results?: Array<{ artworkUrl100?: string }>;
          };
          const rawArt = data.results?.[0]?.artworkUrl100;
          if (rawArt) {
            const hiRes = rawArt.replace(/100x100bb/i, "600x600bb");
            registerArt(t.title, hiRes);
          }
        } catch {
          // ignore network timeout
        }
      })
    );
  }

  // Load previous snapshot history per (chart_slug, periodType, scope) for accurate re-entry tracking
  const loadShazamHistory = (
    chartSlug: "shazam_songs" | "shazam_artists",
    periodType: "daily" | "weekly",
    periodKey: string,
    scope: "tanzanian" | "all_tz"
  ) => {
    const priorRows = db
      .prepare(
        `SELECT canonical_id, tracking_week, rank, peak_rank
         FROM chart_entries
         WHERE chart_slug = ? AND period_type = ? AND scope = ? AND tracking_week < ?
         ORDER BY tracking_week DESC`
      )
      .all(chartSlug, periodType, scope, periodKey) as Array<{
      canonical_id: string;
      tracking_week: string;
      rank: number;
      peak_rank: number;
    }>;
    const hasPrior = priorRows.length > 0;
    const latestPriorKey = priorRows[0]?.tracking_week ?? null;
    const byId = new Map<
      string,
      { lastRank: number | null; bestPeak: number; totalPeriods: number }
    >();
    for (const r of priorRows) {
      let h = byId.get(r.canonical_id);
      if (!h) {
        h = {
          lastRank: r.tracking_week === latestPriorKey ? r.rank : null,
          bestPeak: r.peak_rank,
          totalPeriods: 0,
        };
        byId.set(r.canonical_id, h);
      }
      h.bestPeak = Math.min(h.bestPeak, r.rank, r.peak_rank);
      h.totalPeriods += 1;
    }
    return { hasPrior, byId };
  };

  const resolveShazamMove = (
    rank: number,
    hasPrior: boolean,
    hist: { lastRank: number | null; bestPeak: number; totalPeriods: number } | undefined
  ) => {
    const lastRank = hasPrior ? hist?.lastRank ?? null : null;
    const peakRank = hist ? Math.min(hist.bestPeak, rank) : rank;
    const weeks = (hist?.totalPeriods ?? 0) + 1;
    let movementType: "inaugural" | "new" | "re-entry" | "up" | "down" | "same" = hasPrior
      ? "new"
      : "inaugural";
    let movementDelta: number | null = null;
    if (hasPrior) {
      if (lastRank !== null) {
        const diff = lastRank - rank;
        movementDelta = Math.abs(diff);
        if (diff > 0) movementType = "up";
        else if (diff < 0) movementType = "down";
        else movementType = "same";
      } else if (hist && hist.totalPeriods > 0) {
        movementType = "re-entry";
      }
    }
    return { lastRank, peakRank, weeks, movementType, movementDelta };
  };

  const writePeriod = (periodType: "daily" | "weekly", periodKey: string, scope: "tanzanian" | "all_tz") => {
    const history = loadShazamHistory("shazam_songs", periodType, periodKey, scope);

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
      ) VALUES (?, ?, 'shazam_songs', ?, ?, ?, ?, ?, ?, ?, ?, 'song', ?, NULL, ?, ?, ?, ?, ?, 1, 1, 1, ?, ?, ?)
    `);

    for (const t of filteredTracks) {
      const canonicalId = `shazam_song::${t.title.toLowerCase().trim()}::${t.artist.toLowerCase().trim()}`;
      const mv = resolveShazamMove(t.rank, history.hasPrior, history.byId.get(canonicalId));
      const movementType = history.hasPrior ? mv.movementType : t.movementType || "inaugural";
      const movementDelta = history.hasPrior ? mv.movementDelta : t.movementDelta;
      const cleanKey = t.title.toLowerCase().replace(/\s*[\(\[].*?[\)\]]\s*/g, " ").replace(/\s+/g, " ").trim();
      const matchedArtistImg =
        t.matchedTzArtists
          .map((ma) => tzArtistByNorm.get(ma.norm)?.imageUrl)
          .find((u): u is string => Boolean(u)) ?? null;
      const artworkUrl =
        artByTitle.get(t.title.toLowerCase().trim()) ||
        artByTitle.get(cleanKey) ||
        matchedArtistImg;
      const normPoints = Math.max(1, 101 - t.rank);

      ins.run(
        periodType,
        periodKey,
        scope,
        t.rank,
        mv.lastRank,
        mv.peakRank,
        mv.weeks,
        movementType,
        movementDelta,
        history.hasPrior ? 1 : 0,
        canonicalId,
        t.title,
        t.artist,
        t.artist.split(/[,&]/)[0].trim(),
        JSON.stringify(t.matchedTzArtists.map((a) => a.name)),
        artworkUrl,
        normPoints,
        JSON.stringify({
          shazam: {
            rank: t.rank,
            nationalRank: t.nationalRank,
            chartSize: filteredTracks.length,
          },
        }),
        now
      );
    }
  };

  for (const scope of ["tanzanian", "all_tz"] as const) {
    writePeriod("daily", today, scope);
    writePeriod("weekly", trackingWeek, scope);
  }

  // Aggregate Shazam top artists strictly for matched Tanzanian artists (solo, lead, & featured)
  const artistScores = new Map<string, { name: string; imageUrl: string | null; score: number; songs: number }>();
  for (const t of filteredTracks) {
    const pts = Math.max(1, 101 - t.rank);
    for (const tzArtist of t.matchedTzArtists) {
      const existing = artistScores.get(tzArtist.norm);
      if (existing) {
        existing.score += pts;
        existing.songs += 1;
      } else {
        artistScores.set(tzArtist.norm, {
          name: tzArtist.name,
          imageUrl: tzArtistByNorm.get(tzArtist.norm)?.imageUrl ?? null,
          score: pts,
          songs: 1,
        });
      }
    }
  }
  const rankedArtists = Array.from(artistScores.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 25);

  const writeArtists = (periodType: "daily" | "weekly", periodKey: string, scope: "tanzanian" | "all_tz") => {
    const history = loadShazamHistory("shazam_artists", periodType, periodKey, scope);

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
      ) VALUES (?, ?, 'shazam_artists', ?, ?, ?, ?, ?, ?, ?, ?, 'artist', ?, NULL, ?, ?, ?, '[]', ?, 1, 1, 1, ?, ?, ?)
    `);

    rankedArtists.forEach((a, idx) => {
      const rank = idx + 1;
      const canonicalId = `shazam_artist::${normalizeArtistName(a.name)}`;
      const mv = resolveShazamMove(rank, history.hasPrior, history.byId.get(canonicalId));
      ins.run(
        periodType,
        periodKey,
        scope,
        rank,
        mv.lastRank,
        mv.peakRank,
        mv.weeks,
        mv.movementType,
        mv.movementDelta,
        history.hasPrior ? 1 : 0,
        canonicalId,
        a.name,
        a.name,
        a.name,
        a.imageUrl,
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

  return {
    songsSynced: filteredTracks.length,
    artistsSynced: rankedArtists.length,
    scannedTotal: allTracks.length,
  };
}
