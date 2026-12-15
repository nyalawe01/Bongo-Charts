import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { normalizeArtistName, slugify } from "./normalize";
import { SEED_ARTISTS } from "./seed-artists";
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
      UNIQUE(tracking_week, chart_slug, scope, rank)
    );

    CREATE INDEX IF NOT EXISTS idx_chart_lookup ON chart_entries(tracking_week, chart_slug, scope);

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
  `);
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
