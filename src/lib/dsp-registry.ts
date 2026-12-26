import { DatabaseSync } from "node:sqlite";
import { hasSpotifyCredentials } from "./connectors/spotify";
import { hasYouTubeApiKey } from "./connectors/youtube";

export type ChartCategorySlug = "songs" | "albums" | "artists";
export type IntegrationStatus = "operational" | "partial" | "unsupported";

export interface DspIntegrationRecord {
  dsp_slug: string;
  route_slug: string;
  name: string;
  short_label: string;
  accent_hex: string;
  status: IntegrationStatus;
  api_source_type: string;
  country_coverage: string;
  supported_categories: ChartCategorySlug[];
  available_metrics: string[];
  unavailable_metrics_note: string;
  historical_available: boolean;
  update_frequency: string;
  platform_weight: number;
  is_discovery_platform: boolean;
  include_in_aggregate: boolean;
  contribution_policy: string;
  last_sync_at: string | null;
  error_status: string | null;
  sort_order: number;
  active_entry_count?: number;
}

interface RawDspRow {
  dsp_slug: string;
  route_slug: string;
  name: string;
  short_label: string;
  accent_hex: string;
  status: IntegrationStatus;
  api_source_type: string;
  country_coverage: string;
  supported_categories_json: string;
  available_metrics_json: string;
  unavailable_metrics_note: string;
  historical_available: number;
  update_frequency: string;
  platform_weight: number;
  is_discovery_platform: number;
  include_in_aggregate: number;
  contribution_policy: string;
  last_sync_at: string | null;
  error_status: string | null;
  sort_order: number;
}

export const INITIAL_DSP_REGISTRY: Omit<DspIntegrationRecord, "active_entry_count">[] = [
  {
    dsp_slug: "apple_music",
    route_slug: "apple-music",
    name: "Apple Music",
    short_label: "Apple Music",
    accent_hex: "#FA2D48",
    status: "operational",
    api_source_type: "Apple Marketing Tools TZ RSS v2 + Kworb TZ Top 200 + iTunes TZ Storefront",
    country_coverage: "Tanzania (TZ Official Storefront)",
    supported_categories: ["songs", "albums", "artists"],
    available_metrics: [
      "Official TZ Storefront Rank",
      "Upstream Daily Rank Movement",
      "Peak Position & Weeks on Chart",
    ],
    unavailable_metrics_note:
      "Apple Music does not publicly disclose raw per-track stream counts; Bongo Charts never fabricates stream totals.",
    historical_available: true,
    update_frequency: "Every 6 hours (Daily Storefront)",
    platform_weight: 1.0,
    is_discovery_platform: false,
    include_in_aggregate: true,
    contribution_policy:
      "Primary on-demand subscription streaming signal in Tanzania (Weight 1.00 × Normalized Rank Points across Top 100 Songs & Top 50 Albums/EPs).",
    last_sync_at: null,
    error_status: null,
    sort_order: 1,
  },
  {
    dsp_slug: "youtube",
    route_slug: "youtube",
    name: "YouTube",
    short_label: "YouTube",
    accent_hex: "#FF0033",
    status: "operational",
    api_source_type:
      "YouTube Music TZ Trending + YouTube Weekly Insights Top 100 (+ Optional Data API v3)",
    country_coverage: "Tanzania (regionCode=TZ)",
    supported_categories: ["songs", "artists"],
    available_metrics: [
      "TZ Music Chart Position",
      "Weekly TZ Video Views (where reported)",
      "Music Trending Rank",
      "Upstream Weekly Peak & Weeks",
    ],
    unavailable_metrics_note:
      "YouTube does not publish a standalone Tanzania Albums/EPs chart; Albums/EPs is hidden for YouTube.",
    historical_available: true,
    update_frequency: "Trending: 3–6h · Weekly Chart: Weekly",
    platform_weight: 0.85,
    is_discovery_platform: false,
    include_in_aggregate: true,
    contribution_policy:
      "Normalized rank score (Weight 0.85) taking the best deduplicated rank across TZ Music Trending and TZ Weekly Top 100, with automatic 0.60× freshness dampening if upstream weekly report lags >14 days. Video views are never added directly to audio streams.",
    last_sync_at: null,
    error_status: null,
    sort_order: 2,
  },
  {
    dsp_slug: "shazam",
    route_slug: "shazam",
    name: "Shazam",
    short_label: "Shazam",
    accent_hex: "#0088FF",
    status: "operational",
    api_source_type: "Shazam Tanzania Top 200 National Discovery Feed",
    country_coverage: "Tanzania (National)",
    supported_categories: ["songs", "artists"],
    available_metrics: [
      "TZ Discovery Rank (#1–#100)",
      "Upstream Daily Rank Movement",
      "Peak Position & Weeks on Chart",
    ],
    unavailable_metrics_note:
      "Shazam tracks song identification/discovery rather than full-track streams and does not publish an Albums/EPs chart.",
    historical_available: true,
    update_frequency: "Daily",
    platform_weight: 0.55,
    is_discovery_platform: true,
    include_in_aggregate: true,
    contribution_policy:
      "Flagged as a Discovery Platform (default Weight 0.55). Administrators can toggle Shazam between weighted aggregate contributor and standalone discovery-only indicator.",
    last_sync_at: null,
    error_status: null,
    sort_order: 3,
  },
  {
    dsp_slug: "spotify",
    route_slug: "spotify",
    name: "Spotify",
    short_label: "Spotify",
    accent_hex: "#1DB954",
    status: "partial",
    api_source_type: "Spotify Web API (market=TZ) + Public oEmbed",
    country_coverage: "TZ Catalog Market (No public Spotify Charts TZ Top 200 published)",
    supported_categories: ["songs", "albums", "artists"],
    available_metrics: ["Catalog Popularity Index (0–100)", "Artist Followers", "ISRC Metadata"],
    unavailable_metrics_note:
      "Spotify Charts does not publish a public Tanzania Top 200 stream feed. Enabled for individual charts only when SPOTIFY_CLIENT_ID & SPOTIFY_CLIENT_SECRET populate verified TZ catalog observations.",
    historical_available: false,
    update_frequency: "On API Sync (Credentials Required)",
    platform_weight: 0.9,
    is_discovery_platform: false,
    include_in_aggregate: true,
    contribution_policy:
      "Contributes normalized catalog popularity only when verified Spotify Web API TZ observations are present; excluded rather than zeroed when unconfigured.",
    last_sync_at: null,
    error_status: "Awaiting SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET for TZ catalog chart",
    sort_order: 4,
  },
  {
    dsp_slug: "boomplay",
    route_slug: "boomplay",
    name: "Boomplay",
    short_label: "Boomplay",
    accent_hex: "#00D1B2",
    status: "partial",
    api_source_type: "Boomplay RapidAPI (Tanzania Geo-Localized Charts)",
    country_coverage: "Tanzania (TZ — Daily 100, Top 100, Top Artists & Albums)",
    supported_categories: ["songs", "albums", "artists"],
    available_metrics: [
      "TZ Chart Rank (Daily & Weekly)",
      "Play Count (Private Intelligence Only)",
      "Peak Position & Movement",
    ],
    unavailable_metrics_note:
      "Public charts show rankings and movement only. Play counts are restricted to the private Admin Intelligence workspace.",
    historical_available: true,
    update_frequency: "Daily (via Automated Cron)",
    platform_weight: 0.85,
    is_discovery_platform: false,
    include_in_aggregate: true,
    contribution_policy:
      "Active when verified Boomplay Tanzania chart entries are ingested via RapidAPI (excluded rather than zeroed if unavailable).",
    last_sync_at: null,
    error_status: "Awaiting first automated RapidAPI sync",
    sort_order: 5,
  },
  {
    dsp_slug: "audiomack",
    route_slug: "audiomack",
    name: "Audiomack",
    short_label: "Audiomack",
    accent_hex: "#FFA200",
    status: "operational",
    api_source_type: "Audiomack Official v1 API — Top Songs & Albums Tanzania (Direct)",
    country_coverage: "Tanzania (TZ) — Official Top 100 Songs & Top 50 Albums Charts",
    supported_categories: ["songs", "albums", "artists"],
    available_metrics: ["Chart Rank", "Cover Artwork"],
    unavailable_metrics_note:
      "Audiomack Tanzania data uses live official chart rankings.",
    historical_available: true,
    update_frequency: "Daily",
    platform_weight: 0.75,
    is_discovery_platform: false,
    include_in_aggregate: true,
    contribution_policy:
      "Verified Tanzania Top 100 songs and Top 50 albums charts contribute normalized ranking points to Bongo Top 50 Songs, Albums, and Top 25 Artists.",
    last_sync_at: null,
    error_status: null,
    sort_order: 3,
  },
  {
    dsp_slug: "deezer",
    route_slug: "deezer",
    name: "Deezer",
    short_label: "Deezer",
    accent_hex: "#A238FF",
    status: "unsupported",
    api_source_type: "Deezer Public REST API (Metadata Enrichment Only)",
    country_coverage: "No Official Tanzania Country Chart Published",
    supported_categories: [],
    available_metrics: [],
    unavailable_metrics_note:
      "Deezer's official country charts cover South Africa only in Sub-Saharan Africa. Used strictly for artist press photography and album tracklists, never for TZ rankings.",
    historical_available: false,
    update_frequency: "Metadata Enrichment Only",
    platform_weight: 0.0,
    is_discovery_platform: false,
    include_in_aggregate: false,
    contribution_policy: "Excluded from rankings (no Tanzania chart coverage).",
    last_sync_at: null,
    error_status: "No official Top Tanzania chart on Deezer Charts",
    sort_order: 7,
  },
];

export function seedDspRegistry(db: DatabaseSync): void {
  // Purge retired DSPs that are no longer part of the platform
  db.prepare(
    `DELETE FROM dsp_integrations WHERE dsp_slug IN ('mdundo', 'soundcloud', 'lastfm')`
  ).run();

  const upsert = db.prepare(`
    INSERT INTO dsp_integrations (
      dsp_slug, route_slug, name, short_label, accent_hex, status,
      api_source_type, country_coverage, supported_categories_json,
      available_metrics_json, unavailable_metrics_note, historical_available,
      update_frequency, platform_weight, is_discovery_platform,
      include_in_aggregate, contribution_policy, last_sync_at, error_status, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(dsp_slug) DO UPDATE SET
      route_slug = excluded.route_slug,
      name = excluded.name,
      short_label = excluded.short_label,
      accent_hex = excluded.accent_hex,
      api_source_type = excluded.api_source_type,
      country_coverage = excluded.country_coverage,
      supported_categories_json = excluded.supported_categories_json,
      available_metrics_json = excluded.available_metrics_json,
      unavailable_metrics_note = excluded.unavailable_metrics_note,
      historical_available = excluded.historical_available,
      update_frequency = excluded.update_frequency,
      sort_order = excluded.sort_order,
      status = CASE
        WHEN dsp_integrations.status = 'unsupported' AND excluded.status IN ('operational', 'partial')
        THEN excluded.status
        ELSE dsp_integrations.status
      END,
      error_status = CASE
        WHEN dsp_integrations.status = 'unsupported' AND excluded.status IN ('operational', 'partial')
        THEN excluded.error_status
        ELSE dsp_integrations.error_status
      END
  `);

  for (const item of INITIAL_DSP_REGISTRY) {
    upsert.run(
      item.dsp_slug,
      item.route_slug,
      item.name,
      item.short_label,
      item.accent_hex,
      item.status,
      item.api_source_type,
      item.country_coverage,
      JSON.stringify(item.supported_categories),
      JSON.stringify(item.available_metrics),
      item.unavailable_metrics_note,
      item.historical_available ? 1 : 0,
      item.update_frequency,
      item.platform_weight,
      item.is_discovery_platform ? 1 : 0,
      item.include_in_aggregate ? 1 : 0,
      item.contribution_policy,
      item.last_sync_at,
      item.error_status,
      item.sort_order
    );
  }
}

export function getAllDspIntegrations(db: DatabaseSync): DspIntegrationRecord[] {
  const rows = db
    .prepare("SELECT * FROM dsp_integrations ORDER BY sort_order ASC")
    .all() as unknown as RawDspRow[];

  const spObsCount = (
    db
      .prepare("SELECT COUNT(*) as cnt FROM dsp_observations WHERE dsp = 'spotify'")
      .get() as { cnt: number } | undefined
  )?.cnt ?? 0;

  const spEntryCount = (
    db
      .prepare("SELECT COUNT(*) as cnt FROM chart_entries WHERE chart_slug LIKE 'spotify_%'")
      .get() as { cnt: number } | undefined
  )?.cnt ?? 0;

  const shEntryCount = (
    db
      .prepare("SELECT COUNT(*) as cnt FROM chart_entries WHERE chart_slug LIKE 'shazam_%'")
      .get() as { cnt: number } | undefined
  )?.cnt ?? 0;

  const bpEntryCount = (
    db
      .prepare("SELECT COUNT(*) as cnt FROM chart_entries WHERE chart_slug LIKE 'boomplay_%'")
      .get() as { cnt: number } | undefined
  )?.cnt ?? 0;

  const ytApi = hasYouTubeApiKey();
  const spApi = hasSpotifyCredentials();
  const rapidApi = Boolean(process.env.RAPIDAPI_KEY);

  return rows.map((r) => {
    let dynamicStatus: IntegrationStatus = r.status;
    let dynamicError = r.error_status;
    let dynamicSource = r.api_source_type;

    if (r.dsp_slug === "spotify") {
      if (spEntryCount > 0 || (spApi && spObsCount > 0)) {
        dynamicStatus = "operational";
        dynamicError = null;
      } else {
        dynamicStatus = "partial";
        dynamicError = spApi
          ? "Configured — awaiting next automated sync"
          : "oEmbed active; SPOTIFY_CLIENT_ID required for TZ catalog rankings";
      }
    } else if (r.dsp_slug === "shazam") {
      if (shEntryCount > 0 || r.status === "operational") {
        dynamicStatus = "operational";
        dynamicError = null;
      }
    } else if (r.dsp_slug === "boomplay") {
      if (bpEntryCount > 0) {
        dynamicStatus = "operational";
        dynamicError = null;
      } else if (rapidApi) {
        dynamicStatus = "partial";
        dynamicError = "RapidAPI configured — awaiting first automated sync";
      } else {
        dynamicStatus = "partial";
        dynamicError = "Requires RAPIDAPI_KEY subscribed to Boomplay Scraper API";
      }
    } else if (r.dsp_slug === "youtube" && ytApi) {
      dynamicSource = "YouTube Data API v3 (TZ) + Music Trending & Weekly Insights";
    }

    const entryCount =
      (
        db
          .prepare(
            "SELECT COUNT(*) as cnt FROM chart_entries WHERE chart_slug LIKE ? AND period_type = 'weekly'"
          )
          .get(`${r.dsp_slug}_%`) as { cnt: number } | undefined
      )?.cnt ?? 0;

    return {
      dsp_slug: r.dsp_slug,
      route_slug: r.route_slug,
      name: r.name,
      short_label: r.short_label,
      accent_hex: r.accent_hex,
      status: dynamicStatus,
      api_source_type: dynamicSource,
      country_coverage: r.country_coverage,
      supported_categories: JSON.parse(r.supported_categories_json || "[]") as ChartCategorySlug[],
      available_metrics: JSON.parse(r.available_metrics_json || "[]") as string[],
      unavailable_metrics_note: r.unavailable_metrics_note,
      historical_available: r.historical_available === 1,
      update_frequency: r.update_frequency,
      platform_weight: r.platform_weight,
      is_discovery_platform: r.is_discovery_platform === 1,
      include_in_aggregate: r.include_in_aggregate === 1,
      contribution_policy: r.contribution_policy,
      last_sync_at: r.last_sync_at,
      error_status: dynamicError,
      sort_order: r.sort_order,
      active_entry_count: entryCount,
    };
  });
}

/**
 * Returns ONLY DSPs that have working, verified data integrations and active chart entries,
 * used by the Global Navigation and Individual DSP Selectors.
 */
export function getEnabledChartDsps(db: DatabaseSync): DspIntegrationRecord[] {
  return getAllDspIntegrations(db).filter(
    (d) =>
      d.status === "operational" &&
      d.supported_categories.length > 0 &&
      (d.active_entry_count ?? 0) > 0
  );
}

export function getDspByRouteSlug(
  db: DatabaseSync,
  routeSlug: string
): DspIntegrationRecord | undefined {
  const norm = routeSlug.toLowerCase().replace(/_/g, "-");
  return getAllDspIntegrations(db).find(
    (d) => d.route_slug === norm || d.dsp_slug === routeSlug.toLowerCase()
  );
}
