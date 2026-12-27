import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { normalizeArtistName, slugify } from "./normalize";
import { SEED_ARTISTS } from "./seed-artists";
import { SEED_CREATORS } from "./seed-creators";
import { seedDspRegistry } from "./dsp-registry";

const BUNDLED_DATA_DIR = path.join(process.cwd(), "data");
const SEED_DB_PATH = path.join(BUNDLED_DATA_DIR, "seed-charts.sqlite");
const SCHEMA_VERSION = "v2_cobalt";

function resolveRuntimeDbPath(): string {
  if (process.env.BONGO_DB_PATH) {
    return process.env.BONGO_DB_PATH;
  }
  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  if (!isServerless) {
    try {
      if (!fs.existsSync(BUNDLED_DATA_DIR)) {
        fs.mkdirSync(BUNDLED_DATA_DIR, { recursive: true });
      }
      fs.accessSync(BUNDLED_DATA_DIR, fs.constants.W_OK);
      const localPath = path.join(BUNDLED_DATA_DIR, "charts.sqlite");
      if (!fs.existsSync(localPath) && fs.existsSync(SEED_DB_PATH)) {
        fs.copyFileSync(SEED_DB_PATH, localPath);
      }
      return localPath;
    } catch {
      // Fall through to writable tmpdir
    }
  }

  const tmpDbPath = path.join(os.tmpdir(), `bongo-charts-${SCHEMA_VERSION}.sqlite`);
  if (!fs.existsSync(tmpDbPath) && fs.existsSync(SEED_DB_PATH)) {
    try {
      fs.copyFileSync(SEED_DB_PATH, tmpDbPath);
    } catch {
      // Ignore copy failure; fresh schema will initialize
    }
  }
  return tmpDbPath;
}

let singletonDb: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (singletonDb) return singletonDb;

  const runtimePath = resolveRuntimeDbPath();
  const db = new DatabaseSync(runtimePath);
  try {
    db.exec("PRAGMA journal_mode = WAL;");
  } catch {
    // Fallback to default journal mode if tmpfs does not support WAL
  }
  db.exec("PRAGMA foreign_keys = ON;");

  initSchema(db);
  runSafeColumnMigrations(db);
  seedInitialArtists(db);
  seedInitialCreators(db);
  seedDspRegistry(db);

  singletonDb = db;
  return db;
}

function ensureColumn(
  db: DatabaseSync,
  table: string,
  column: string,
  definition: string
): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function runSafeColumnMigrations(db: DatabaseSync): void {
  ensureColumn(db, "artists", "bio", "TEXT");
  ensureColumn(db, "artists", "deezer_artist_id", "TEXT");
  ensureColumn(db, "artists", "deezer_fans", "INTEGER");

  ensureColumn(db, "albums", "featured_artist_names", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "albums", "edition_tag", "TEXT");
  ensureColumn(db, "albums", "album_type", "TEXT NOT NULL DEFAULT 'Album'");
  ensureColumn(db, "albums", "track_count", "INTEGER");
  ensureColumn(db, "albums", "tracks_json", "TEXT NOT NULL DEFAULT '[]'");

  ensureColumn(db, "dsp_observations", "upstream_peak", "INTEGER");
  ensureColumn(db, "dsp_observations", "upstream_weeks", "INTEGER");

  ensureColumn(db, "chart_entries", "period_type", "TEXT NOT NULL DEFAULT 'weekly'");
  ensureColumn(db, "chart_entries", "main_artist", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "chart_entries", "featured_artists_json", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "chart_entries", "primary_artist_id", "TEXT");
  ensureColumn(db, "chart_entries", "has_history", "INTEGER NOT NULL DEFAULT 0");

  db.exec(
    "CREATE INDEX IF NOT EXISTS idx_chart_entity ON chart_entries(entity_type, canonical_id, tracking_week);"
  );
  db.exec(
    "CREATE INDEX IF NOT EXISTS idx_chart_period ON chart_entries(period_type, tracking_week, chart_slug, scope);"
  );
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS artists (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      normalized_name TEXT NOT NULL UNIQUE,
      is_tanzanian INTEGER NOT NULL DEFAULT 1,
      country_code TEXT NOT NULL DEFAULT 'TZ',
      spotify_id TEXT,
      apple_artist_id TEXT,
      youtube_channel_id TEXT,
      youtube_handle TEXT,
      deezer_artist_id TEXT,
      deezer_fans INTEGER,
      image_url TEXT,
      bio TEXT,
      spotify_followers INTEGER,
      spotify_popularity INTEGER,
      genres TEXT NOT NULL DEFAULT '[]',
      verified_by_admin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_artists_tz ON artists(is_tanzanian);
    CREATE INDEX IF NOT EXISTS idx_artists_spotify ON artists(spotify_id);
    CREATE INDEX IF NOT EXISTS idx_artists_apple ON artists(apple_artist_id);

    CREATE TABLE IF NOT EXISTS albums (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      normalized_title TEXT NOT NULL,
      primary_artist_id TEXT NOT NULL REFERENCES artists(id),
      artist_credit TEXT NOT NULL,
      featured_artist_names TEXT NOT NULL DEFAULT '[]',
      edition_tag TEXT,
      album_type TEXT NOT NULL DEFAULT 'Album',
      track_count INTEGER,
      tracks_json TEXT NOT NULL DEFAULT '[]',
      is_tanzanian INTEGER NOT NULL DEFAULT 1,
      upc TEXT,
      spotify_album_id TEXT,
      apple_collection_id TEXT,
      release_date TEXT,
      artwork_url TEXT,
      spotify_popularity INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(primary_artist_id, normalized_title)
    );

    CREATE INDEX IF NOT EXISTS idx_albums_tz ON albums(is_tanzanian);

    CREATE TABLE IF NOT EXISTS songs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      normalized_title TEXT NOT NULL,
      primary_artist_id TEXT NOT NULL REFERENCES artists(id),
      album_id TEXT REFERENCES albums(id),
      artist_credit TEXT NOT NULL,
      featured_artist_names TEXT NOT NULL DEFAULT '[]',
      is_tanzanian INTEGER NOT NULL DEFAULT 1,
      isrc TEXT,
      spotify_track_id TEXT,
      apple_track_id TEXT,
      duration_ms INTEGER,
      release_date TEXT,
      artwork_url TEXT,
      spotify_popularity INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(primary_artist_id, normalized_title)
    );

    CREATE INDEX IF NOT EXISTS idx_songs_tz ON songs(is_tanzanian);
    CREATE INDEX IF NOT EXISTS idx_songs_norm_title ON songs(normalized_title);
    CREATE INDEX IF NOT EXISTS idx_songs_isrc ON songs(isrc);

    CREATE TABLE IF NOT EXISTS dsp_integrations (
      dsp_slug TEXT PRIMARY KEY,
      route_slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      short_label TEXT NOT NULL,
      accent_hex TEXT NOT NULL DEFAULT '#0756C9',
      status TEXT NOT NULL DEFAULT 'unsupported',
      api_source_type TEXT NOT NULL,
      country_coverage TEXT NOT NULL,
      supported_categories_json TEXT NOT NULL DEFAULT '[]',
      available_metrics_json TEXT NOT NULL DEFAULT '[]',
      unavailable_metrics_note TEXT NOT NULL DEFAULT '',
      historical_available INTEGER NOT NULL DEFAULT 0,
      update_frequency TEXT NOT NULL DEFAULT '',
      platform_weight REAL NOT NULL DEFAULT 0.0,
      is_discovery_platform INTEGER NOT NULL DEFAULT 0,
      include_in_aggregate INTEGER NOT NULL DEFAULT 0,
      contribution_policy TEXT NOT NULL DEFAULT '',
      last_sync_at TEXT,
      error_status TEXT,
      sort_order INTEGER NOT NULL DEFAULT 99
    );

    CREATE TABLE IF NOT EXISTS chart_editions (
      id TEXT PRIMARY KEY,
      period_type TEXT NOT NULL,
      period_key TEXT NOT NULL,
      reporting_start TEXT NOT NULL,
      reporting_end TEXT NOT NULL,
      publication_date TEXT NOT NULL,
      last_updated_at TEXT NOT NULL,
      edition_status TEXT NOT NULL DEFAULT 'preliminary',
      has_prior_edition INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      UNIQUE(period_type, period_key)
    );

    CREATE TABLE IF NOT EXISTS dsp_mappings (
      id TEXT PRIMARY KEY,
      dsp TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      external_key TEXT NOT NULL,
      external_id TEXT,
      external_title TEXT NOT NULL,
      external_artist TEXT NOT NULL,
      external_url TEXT,
      artwork_url TEXT,
      canonical_id TEXT,
      confidence REAL NOT NULL DEFAULT 0.0,
      match_reason TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      reviewed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(dsp, entity_type, external_key)
    );

    CREATE INDEX IF NOT EXISTS idx_mappings_status ON dsp_mappings(status);
    CREATE INDEX IF NOT EXISTS idx_mappings_canonical ON dsp_mappings(entity_type, canonical_id);

    CREATE TABLE IF NOT EXISTS dsp_observations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      observed_date TEXT NOT NULL,
      tracking_week TEXT NOT NULL,
      dsp TEXT NOT NULL,
      chart_kind TEXT NOT NULL,
      external_key TEXT NOT NULL,
      rank INTEGER,
      movement TEXT,
      metric_value REAL,
      metric_delta REAL,
      upstream_peak INTEGER,
      upstream_weeks INTEGER,
      raw_artist TEXT NOT NULL,
      raw_title TEXT NOT NULL,
      artwork_url TEXT,
      external_url TEXT,
      source_url TEXT NOT NULL,
      source_updated_note TEXT,
      fetched_at TEXT NOT NULL,
      UNIQUE(observed_date, dsp, chart_kind, external_key)
    );

    CREATE INDEX IF NOT EXISTS idx_obs_week ON dsp_observations(tracking_week, dsp, chart_kind);

    CREATE TABLE IF NOT EXISTS chart_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_type TEXT NOT NULL DEFAULT 'weekly',
      tracking_week TEXT NOT NULL,
      chart_slug TEXT NOT NULL,
      scope TEXT NOT NULL,
      rank INTEGER NOT NULL,
      last_week_rank INTEGER,
      peak_rank INTEGER NOT NULL,
      weeks_on_chart INTEGER NOT NULL DEFAULT 1,
      movement_type TEXT NOT NULL DEFAULT 'inaugural',
      movement_delta INTEGER,
      has_history INTEGER NOT NULL DEFAULT 0,
      entity_type TEXT NOT NULL,
      canonical_id TEXT NOT NULL,
      primary_artist_id TEXT,
      display_title TEXT NOT NULL,
      display_artist TEXT NOT NULL,
      main_artist TEXT NOT NULL DEFAULT '',
      featured_artists_json TEXT NOT NULL DEFAULT '[]',
      artwork_url TEXT,
      is_tanzanian INTEGER NOT NULL DEFAULT 1,
      verified_match INTEGER NOT NULL DEFAULT 0,
      dsp_count INTEGER NOT NULL DEFAULT 1,
      total_points REAL NOT NULL,
      dsp_breakdown_json TEXT NOT NULL DEFAULT '{}',
      computed_at TEXT NOT NULL,
      UNIQUE(period_type, tracking_week, chart_slug, scope, rank)
    );

    CREATE INDEX IF NOT EXISTS idx_chart_lookup ON chart_entries(period_type, tracking_week, chart_slug, scope);

    CREATE TABLE IF NOT EXISTS sync_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at TEXT NOT NULL,
      finished_at TEXT,
      status TEXT NOT NULL,
      sources_json TEXT NOT NULL DEFAULT '[]',
      items_ingested INTEGER NOT NULL DEFAULT 0,
      new_matches_queued INTEGER NOT NULL DEFAULT 0,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS youtube_chart_sources (
      source_key TEXT PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'serpapi',
      country_code TEXT NOT NULL DEFAULT 'TZ',
      chart_type TEXT NOT NULL,
      period TEXT NOT NULL,
      display_name TEXT NOT NULL,
      source_url TEXT NOT NULL,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      last_success_at TEXT,
      last_failure_at TEXT,
      last_error TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS youtube_chart_snapshots (
      id TEXT PRIMARY KEY,
      source_key TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'serpapi',
      country_code TEXT NOT NULL DEFAULT 'TZ',
      chart_type TEXT NOT NULL,
      period TEXT NOT NULL,
      reporting_date TEXT NOT NULL,
      imported_at TEXT NOT NULL,
      entry_count INTEGER NOT NULL DEFAULT 0,
      extraction_status TEXT NOT NULL,
      is_published INTEGER NOT NULL DEFAULT 0,
      response_metadata_json TEXT NOT NULL DEFAULT '{}',
      UNIQUE(source_key, reporting_date)
    );

    CREATE TABLE IF NOT EXISTS youtube_chart_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      snapshot_id TEXT NOT NULL,
      rank INTEGER NOT NULL,
      previous_rank INTEGER,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      featured_artists_json TEXT NOT NULL DEFAULT '[]',
      video_id TEXT,
      video_url TEXT,
      channel_id TEXT,
      kgmid TEXT,
      views INTEGER,
      views_change_pct REAL,
      periods_on_chart INTEGER,
      peak_rank INTEGER,
      first_entry_date TEXT,
      release_date TEXT,
      thumbnail_url TEXT,
      canonical_song_id TEXT,
      canonical_artist_id TEXT,
      match_status TEXT NOT NULL DEFAULT 'matched',
      source_metadata_json TEXT NOT NULL DEFAULT '{}',
      UNIQUE(snapshot_id, rank)
    );

    CREATE TABLE IF NOT EXISTS youtube_chart_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_key TEXT NOT NULL,
      entity_key TEXT NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      best_rank INTEGER NOT NULL,
      first_seen_date TEXT NOT NULL,
      last_seen_date TEXT NOT NULL,
      total_appearances INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      UNIQUE(source_key, entity_key)
    );

    CREATE TABLE IF NOT EXISTS youtube_import_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_key TEXT NOT NULL,
      trigger_type TEXT NOT NULL,
      status TEXT NOT NULL,
      reporting_date TEXT,
      entries_imported INTEGER NOT NULL DEFAULT 0,
      warnings_json TEXT NOT NULL DEFAULT '[]',
      error_message TEXT,
      duration_ms INTEGER,
      created_at TEXT NOT NULL
    );

    INSERT OR IGNORE INTO youtube_chart_sources (source_key, provider, country_code, chart_type, period, display_name, source_url)
    VALUES
      ('youtube_videos_daily_tz', 'serpapi', 'TZ', 'music_videos', 'daily', 'YouTube Top 100 Music Videos – Daily (Tanzania)', 'https://charts.youtube.com/charts/TopVideos/tz/daily'),
      ('youtube_videos_weekly_tz', 'serpapi', 'TZ', 'music_videos', 'weekly', 'YouTube Top 100 Music Videos – Weekly (Tanzania)', 'https://charts.youtube.com/charts/TopVideos/tz/weekly'),
      ('youtube_songs_weekly_tz', 'serpapi', 'TZ', 'songs', 'weekly', 'YouTube Top 100 Songs – Weekly (Tanzania)', 'https://charts.youtube.com/charts/TopSongs/tz/weekly'),
      ('youtube_artists_weekly_tz', 'serpapi', 'TZ', 'artists', 'weekly', 'YouTube Top 50 Artists – Weekly (Tanzania)', 'https://charts.youtube.com/charts/TopArtists/tz/weekly');

    CREATE TABLE IF NOT EXISTS performance_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dsp TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_key TEXT NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      metric_type TEXT NOT NULL,
      metric_unit TEXT NOT NULL,
      metric_value REAL,
      previous_value REAL,
      metric_delta REAL,
      period_type TEXT NOT NULL,
      measurement_date TEXT NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'verified',
      source_url TEXT,
      ingested_at TEXT NOT NULL,
      UNIQUE(dsp, entity_type, entity_key, metric_type, period_type, measurement_date)
    );

    CREATE INDEX IF NOT EXISTS idx_perf_snap_lookup
      ON performance_snapshots(dsp, period_type, measurement_date);

    CREATE TABLE IF NOT EXISTS ingestion_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_key TEXT NOT NULL,
      dsp TEXT NOT NULL,
      trigger_type TEXT NOT NULL DEFAULT 'scheduled_cron',
      status TEXT NOT NULL,
      items_collected INTEGER NOT NULL DEFAULT 0,
      anomalies_detected INTEGER NOT NULL DEFAULT 0,
      retry_count INTEGER NOT NULL DEFAULT 0,
      last_attempted_at TEXT NOT NULL,
      last_succeeded_at TEXT,
      error_message TEXT,
      duration_ms INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_ingestion_runs_source
      ON ingestion_runs(source_key, last_attempted_at);

    CREATE TABLE IF NOT EXISTS content_items (
      id TEXT PRIMARY KEY,
      discovery_key TEXT NOT NULL,
      content_type TEXT NOT NULL,
      platform_target TEXT NOT NULL,
      headline TEXT NOT NULL,
      supporting_stat TEXT NOT NULL,
      caption TEXT NOT NULL,
      hashtags TEXT NOT NULL DEFAULT '',
      entity_title TEXT NOT NULL,
      entity_artist TEXT NOT NULL,
      dsp TEXT NOT NULL,
      chart_name TEXT NOT NULL,
      measurement_period TEXT NOT NULL,
      data_timestamp TEXT NOT NULL,
      source_label TEXT NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'verified',
      editorial_angle TEXT NOT NULL DEFAULT '',
      graphic_url TEXT,
      target_url TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      approved_by TEXT,
      approved_at TEXT,
      scheduled_for TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_content_items_status
      ON content_items(status, created_at);

    CREATE TABLE IF NOT EXISTS creators (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Entertainment',
      ig_username TEXT UNIQUE,
      tiktok_handle TEXT,
      fb_page_url TEXT,
      youtube_channel_id TEXT,
      avatar_url TEXT,
      is_tanzanian INTEGER NOT NULL DEFAULT 1,
      active INTEGER NOT NULL DEFAULT 1,
      last_fetched_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_creators_tz_cat
      ON creators(is_tanzanian, active, category);

    CREATE TABLE IF NOT EXISTS creator_snapshots (
      platform TEXT NOT NULL,
      creator_id TEXT NOT NULL,
      snapshot_date TEXT NOT NULL,
      followers_count INTEGER,
      media_count INTEGER,
      daily_views INTEGER,
      weekly_views INTEGER,
      follower_delta_daily INTEGER,
      follower_delta_weekly INTEGER,
      engagement_rate REAL,
      ingested_at TEXT NOT NULL,
      PRIMARY KEY (platform, creator_id, snapshot_date)
    );

    CREATE INDEX IF NOT EXISTS idx_creator_snaps_date
      ON creator_snapshots(platform, snapshot_date);

    CREATE TABLE IF NOT EXISTS creator_media_snapshots (
      platform TEXT NOT NULL,
      creator_id TEXT NOT NULL,
      media_id TEXT NOT NULL,
      snapshot_date TEXT NOT NULL,
      view_count INTEGER,
      like_count INTEGER,
      comments_count INTEGER,
      media_type TEXT,
      published_at TEXT,
      PRIMARY KEY (platform, creator_id, media_id, snapshot_date)
    );

    CREATE INDEX IF NOT EXISTS idx_creator_media_lookup
      ON creator_media_snapshots(platform, creator_id, snapshot_date);

    CREATE TABLE IF NOT EXISTS spotify_catalog_cache (
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      artist_spotify_id TEXT,
      title TEXT NOT NULL,
      artist_name TEXT NOT NULL,
      artwork_url TEXT,
      album_type TEXT,
      total_tracks INTEGER,
      total_streams INTEGER NOT NULL DEFAULT 0,
      previous_streams INTEGER,
      daily_streams INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'spotify23',
      fetched_at TEXT NOT NULL,
      PRIMARY KEY (entity_type, entity_id)
    );

    CREATE INDEX IF NOT EXISTS idx_sp_cache_lookup
      ON spotify_catalog_cache(entity_type, artist_spotify_id, fetched_at);

    CREATE TABLE IF NOT EXISTS profile_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL CHECK (role IN ('artist', 'creator')),
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      stage_name TEXT NOT NULL,
      social_links_json TEXT NOT NULL DEFAULT '{}',
      dsp_links_json TEXT NOT NULL DEFAULT '{}',
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      validation_json TEXT NOT NULL DEFAULT '{}',
      flagged_count INTEGER NOT NULL DEFAULT 0,
      admin_notes TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT,
      connected_entity_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_profile_submissions_status
      ON profile_submissions(status, created_at DESC);

    CREATE TABLE IF NOT EXISTS album_tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      album_id TEXT NOT NULL,
      track_number INTEGER,
      title TEXT NOT NULL,
      normalized_title TEXT NOT NULL,
      artist_name TEXT NOT NULL,
      duration_ms INTEGER,
      isrc TEXT,
      source TEXT NOT NULL DEFAULT 'apple_music',
      external_track_id TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(album_id, normalized_title)
    );

    CREATE INDEX IF NOT EXISTS idx_album_tracks_album
      ON album_tracks(album_id, track_number);

    CREATE TABLE IF NOT EXISTS youtube_album_videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      album_id TEXT NOT NULL,
      album_track_id INTEGER NOT NULL,
      video_id TEXT NOT NULL,
      video_type TEXT NOT NULL CHECK (video_type IN ('official_video', 'official_audio', 'lyric_video', 'visualizer')),
      raw_title TEXT NOT NULL,
      channel_id TEXT,
      channel_title TEXT,
      published_at TEXT,
      latest_views INTEGER NOT NULL DEFAULT 0,
      last_checked_at TEXT NOT NULL,
      match_reason TEXT,
      UNIQUE(album_id, video_id)
    );

    CREATE INDEX IF NOT EXISTS idx_yt_album_videos_album
      ON youtube_album_videos(album_id, video_type);

    CREATE INDEX IF NOT EXISTS idx_yt_album_videos_vid
      ON youtube_album_videos(video_id);

    CREATE TABLE IF NOT EXISTS youtube_album_video_snapshots (
      video_id TEXT NOT NULL,
      snapshot_date TEXT NOT NULL,
      view_count INTEGER NOT NULL,
      captured_at TEXT NOT NULL,
      PRIMARY KEY(video_id, snapshot_date)
    );

    CREATE TABLE IF NOT EXISTS youtube_artist_channel_snapshots (
      artist_id TEXT NOT NULL,
      snapshot_date TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      channel_title TEXT,
      total_views INTEGER NOT NULL,
      subscribers INTEGER,
      video_count INTEGER,
      source TEXT NOT NULL DEFAULT 'youtube_about_direct',
      captured_at TEXT NOT NULL,
      PRIMARY KEY(artist_id, snapshot_date)
    );

    CREATE INDEX IF NOT EXISTS idx_yt_artist_chan_snap_date
      ON youtube_artist_channel_snapshots(snapshot_date DESC, total_views DESC);
  `);

  const subMigrations = [
    "ALTER TABLE profile_submissions ADD COLUMN validation_json TEXT NOT NULL DEFAULT '{}'",
    "ALTER TABLE profile_submissions ADD COLUMN flagged_count INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE profile_submissions ADD COLUMN admin_notes TEXT",
    "ALTER TABLE profile_submissions ADD COLUMN reviewed_by TEXT",
    "ALTER TABLE profile_submissions ADD COLUMN reviewed_at TEXT",
    "ALTER TABLE profile_submissions ADD COLUMN connected_entity_id TEXT",
    "ALTER TABLE profile_submissions ADD COLUMN updated_at TEXT",
  ];
  for (const sql of subMigrations) {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  }
}

function seedInitialArtists(db: DatabaseSync): void {
  const countRow = db.prepare("SELECT COUNT(*) as cnt FROM artists").get() as { cnt: number };
  if (countRow && countRow.cnt > 0) return;

  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT OR IGNORE INTO artists (
      id, name, normalized_name, is_tanzanian, country_code,
      apple_artist_id, youtube_handle, genres, verified_by_admin, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const artist of SEED_ARTISTS) {
    const norm = normalizeArtistName(artist.name);
    if (!norm) continue;
    const id = `art_${slugify(artist.name)}`;
    insert.run(
      id,
      artist.name,
      norm,
      artist.is_tanzanian,
      artist.country_code,
      artist.apple_artist_id ?? null,
      artist.youtube_handle ?? null,
      JSON.stringify(artist.genres),
      1,
      now,
      now
    );
  }
}

function seedInitialCreators(db: DatabaseSync): void {
  const countRow = db.prepare("SELECT COUNT(*) as cnt FROM creators").get() as { cnt: number };
  if (countRow && countRow.cnt > 0) return;

  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT OR IGNORE INTO creators (
      id, name, category, ig_username, is_tanzanian, active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 1, 1, ?, ?)
  `);

  for (const c of SEED_CREATORS) {
    const handle = c.ig_username.replace(/^@/, "").trim().toLowerCase();
    if (!handle) continue;
    const id = `crt_${slugify(handle)}`;
    insert.run(id, c.name, c.category, handle, now, now);
  }
}
