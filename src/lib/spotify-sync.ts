import { getDb } from "./db";
import { getTrackingWeekEndingThursday } from "./normalize";
import { fetchSpotifyRapidTanzaniaCatalog } from "./connectors/spotify-rapidapi";

export async function syncSpotifyRapidCharts(): Promise<{
  artistsSynced: number;
  songsCount: number;
  albumsCount: number;
  monthlyListenersCount: number;
}> {
  const catalog = await fetchSpotifyRapidTanzaniaCatalog();
  if (catalog.length === 0) {
    return { artistsSynced: 0, songsCount: 0, albumsCount: 0, monthlyListenersCount: 0 };
  }

  const db = getDb();
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const trackingWeek = getTrackingWeekEndingThursday(new Date());

  // 1. Aggregate unique songs by spotifyTrackId (exact playcount)
  const songMap = new Map<
    string,
    {
      id: string;
      title: string;
      artist: string;
      mainArtist: string;
      featured: string[];
      playcount: number;
      artworkUrl: string | null;
      albumName: string | null;
      albumId: string | null;
    }
  >();

  // 2. Aggregate artist total streams across solo + featured tracks
  const artistTotalMap = new Map<
    string,
    {
      name: string;
      avatarUrl: string | null;
      totalStreams: number;
      monthlyListeners: number;
      followers: number;
      spotifyArtistId: string;
    }
  >();

  for (const a of catalog) {
    artistTotalMap.set(a.name.toLowerCase(), {
      name: a.name,
      avatarUrl: a.avatarUrl,
      totalStreams: 0,
      monthlyListeners: a.monthlyListeners,
      followers: a.followers,
      spotifyArtistId: a.spotifyArtistId,
    });
  }

  // 3. Aggregate albums by albumName/albumId
  const albumMap = new Map<
    string,
    {
      albumId: string;
      title: string;
      artist: string;
      artworkUrl: string | null;
      totalStreams: number;
    }
  >();

  for (const a of catalog) {
    for (const t of a.topTracks) {
      const existing = songMap.get(t.spotifyTrackId);
      if (!existing || t.playcount > existing.playcount) {
        const mainArtist = t.artists[0] || a.name;
        const featured = t.artists.slice(1);
        songMap.set(t.spotifyTrackId, {
          id: t.spotifyTrackId,
          title: t.title,
          artist:
            featured.length > 0
              ? `${mainArtist} feat. ${featured.join(", ")}`
              : mainArtist,
          mainArtist,
          featured,
          playcount: t.playcount,
          artworkUrl: t.artworkUrl,
          albumName: t.albumName,
          albumId: t.albumId,
        });
      }
    }
  }

  // Sum solo + featured streams per tracked Tanzanian artist and per album
  for (const s of songMap.values()) {
    const participants = [s.mainArtist, ...s.featured];
    for (const p of participants) {
      const key = p.trim().toLowerCase();
      const rec = artistTotalMap.get(key);
      if (rec) {
        rec.totalStreams += s.playcount;
      }
    }
    if (s.albumName && s.albumName.toLowerCase() !== s.title.toLowerCase()) {
      const albKey = `${s.mainArtist.toLowerCase()}::${s.albumName.toLowerCase()}`;
      const existingAlb = albumMap.get(albKey);
      if (existingAlb) {
        existingAlb.totalStreams += s.playcount;
      } else {
        albumMap.set(albKey, {
          albumId: s.albumId || albKey,
          title: s.albumName,
          artist: s.mainArtist,
          artworkUrl: s.artworkUrl,
          totalStreams: s.playcount,
        });
      }
    }
  }

  const rankedSongs = Array.from(songMap.values())
    .filter((s) => s.playcount > 0)
    .sort((a, b) => b.playcount - a.playcount)
    .slice(0, 50);

  const rankedByListeners = Array.from(artistTotalMap.values())
    .filter((a) => a.monthlyListeners > 0)
    .sort((a, b) => b.monthlyListeners - a.monthlyListeners)
    .slice(0, 25);

  const rankedByTotalStreams = Array.from(artistTotalMap.values())
    .filter((a) => a.totalStreams > 0)
    .sort((a, b) => b.totalStreams - a.totalStreams)
    .slice(0, 25);

  const rankedAlbums = Array.from(albumMap.values())
    .filter((a) => a.totalStreams > 0)
    .sort((a, b) => b.totalStreams - a.totalStreams)
    .slice(0, 25);

  // Write into all_time_entries table for /charts/all-time/spotify/[category]
  const writeAllTime = (
    category: "songs" | "artists" | "albums",
    rows: Array<{
      title: string;
      artist: string;
      artworkUrl: string | null;
      totalStreams: number;
    }>
  ) => {
    db.prepare(
      "DELETE FROM all_time_entries WHERE platform = 'spotify' AND category = ?"
    ).run(category);
    const ins = db.prepare(`
      INSERT INTO all_time_entries (
        platform, category, snapshot_date, rank, previous_rank, peak_rank,
        first_entry_date, entity_key, title, artist, artwork_url,
        total_streams, streams_delta, breakdown_json
      ) VALUES ('spotify', ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, NULL, '{}')
    `);
    rows.forEach((r, idx) => {
      const rank = idx + 1;
      const entityKey = `spotify::${category}::${r.title.toLowerCase()}::${r.artist.toLowerCase()}`;
      ins.run(
        category,
        today,
        rank,
        rank,
        today,
        entityKey,
        r.title,
        r.artist,
        r.artworkUrl,
        r.totalStreams
      );
    });
  };

  writeAllTime(
    "songs",
    rankedSongs.map((s) => ({
      title: s.title,
      artist: s.artist,
      artworkUrl: s.artworkUrl,
      totalStreams: s.playcount,
    }))
  );
  writeAllTime(
    "artists",
    rankedByTotalStreams.map((a) => ({
      title: a.name,
      artist: a.name,
      artworkUrl: a.avatarUrl,
      totalStreams: a.totalStreams,
    }))
  );
  writeAllTime(
    "albums",
    rankedAlbums.map((a) => ({
      title: a.title,
      artist: a.artist,
      artworkUrl: a.artworkUrl,
      totalStreams: a.totalStreams,
    }))
  );

  // Write spotify_artists (Monthly Listeners) and spotify_songs into chart_entries
  const writeChartEntries = (
    periodType: "weekly" | "daily",
    periodKey: string,
    scope: "tanzanian" | "all_tz"
  ) => {
    db.prepare(
      "DELETE FROM chart_entries WHERE period_type = ? AND tracking_week = ? AND chart_slug IN ('spotify_artists', 'spotify_songs') AND scope = ?"
    ).run(periodType, periodKey, scope);

    const ins = db.prepare(`
      INSERT INTO chart_entries (
        period_type, tracking_week, chart_slug, scope, rank,
        last_week_rank, peak_rank, weeks_on_chart, movement_type, movement_delta,
        has_history, entity_type, canonical_id, primary_artist_id,
        display_title, display_artist, main_artist, featured_artists_json,
        artwork_url, is_tanzanian, verified_match, dsp_count, total_points,
        dsp_breakdown_json, computed_at
      ) VALUES (?, ?, ?, ?, ?, NULL, ?, 1, 'inaugural', NULL, 0, ?, ?, NULL, ?, ?, ?, ?, ?, 1, 1, 1, ?, ?, ?)
    `);

    rankedByListeners.forEach((a, idx) => {
      const rank = idx + 1;
      ins.run(
        periodType,
        periodKey,
        "spotify_artists",
        scope,
        rank,
        rank,
        "artist",
        `spotify_artist::${a.spotifyArtistId}`,
        a.name,
        a.name,
        a.name,
        "[]",
        a.avatarUrl,
        a.monthlyListeners,
        JSON.stringify({
          spotify: {
            rank,
            streams: a.monthlyListeners,
            followers: a.followers,
            totalStreams: a.totalStreams,
          },
        }),
        now
      );
    });

    rankedSongs.forEach((s, idx) => {
      const rank = idx + 1;
      ins.run(
        periodType,
        periodKey,
        "spotify_songs",
        scope,
        rank,
        rank,
        "song",
        `spotify_track::${s.id}`,
        s.title,
        s.artist,
        s.mainArtist,
        JSON.stringify(s.featured),
        s.artworkUrl,
        s.playcount,
        JSON.stringify({
          spotify: {
            rank,
            streams: s.playcount,
          },
        }),
        now
      );
    });
  };

  writeChartEntries("weekly", trackingWeek, "tanzanian");
  writeChartEntries("weekly", trackingWeek, "all_tz");
  writeChartEntries("daily", today, "tanzanian");
  writeChartEntries("daily", today, "all_tz");

  // Mark Spotify as operational in dsp_integrations
  db.prepare(
    "UPDATE dsp_integrations SET status = 'operational', last_sync_at = ?, error_status = NULL WHERE dsp_slug = 'spotify'"
  ).run(now);

  return {
    artistsSynced: catalog.length,
    songsCount: rankedSongs.length,
    albumsCount: rankedAlbums.length,
    monthlyListenersCount: rankedByListeners.length,
  };
}
