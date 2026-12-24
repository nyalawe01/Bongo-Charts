-- ============================================================================
-- BONGO CHARTS — MIGRATION 003
-- Performance Intelligence Snapshots, Automated Ingestion Runs, Content Library,
-- and Strict RLS Hardening (Zero raw streaming/view counts exposed publicly)
-- ============================================================================

-- 1. IMMUTABLE HISTORICAL PERFORMANCE SNAPSHOTS (Admin/Service-Role Only)
CREATE TABLE IF NOT EXISTS public.performance_snapshots (
  id BIGSERIAL PRIMARY KEY,
  dsp TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('song', 'album', 'artist')),
  entity_key TEXT NOT NULL,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  metric_type TEXT NOT NULL,
  metric_unit TEXT NOT NULL,
  metric_value BIGINT,
  previous_value BIGINT,
  metric_delta BIGINT,
  period_type TEXT NOT NULL CHECK (period_type IN ('daily', 'weekly', 'monthly', 'lifetime')),
  measurement_date DATE NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'verified'
    CHECK (verification_status IN ('verified', 'estimated', 'unavailable')),
  source_url TEXT,
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(dsp, entity_type, entity_key, metric_type, period_type, measurement_date)
);

CREATE INDEX IF NOT EXISTS idx_perf_snap_lookup
  ON public.performance_snapshots(dsp, period_type, measurement_date DESC);
CREATE INDEX IF NOT EXISTS idx_perf_snap_entity
  ON public.performance_snapshots(entity_type, entity_key, measurement_date DESC);

-- 2. AUTOMATED INGESTION RUNS (Admin/Service-Role Only)
CREATE TABLE IF NOT EXISTS public.ingestion_runs (
  id BIGSERIAL PRIMARY KEY,
  source_key TEXT NOT NULL,
  dsp TEXT NOT NULL,
  trigger_type TEXT NOT NULL DEFAULT 'scheduled_cron',
  status TEXT NOT NULL CHECK (status IN ('running', 'success', 'partial', 'failed', 'unavailable')),
  items_collected INTEGER NOT NULL DEFAULT 0,
  anomalies_detected INTEGER NOT NULL DEFAULT 0,
  retry_count INTEGER NOT NULL DEFAULT 0,
  last_attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_succeeded_at TIMESTAMPTZ,
  error_message TEXT,
  duration_ms INTEGER
);

CREATE INDEX IF NOT EXISTS idx_ingestion_runs_source
  ON public.ingestion_runs(source_key, last_attempted_at DESC);

-- 3. SOCIAL CONTENT LIBRARY & APPROVAL WORKFLOW (Admin/Service-Role Only)
CREATE TABLE IF NOT EXISTS public.content_items (
  id TEXT PRIMARY KEY,
  discovery_key TEXT NOT NULL,
  content_type TEXT NOT NULL,
  platform_target TEXT NOT NULL
    CHECK (platform_target IN ('instagram_feed', 'instagram_story', 'x_post', 'facebook_post', 'weekly_highlight', 'monthly_report', 'milestone')),
  headline TEXT NOT NULL,
  supporting_stat TEXT NOT NULL,
  caption TEXT NOT NULL,
  hashtags TEXT NOT NULL DEFAULT '',
  entity_title TEXT NOT NULL,
  entity_artist TEXT NOT NULL,
  dsp TEXT NOT NULL,
  chart_name TEXT NOT NULL,
  measurement_period TEXT NOT NULL,
  data_timestamp TIMESTAMPTZ NOT NULL,
  source_label TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'verified',
  editorial_angle TEXT NOT NULL DEFAULT '',
  graphic_url TEXT,
  target_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending_approval', 'approved', 'scheduled', 'published')),
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  scheduled_for TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_content_items_status
  ON public.content_items(status, created_at DESC);

-- ============================================================================
-- RLS HARDENING: ZERO PUBLIC ACCESS TO PRIVATE METRICS
-- ============================================================================
ALTER TABLE public.performance_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingestion_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_items ENABLE ROW LEVEL SECURITY;

-- Drop overly permissive public policies that exposed raw metric columns
DROP POLICY IF EXISTS "Public read chart_entries" ON public.chart_entries;
DROP POLICY IF EXISTS "Public read lifetime_entries" ON public.lifetime_chart_entries;

-- Revoke direct anonymous/authenticated SELECT on raw metric tables
REVOKE SELECT ON public.chart_entries FROM anon, authenticated;
REVOKE SELECT ON public.lifetime_chart_entries FROM anon, authenticated;
REVOKE SELECT ON public.dsp_observations FROM anon, authenticated;
REVOKE SELECT ON public.performance_snapshots FROM anon, authenticated;
REVOKE SELECT ON public.ingestion_runs FROM anon, authenticated;
REVOKE SELECT ON public.content_items FROM anon, authenticated;

-- Restricted public views: rankings, movements, peaks, weeks ONLY (zero streams/views/points)
CREATE OR REPLACE VIEW public.public_chart_entries AS
SELECT
  id,
  period_type,
  tracking_week,
  chart_slug,
  scope,
  entity_type,
  entity_id,
  rank,
  last_week_rank,
  peak_rank,
  weeks_on_chart,
  movement_status,
  dsp_count,
  display_title,
  display_artist,
  main_artist,
  featured_artists,
  artwork_url,
  first_appearance_date,
  last_appearance_date,
  created_at
FROM public.chart_entries;

CREATE OR REPLACE VIEW public.public_lifetime_chart_entries AS
SELECT
  id,
  snapshot_id,
  rank,
  previous_rank,
  peak_rank,
  weeks_on_chart,
  movement_status,
  entity_type,
  canonical_id,
  entity_key,
  title,
  artist,
  artwork_url,
  first_observed_date,
  first_chart_appearance
FROM public.lifetime_chart_entries;

GRANT SELECT ON public.public_chart_entries TO anon, authenticated;
GRANT SELECT ON public.public_lifetime_chart_entries TO anon, authenticated;
