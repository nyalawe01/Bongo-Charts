-- Bongo Charts: Official YouTube Charts Tanzania (SerpApi) Schema
-- Immutable historical snapshots, source registry, entries, history, and import logs.

CREATE TABLE IF NOT EXISTS public.youtube_chart_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_key TEXT NOT NULL UNIQUE, -- e.g. 'youtube_videos_daily_tz', 'youtube_videos_weekly_tz', 'youtube_songs_weekly_tz', 'youtube_artists_weekly_tz'
  provider TEXT NOT NULL DEFAULT 'serpapi',
  country_code TEXT NOT NULL DEFAULT 'TZ',
  chart_type TEXT NOT NULL CHECK (chart_type IN ('music_videos', 'songs', 'artists')),
  period TEXT NOT NULL CHECK (period IN ('daily', 'weekly')),
  display_name TEXT NOT NULL,
  source_url TEXT NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_success_at TIMESTAMPTZ,
  last_failure_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.youtube_chart_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_key TEXT NOT NULL REFERENCES public.youtube_chart_sources(source_key) ON DELETE RESTRICT,
  provider TEXT NOT NULL DEFAULT 'serpapi',
  country_code TEXT NOT NULL DEFAULT 'TZ',
  chart_type TEXT NOT NULL CHECK (chart_type IN ('music_videos', 'songs', 'artists')),
  period TEXT NOT NULL CHECK (period IN ('daily', 'weekly')),
  reporting_date TEXT NOT NULL, -- e.g. '2026-12-15' or YouTube chart period label
  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  entry_count INTEGER NOT NULL DEFAULT 0,
  extraction_status TEXT NOT NULL CHECK (extraction_status IN ('validated', 'published', 'failed', 'partial')),
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  response_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (source_key, reporting_date)
);

CREATE TABLE IF NOT EXISTS public.youtube_chart_entries (
  id BIGSERIAL PRIMARY KEY,
  snapshot_id UUID NOT NULL REFERENCES public.youtube_chart_snapshots(id) ON DELETE CASCADE,
  rank INTEGER NOT NULL CHECK (rank >= 1),
  previous_rank INTEGER,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  featured_artists TEXT[] NOT NULL DEFAULT '{}',
  video_id TEXT,
  video_url TEXT,
  channel_id TEXT,
  kgmid TEXT,
  views BIGINT,
  views_change_pct DOUBLE PRECISION,
  periods_on_chart INTEGER,
  peak_rank INTEGER,
  first_entry_date TEXT,
  release_date TEXT,
  thumbnail_url TEXT,
  canonical_song_id TEXT,
  canonical_artist_id TEXT,
  match_status TEXT NOT NULL DEFAULT 'matched' CHECK (match_status IN ('matched', 'uncertain', 'unmatched')),
  source_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (snapshot_id, rank)
);

CREATE TABLE IF NOT EXISTS public.youtube_chart_history (
  id BIGSERIAL PRIMARY KEY,
  source_key TEXT NOT NULL REFERENCES public.youtube_chart_sources(source_key) ON DELETE RESTRICT,
  entity_key TEXT NOT NULL, -- video_id or kgmid or normalized artist::title
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  best_rank INTEGER NOT NULL,
  first_seen_date TEXT NOT NULL,
  last_seen_date TEXT NOT NULL,
  total_appearances INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_key, entity_key)
);

CREATE TABLE IF NOT EXISTS public.youtube_import_logs (
  id BIGSERIAL PRIMARY KEY,
  source_key TEXT NOT NULL REFERENCES public.youtube_chart_sources(source_key) ON DELETE RESTRICT,
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('github_actions', 'manual_admin', 'cron', 'manual_upload')),
  status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'skipped_duplicate', 'partial')),
  reporting_date TEXT,
  entries_imported INTEGER NOT NULL DEFAULT 0,
  warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_message TEXT,
  duration_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast public chart queries & historical lookups
CREATE INDEX IF NOT EXISTS idx_yt_snapshots_source_published
  ON public.youtube_chart_snapshots (source_key, is_published, reporting_date DESC);

CREATE INDEX IF NOT EXISTS idx_yt_entries_snapshot_rank
  ON public.youtube_chart_entries (snapshot_id, rank ASC);

CREATE INDEX IF NOT EXISTS idx_yt_entries_video_id
  ON public.youtube_chart_entries (video_id) WHERE video_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_yt_import_logs_created
  ON public.youtube_import_logs (created_at DESC);

-- Seed the 4 official Tanzania YouTube Charts sources
INSERT INTO public.youtube_chart_sources (source_key, provider, country_code, chart_type, period, display_name, source_url)
VALUES
  ('youtube_videos_daily_tz', 'serpapi', 'TZ', 'music_videos', 'daily', 'YouTube Top 100 Music Videos – Daily (Tanzania)', 'https://charts.youtube.com/charts/TopVideos/tz/daily'),
  ('youtube_videos_weekly_tz', 'serpapi', 'TZ', 'music_videos', 'weekly', 'YouTube Top 100 Music Videos – Weekly (Tanzania)', 'https://charts.youtube.com/charts/TopVideos/tz/weekly'),
  ('youtube_songs_weekly_tz', 'serpapi', 'TZ', 'songs', 'weekly', 'YouTube Top 100 Songs – Weekly (Tanzania)', 'https://charts.youtube.com/charts/TopSongs/tz/weekly'),
  ('youtube_artists_weekly_tz', 'serpapi', 'TZ', 'artists', 'weekly', 'YouTube Top 50 Artists – Weekly (Tanzania)', 'https://charts.youtube.com/charts/TopArtists/tz/weekly')
ON CONFLICT (source_key) DO NOTHING;

-- Row Level Security (RLS): Public read-only for published charts; writes via service_role only
ALTER TABLE public.youtube_chart_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.youtube_chart_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.youtube_chart_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.youtube_chart_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.youtube_import_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read youtube_chart_sources" ON public.youtube_chart_sources
  FOR SELECT USING (TRUE);

CREATE POLICY "Public read published youtube_chart_snapshots" ON public.youtube_chart_snapshots
  FOR SELECT USING (is_published = TRUE);

CREATE POLICY "Public read published youtube_chart_entries" ON public.youtube_chart_entries
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.youtube_chart_snapshots s
      WHERE s.id = snapshot_id AND s.is_published = TRUE
    )
  );

CREATE POLICY "Public read youtube_chart_history" ON public.youtube_chart_history
  FOR SELECT USING (TRUE);
