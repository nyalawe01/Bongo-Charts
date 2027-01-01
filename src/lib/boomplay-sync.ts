import { getDb } from "./db";
import { getTrackingWeekEndingThursday } from "./normalize";
import { fetchBoomplayTanzaniaData, hasBoomplayCredentials } from "./connectors/boomplay-rapidapi";

export async function syncBoomplayTanzaniaCharts(): Promise<{
  weeklySongs: number;
  dailySongs: number;
  weeklyArtists: number;
  weeklyAlbums: number;
  errors: string[];
}> {
  if (!hasBoomplayCredentials()) {
    return {
      weeklySongs: 0,
      dailySongs: 0,
      weeklyArtists: 0,
      weeklyAlbums: 0,
      errors: ["RAPIDAPI_KEY is not configured"],
    };
  }

  const data = await fetchBoomplayTanzaniaData();
  const total =
    data.weeklySongs.length +
    data.dailySongs.length +
    data.weeklyArtists.length +
    data.weeklyAlbums.length;
  if (total === 0) {
    if (data.errors.length > 0) {
      const db = getDb();
      db.prepare(
        `UPDATE dsp_integrations SET error_status = ? WHERE dsp_slug = 'boomplay'`
      ).run(data.errors[0].slice(0, 300));
    }
    return {
      weeklySongs: 0,
      dailySongs: 0,
      weeklyArtists: 0,
      weeklyAlbums: 0,
      errors: data.errors,
    };
  }

  const db = getDb();
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const trackingWeek = getTrackingWeekEndingThursday(new Date());

  const insEntry = db.prepare(`
    INSERT INTO chart_entries (
      period_type, tracking_week, chart_slug, scope, rank,
      last_week_rank, peak_rank, weeks_on_chart, movement_type, movement_delta,
      has_history, entity_type, canonical_id, primary_artist_id,
      display_title, display_artist, main_artist, featured_artists_json,
      artwork_url, is_tanzanian, verified_match, dsp_count, total_points,
      dsp_breakdown_json, computed_at
    ) VALUES (?, ?, ?, ?, ?, NULL, ?, 1, ?, ?, 0, ?, ?, NULL, ?, ?, ?, '[]', ?, 1, 1, 1, ?, ?, ?)
  `);

  const insSnap = db.prepare(`
    INSERT OR IGNORE INTO performance_snapshots (
      dsp, entity_type, entity_key, title, artist, metric_type, metric_unit,
      metric_value, previous_value, metric_delta, period_type, measurement_date,
      verification_status, source_url, ingested_at
    ) VALUES ('boomplay', ?, ?, ?, ?, 'boomplay_plays', 'plays', ?, NULL, NULL, ?, ?, 'verified', NULL, ?)
  `);

  const writeSongs = (
    periodType: "weekly" | "daily",
    periodKey: string,
    songs: typeof data.weeklySongs
  ) => {
    if (songs.length === 0) return;
    for (const scope of ["tanzanian", "all_tz"] as const) {
      db.prepare(
        "DELETE FROM chart_entries WHERE chart_slug = 'boomplay_songs' AND period_type = ? AND tracking_week = ? AND scope = ?"
      ).run(periodType, periodKey, scope);
      songs.forEach((s, idx) => {
        const seqRank = idx + 1;
        const movementType =
          s.rankChange === null
            ? "same"
            : s.rankChange > 0
            ? "up"
            : s.rankChange < 0
            ? "down"
            : "same";
        insEntry.run(
          periodType,
          periodKey,
          "boomplay_songs",
          scope,
          seqRank,
          seqRank,
          movementType,
          s.rankChange !== null ? Math.abs(s.rankChange) : null,
          "song",
          `boomplay_song::${s.id}`,
          s.title,
          s.artist,
          s.artist.split(/[,&]|\s+feat\.?\s+/i)[0].trim(),
          s.artworkUrl,
          s.playCount ?? Math.max(1, 101 - seqRank),
          JSON.stringify({
            boomplay: {
              rank: seqRank,
              streams: s.playCount ?? undefined,
            },
          }),
          now
        );
      });
    }
    songs.forEach((s) => {
      if (s.playCount && s.playCount > 0) {
        insSnap.run("song", s.id, s.title, s.artist, s.playCount, periodType, today, now);
      }
    });
  };

  writeSongs("weekly", trackingWeek, data.weeklySongs);
  writeSongs("daily", today, data.dailySongs);

  if (data.weeklyArtists.length > 0) {
    for (const scope of ["tanzanian", "all_tz"] as const) {
      db.prepare(
        "DELETE FROM chart_entries WHERE chart_slug = 'boomplay_artists' AND period_type = 'weekly' AND tracking_week = ? AND scope = ?"
      ).run(trackingWeek, scope);
      data.weeklyArtists.forEach((a) => {
        insEntry.run(
          "weekly",
          trackingWeek,
          "boomplay_artists",
          scope,
          a.rank,
          a.rank,
          "same",
          null,
          "artist",
          `boomplay_artist::${a.id}`,
          a.name,
          a.name,
          a.name,
          a.avatarUrl,
          a.playCount ?? Math.max(1, 51 - a.rank),
          JSON.stringify({
            boomplay: {
              rank: a.rank,
              streams: a.playCount ?? undefined,
              followers: a.followerCount ?? undefined,
            },
          }),
          now
        );
      });
    }
    data.weeklyArtists.forEach((a) => {
      if (a.playCount && a.playCount > 0) {
        insSnap.run("artist", a.id, a.name, a.name, a.playCount, "weekly", today, now);
      }
    });
  }

  if (data.weeklyAlbums.length > 0) {
    for (const scope of ["tanzanian", "all_tz"] as const) {
      db.prepare(
        "DELETE FROM chart_entries WHERE chart_slug = 'boomplay_albums' AND period_type = 'weekly' AND tracking_week = ? AND scope = ?"
      ).run(trackingWeek, scope);
      data.weeklyAlbums.forEach((alb) => {
        insEntry.run(
          "weekly",
          trackingWeek,
          "boomplay_albums",
          scope,
          alb.rank,
          alb.rank,
          "same",
          null,
          "album",
          `boomplay_album::${alb.id}`,
          alb.title,
          alb.artist,
          alb.artist,
          alb.artworkUrl,
          alb.playCount ?? Math.max(1, 51 - alb.rank),
          JSON.stringify({
            boomplay: {
              rank: alb.rank,
              streams: alb.playCount ?? undefined,
            },
          }),
          now
        );
      });
    }
    data.weeklyAlbums.forEach((alb) => {
      if (alb.playCount && alb.playCount > 0) {
        insSnap.run("album", alb.id, alb.title, alb.artist, alb.playCount, "weekly", today, now);
      }
    });
  }

  db.prepare(
    `UPDATE dsp_integrations
     SET status = 'operational', include_in_aggregate = 1, last_sync_at = ?, error_status = NULL
     WHERE dsp_slug = 'boomplay'`
  ).run(now);

  return {
    weeklySongs: data.weeklySongs.length,
    dailySongs: data.dailySongs.length,
    weeklyArtists: data.weeklyArtists.length,
    weeklyAlbums: data.weeklyAlbums.length,
    errors: data.errors,
  };
}
