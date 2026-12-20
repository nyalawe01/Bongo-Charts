-- ============================================================================
-- BONGO CHARTS — CORE SUPABASE POSTGRESQL SCHEMA (MIGRATION 002)
-- Authoritative persistent database for Artists, Songs, Albums, DSP Mappings,
-- Time-Series Observations, Weekly/Monthly/Daily Charts, Lifetime Charts,
-- RBAC Admin Security, Audit Logs, and Operational Monitoring.
-- ============================================================================

-- 1. ARTISTS (Canonical Entity)
CREATE TABLE IF NOT EXISTS public.artists (
  id TEXT PRIMARY KEY,
  canonical_name TEXT NOT NULL,
  normalized_name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  image_url TEXT,
  biography TEXT,
  country TEXT NOT NULL DEFAULT 'TZ',
  is_tanzanian BOOLEAN NOT NULL DEFAULT FALSE,
  spotify_artist_id TEXT,
  spotify_url TEXT,
  youtube_channel_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  youtube_handles JSONB NOT NULL DEFAULT '[]'::jsonb,
  audiomack_slug TEXT,
  audiomack_url TEXT,
  apple_music_id TEXT,
  other_dsp_ids JSONB NOT NULL DEFAULT '{}'::jsonb,
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'verified', 'needs_review')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_artists_is_tz ON public.artists(is_tanzanian);
CREATE INDEX IF NOT EXISTS idx_artists_spotify_id ON public.artists(spotify_artist_id) WHERE spotify_artist_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_artists_audiomack_slug ON public.artists(audiomack_slug) WHERE audiomack_slug IS NOT NULL;

-- 2. ALBUMS & EPs (Canonical Entity)
CREATE TABLE IF NOT EXISTS public.albums (
  id TEXT PRIMARY KEY,
  canonical_title TEXT NOT NULL,
  normalized_title TEXT NOT NULL,
  primary_artist_id TEXT NOT NULL REFERENCES public.artists(id) ON DELETE RESTRICT,
  artist_credit TEXT NOT NULL,
  featured_artist_names JSONB NOT NULL DEFAULT '[]'::jsonb,
  release_date DATE,
  artwork_url TEXT,
  album_type TEXT NOT NULL DEFAULT 'album'
    CHECK (album_type IN ('album', 'ep', 'single', 'compilation', 'deluxe', 'other')),
  edition_tag TEXT,
  upc TEXT,
  isrc TEXT,
  dsp_ids JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_tanzanian BOOLEAN NOT NULL DEFAULT FALSE,
  first_observed_date DATE,
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'verified', 'needs_review')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(primary_artist_id, normalized_title, album_type)
);

CREATE INDEX IF NOT EXISTS idx_albums_primary_artist ON public.albums(primary_artist_id);
CREATE INDEX IF NOT EXISTS idx_albums_is_tz ON public.albums(is_tanzanian);
CREATE INDEX IF NOT EXISTS idx_albums_upc ON public.albums(upc) WHERE upc IS NOT NULL;

-- 3. SONGS (Canonical Entity)
CREATE TABLE IF NOT EXISTS public.songs (
  id TEXT PRIMARY KEY,
  canonical_title TEXT NOT NULL,
  normalized_title TEXT NOT NULL,
  primary_artist_id TEXT NOT NULL REFERENCES public.artists(id) ON DELETE RESTRICT,
  artist_credit TEXT NOT NULL,
  featured_artist_names JSONB NOT NULL DEFAULT '[]'::jsonb,
  album_id TEXT REFERENCES public.albums(id) ON DELETE SET NULL,
  release_date DATE,
  isrc TEXT,
  artwork_url TEXT,
  genre TEXT,
  is_tanzanian BOOLEAN NOT NULL DEFAULT FALSE,
  first_observed_date DATE,
  official_references JSONB NOT NULL DEFAULT '{}'::jsonb,
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'verified', 'needs_review')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(primary_artist_id, normalized_title)
);

CREATE INDEX IF NOT EXISTS idx_songs_primary_artist ON public.songs(primary_artist_id);
CREATE INDEX IF NOT EXISTS idx_songs_album_id ON public.songs(album_id) WHERE album_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_songs_is_tz ON public.songs(is_tanzanian);
CREATE INDEX IF NOT EXISTS idx_songs_isrc ON public.songs(isrc) WHERE isrc IS NOT NULL;

-- 4. ALBUM-TRACK RELATIONSHIPS (Supports deluxe/re-releases without double-counting)
CREATE TABLE IF NOT EXISTS public.album_tracks (
  id BIGSERIAL PRIMARY KEY,
  album_id TEXT NOT NULL REFERENCES public.albums(id) ON DELETE CASCADE,
  song_id TEXT NOT NULL REFERENCES public.songs(id) ON DELETE CASCADE,
  track_number INTEGER,
  disc_number INTEGER NOT NULL DEFAULT 1,
  mapping_status TEXT NOT NULL DEFAULT 'approved'
    CHECK (mapping_status IN ('pending', 'approved', 'rejected', 'needs_review')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(album_id, song_id)
);

CREATE INDEX IF NOT EXISTS idx_album_tracks_album ON public.album_tracks(album_id);
CREATE INDEX IF NOT EXISTS idx_album_tracks_song ON public.album_tracks(song_id);

-- 5. DSP INTEGRATIONS REGISTRY
CREATE TABLE IF NOT EXISTS public.dsp_integrations (
  dsp_slug TEXT PRIMARY KEY,
  route_slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  short_label TEXT NOT NULL,
  accent_hex TEXT NOT NULL DEFAULT '#0756C9',
  status TEXT NOT NULL DEFAULT 'unsupported'
    CHECK (status IN ('operational', 'partial', 'unsupported', 'degraded')),
  api_source_type TEXT NOT NULL,
  country_coverage TEXT NOT NULL,
  supported_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  available_metrics JSONB NOT NULL DEFAULT '[]'::jsonb,
  unavailable_metrics_note TEXT,
  historical_available BOOLEAN NOT NULL DEFAULT FALSE,
  update_frequency TEXT NOT NULL DEFAULT 'Weekly',
  platform_weight NUMERIC(5,3) NOT NULL DEFAULT 1.000,
  lifetime_weight NUMERIC(5,3) NOT NULL DEFAULT 1.000,
  is_discovery_platform BOOLEAN NOT NULL DEFAULT FALSE,
  include_in_aggregate BOOLEAN NOT NULL DEFAULT FALSE,
  contribution_policy TEXT,
  last_sync_at TIMESTAMPTZ,
  error_status TEXT,
  sort_order INTEGER NOT NULL DEFAULT 50,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. DSP MAPPINGS (Supports multiple YouTube uploads per canonical song + human approval)
CREATE TABLE IF NOT EXISTS public.dsp_mappings (
  id BIGSERIAL PRIMARY KEY,
  dsp TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('artist', 'song', 'album')),
  external_key TEXT NOT NULL,
  external_id TEXT NOT NULL,
  upload_role TEXT NOT NULL DEFAULT 'primary'
    CHECK (upload_role IN ('primary', 'official_video', 'official_audio', 'lyric_video', 'visualizer', 'topic', 'other')),
  external_title TEXT NOT NULL,
  external_artist TEXT NOT NULL,
  external_url TEXT,
  artwork_url TEXT,
  canonical_id TEXT NOT NULL,
  match_confidence NUMERIC(4,3) NOT NULL DEFAULT 0.000,
  mapping_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (mapping_status IN ('pending', 'approved', 'rejected', 'needs_review')),
  is_excluded BOOLEAN NOT NULL DEFAULT FALSE,
  reason TEXT,
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(dsp, external_key)
);

CREATE INDEX IF NOT EXISTS idx_dsp_mappings_canonical ON public.dsp_mappings(entity_type, canonical_id);
CREATE INDEX IF NOT EXISTS idx_dsp_mappings_status ON public.dsp_mappings(mapping_status);
CREATE INDEX IF NOT EXISTS idx_dsp_mappings_dsp_ext ON public.dsp_mappings(dsp, external_id);

-- 7. DSP OBSERVATIONS (Immutable Time-Series of Raw & Normalized Platform Metrics)
CREATE TABLE IF NOT EXISTS public.dsp_observations (
  id BIGSERIAL PRIMARY KEY,
  dsp TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT 'song' CHECK (entity_type IN ('artist', 'song', 'album')),
  canonical_id TEXT,
  external_key TEXT NOT NULL,
  external_id TEXT,
  chart_kind TEXT NOT NULL DEFAULT 'songs',
  metric_type TEXT NOT NULL DEFAULT 'rank'
    CHECK (metric_type IN ('rank', 'youtube_views', 'audiomack_plays', 'spotify_streams', 'spotify_monthly_listeners', 'spotify_popularity', 'apple_music_streams', 'shazam_rank', 'other')),
  observed_rank INTEGER,
  metric_value BIGINT,
  previous_metric_value BIGINT,
  metric_delta BIGINT,
  observed_date DATE NOT NULL,
  reporting_date DATE NOT NULL,
  tracking_week DATE NOT NULL,
  source_id TEXT,
  source_url TEXT,
  import_batch_id TEXT,
  raw_artist TEXT,
  raw_title TEXT,
  artwork_url TEXT,
  external_url TEXT,
  quality_status TEXT NOT NULL DEFAULT 'valid'
    CHECK (quality_status IN ('valid', 'anomaly_negative_delta', 'anomaly_spike', 'incomplete', 'flagged_for_review')),
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(dsp, chart_kind, external_key, observed_date, metric_type)
);

CREATE INDEX IF NOT EXISTS idx_dsp_obs_lookup ON public.dsp_observations(dsp, observed_date DESC);
CREATE INDEX IF NOT EXISTS idx_dsp_obs_canonical ON public.dsp_observations(canonical_id, dsp, observed_date DESC) WHERE canonical_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_dsp_obs_quality ON public.dsp_observations(quality_status) WHERE quality_status <> 'valid';

-- 8. PERIODIC CHART EDITIONS & ENTRIES (Daily / Weekly / Monthly)
CREATE TABLE IF NOT EXISTS public.chart_editions (
  id TEXT PRIMARY KEY,
  period_type TEXT NOT NULL CHECK (period_type IN ('daily', 'weekly', 'monthly', 'annual')),
  period_key TEXT NOT NULL,
  reporting_start DATE NOT NULL,
  reporting_end DATE NOT NULL,
  publication_date DATE NOT NULL,
  methodology_version TEXT NOT NULL DEFAULT 'v2.0',
  edition_status TEXT NOT NULL DEFAULT 'preliminary'
    CHECK (edition_status IN ('preliminary', 'finalized')),
  has_prior_edition BOOLEAN NOT NULL DEFAULT FALSE,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(period_type, period_key)
);

CREATE TABLE IF NOT EXISTS public.chart_entries (
  id BIGSERIAL PRIMARY KEY,
  period_type TEXT NOT NULL CHECK (period_type IN ('daily', 'weekly', 'monthly', 'annual')),
  tracking_week TEXT NOT NULL,
  chart_slug TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'tanzanian' CHECK (scope IN ('tanzanian', 'all_tz')),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('song', 'album', 'artist')),
  entity_id TEXT NOT NULL,
  rank INTEGER NOT NULL,
  last_week_rank INTEGER,
  peak_rank INTEGER NOT NULL,
  weeks_on_chart INTEGER NOT NULL DEFAULT 1,
  movement_status TEXT NOT NULL DEFAULT 'new'
    CHECK (movement_status IN ('new', 'up', 'down', 'same', 're_entry', 'inactive')),
  weekly_metric_increment BIGINT,
  lifetime_metric_total BIGINT,
  total_points NUMERIC(10,2) NOT NULL DEFAULT 0,
  dsp_count INTEGER NOT NULL DEFAULT 1,
  display_title TEXT NOT NULL,
  display_artist TEXT NOT NULL,
  main_artist TEXT NOT NULL,
  featured_artists JSONB NOT NULL DEFAULT '[]'::jsonb,
  artwork_url TEXT,
  dsp_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  first_appearance_date DATE,
  last_appearance_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(period_type, tracking_week, chart_slug, scope, rank)
);

CREATE INDEX IF NOT EXISTS idx_chart_entries_lookup
  ON public.chart_entries(period_type, tracking_week, chart_slug, scope, rank);
CREATE INDEX IF NOT EXISTS idx_chart_entries_entity
  ON public.chart_entries(entity_id, chart_slug, period_type);

-- 9. LIFETIME / ALL-TIME CHART SNAPSHOTS & ENTRIES (Separate from Periodic Charts)
CREATE TABLE IF NOT EXISTS public.lifetime_chart_snapshots (
  id BIGSERIAL PRIMARY KEY,
  platform TEXT NOT NULL CHECK (platform IN ('all_dsp', 'spotify', 'audiomack', 'youtube', 'apple_music', 'boomplay')),
  category TEXT NOT NULL CHECK (category IN ('songs', 'albums', 'artists')),
  scope TEXT NOT NULL DEFAULT 'tanzanian' CHECK (scope IN ('tanzanian', 'all_tz')),
  snapshot_date DATE NOT NULL,
  methodology_version TEXT NOT NULL DEFAULT 'lifetime-v1.0',
  publication_status TEXT NOT NULL DEFAULT 'published'
    CHECK (publication_status IN ('draft', 'published', 'archived')),
  entry_count INTEGER NOT NULL DEFAULT 0,
  has_prior_snapshot BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(platform, category, scope, snapshot_date)
);

CREATE TABLE IF NOT EXISTS public.lifetime_chart_entries (
  id BIGSERIAL PRIMARY KEY,
  snapshot_id BIGINT NOT NULL REFERENCES public.lifetime_chart_snapshots(id) ON DELETE CASCADE,
  rank INTEGER NOT NULL,
  previous_rank INTEGER,
  peak_rank INTEGER NOT NULL,
  weeks_on_chart INTEGER NOT NULL DEFAULT 1,
  movement_status TEXT NOT NULL DEFAULT 'new'
    CHECK (movement_status IN ('new', 'up', 'down', 'same', 're_entry')),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('song', 'album', 'artist')),
  canonical_id TEXT,
  entity_key TEXT NOT NULL,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  artwork_url TEXT,
  metric_type TEXT NOT NULL,
  lifetime_metric_total BIGINT NOT NULL DEFAULT 0,
  weekly_metric_increment BIGINT,
  normalized_score NUMERIC(10,3),
  platform_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  first_observed_date DATE NOT NULL,
  first_chart_appearance DATE NOT NULL,
  UNIQUE(snapshot_id, rank)
);

CREATE INDEX IF NOT EXISTS idx_lifetime_entries_snapshot ON public.lifetime_chart_entries(snapshot_id, rank);
CREATE INDEX IF NOT EXISTS idx_lifetime_entries_entity ON public.lifetime_chart_entries(entity_key);

-- 10. OPERATIONS, MONITORING, NEWSLETTER & AUDIOMACK TRACKED ARTISTS
CREATE TABLE IF NOT EXISTS public.sync_runs (
  id BIGSERIAL PRIMARY KEY,
  run_type TEXT NOT NULL DEFAULT 'daily_sync',
  dsp TEXT,
  status TEXT NOT NULL CHECK (status IN ('running', 'success', 'partial', 'failed')),
  items_ingested INTEGER NOT NULL DEFAULT 0,
  warnings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  subscribed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.audiomack_tracked_artists (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  profile_url TEXT NOT NULL,
  songs_found INTEGER NOT NULL DEFAULT 0,
  albums_found INTEGER NOT NULL DEFAULT 0,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_synced_at TIMESTAMPTZ
);

-- 11. RBAC ADMIN SECURITY & AUDIT LOGS
CREATE TABLE IF NOT EXISTS public.admin_users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'read_only'
    CHECK (role IN ('super_admin', 'chart_admin', 'data_curator', 'read_only')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_id TEXT NOT NULL,
  actor_email TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.admin_audit_logs(created_at DESC);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Public read-only access for published charts; NO anonymous writes anywhere.
-- Service role (server-side API) bypasses RLS after verifying RBAC session.
-- ============================================================================
ALTER TABLE public.artists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.albums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.songs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.album_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dsp_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dsp_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dsp_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chart_editions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chart_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lifetime_chart_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lifetime_chart_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audiomack_tracked_artists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- Public read-only policies for public chart tables
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Public read chart_editions') THEN
    CREATE POLICY "Public read chart_editions" ON public.chart_editions FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Public read chart_entries') THEN
    CREATE POLICY "Public read chart_entries" ON public.chart_entries FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Public read lifetime_snapshots') THEN
    CREATE POLICY "Public read lifetime_snapshots" ON public.lifetime_chart_snapshots
      FOR SELECT USING (publication_status = 'published');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Public read lifetime_entries') THEN
    CREATE POLICY "Public read lifetime_entries" ON public.lifetime_chart_entries FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Public read dsp_integrations') THEN
    CREATE POLICY "Public read dsp_integrations" ON public.dsp_integrations FOR SELECT USING (true);
  END IF;
END $$;
