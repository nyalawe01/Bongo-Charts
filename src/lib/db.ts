import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { normalizeArtistName, slugify } from "./normalize";
import { SEED_ARTISTS } from "./seed-artists";

const BUNDLED_DATA_DIR = path.join(process.cwd(), "data");
const SEED_DB_PATH = path.join(BUNDLED_DATA_DIR, "seed-charts.sqlite");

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

  const tmpDbPath = path.join(os.tmpdir(), "bongo-charts.sqlite");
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
  seedInitialArtists(db);

  singletonDb = db;
  return db;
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
      image_url TEXT,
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
      tracking_week TEXT NOT NULL,
      chart_slug TEXT NOT NULL,
      scope TEXT NOT NULL,
      rank INTEGER NOT NULL,
      last_week_rank INTEGER,
      peak_rank INTEGER NOT NULL,
      weeks_on_chart INTEGER NOT NULL DEFAULT 1,
      movement_type TEXT NOT NULL DEFAULT 'new',
      movement_delta INTEGER,
      entity_type TEXT NOT NULL,
      canonical_id TEXT NOT NULL,
      display_title TEXT NOT NULL,
      display_artist TEXT NOT NULL,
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
