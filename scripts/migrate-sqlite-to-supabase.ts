/**
 * Idempotent, resumable SQLite -> Supabase PostgreSQL migration script.
 * Preserves canonical IDs, mappings, observations, chart editions, and history.
 *
 * Usage:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/migrate-sqlite-to-supabase.ts
 *   Add --dry-run to validate counts without writing to Supabase.
 */

import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const DRY_RUN = process.argv.includes("--dry-run");
const SQLITE_PATH = process.env.SQLITE_PATH || path.join(process.cwd(), "data", "seed-charts.sqlite");
const BATCH_SIZE = 200;

function parseJsonSafe<T>(val: unknown, fallback: T): T {
  if (typeof val !== "string" || !val.trim()) return fallback;
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
}

async function upsertInBatches<T extends Record<string, unknown>>(
  supabase: SupabaseClient | null,
  table: string,
  rows: T[],
  onConflict: string
): Promise<number> {
  if (rows.length === 0) return 0;
  if (DRY_RUN || !supabase) {
    console.log(`[dry-run] Would upsert ${rows.length} rows into ${table}`);
    return rows.length;
  }

  let total = 0;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const chunk = rows.slice(i, i + BATCH_SIZE);
    const { error } = await supabase.from(table).upsert(chunk as never[], { onConflict });
    if (error) {
      throw new Error(`Failed upserting into ${table} (batch ${i}): ${error.message}`);
    }
    total += chunk.length;
  }
  return total;
}

async function main() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

  if (!DRY_RUN && (!url || !key)) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Use --dry-run to test locally.");
  }

  const db = new DatabaseSync(SQLITE_PATH);
  const supabase = DRY_RUN
    ? (null as unknown as ReturnType<typeof createClient>)
    : createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  console.log(`Reading SQLite source: ${SQLITE_PATH} (${DRY_RUN ? "DRY RUN" : "LIVE MIGRATION"})`);

  // 1. Artists (ensure unique slug & normalized_name)
  const seenSlugs = new Set<string>();
  const seenNormNames = new Set<string>();
  const artists = (db.prepare("SELECT * FROM artists").all() as Array<Record<string, unknown>>).map(
    (r) => {
      const id = String(r.id);
      let slug = String(r.slug || id);
      if (seenSlugs.has(slug)) slug = `${slug}-${id.slice(0, 8)}`;
      seenSlugs.add(slug);

      let norm = String(r.normalized_name || id);
      if (seenNormNames.has(norm)) norm = `${norm}-${id.slice(0, 8)}`;
      seenNormNames.add(norm);

      return {
        id,
        canonical_name: String(r.name),
        normalized_name: norm,
        slug,
        image_url: r.image_url ? String(r.image_url) : null,
        biography: r.bio ? String(r.bio) : null,
        country: r.country ? String(r.country) : "TZ",
        is_tanzanian: Number(r.is_tanzanian) === 1,
        spotify_artist_id: r.spotify_id ? String(r.spotify_id) : null,
        verification_status: Number(r.is_tanzanian) === 1 ? "verified" : "unverified",
      };
    }
  );
  await upsertInBatches(supabase, "artists", artists, "id");

  // 2. Albums
  const albums = (db.prepare("SELECT * FROM albums").all() as Array<Record<string, unknown>>).map(
    (r) => ({
      id: String(r.id),
      canonical_title: String(r.title),
      normalized_title: String(r.normalized_title),
      primary_artist_id: String(r.primary_artist_id),
      artist_credit: String(r.artist_credit),
      featured_artist_names: parseJsonSafe(r.featured_artist_names, []),
      artwork_url: r.artwork_url ? String(r.artwork_url) : null,
      album_type: ["album", "ep", "single", "compilation", "deluxe"].includes(
        String(r.album_format || "").toLowerCase()
      )
        ? String(r.album_format).toLowerCase()
        : "album",
      is_tanzanian: Number(r.is_tanzanian) === 1,
    })
  );
  await upsertInBatches(supabase, "albums", albums, "id");

  // 3. Songs
  const songs = (db.prepare("SELECT * FROM songs").all() as Array<Record<string, unknown>>).map(
    (r) => ({
      id: String(r.id),
      canonical_title: String(r.title),
      normalized_title: String(r.normalized_title),
      primary_artist_id: String(r.primary_artist_id),
      artist_credit: String(r.artist_credit),
      featured_artist_names: parseJsonSafe(r.featured_artist_names, []),
      album_id: r.album_id ? String(r.album_id) : null,
      isrc: r.isrc ? String(r.isrc) : null,
      artwork_url: r.artwork_url ? String(r.artwork_url) : null,
      is_tanzanian: Number(r.is_tanzanian) === 1,
    })
  );
  await upsertInBatches(supabase, "songs", songs, "id");

  // 4. DSP Integrations
  const dsps = (
    db.prepare("SELECT * FROM dsp_integrations").all() as Array<Record<string, unknown>>
  ).map((r) => ({
    dsp_slug: String(r.dsp_slug),
    route_slug: String(r.route_slug),
    name: String(r.name),
    short_label: String(r.short_label || r.name),
    accent_hex: String(r.accent_hex || "#0756C9"),
    status: String(r.status || "unsupported"),
    api_source_type: String(r.api_source_type || ""),
    country_coverage: String(r.country_coverage || ""),
    supported_categories: parseJsonSafe(r.supported_categories_json, []),
    available_metrics: parseJsonSafe(r.available_metrics_json, []),
    unavailable_metrics_note: r.unavailable_metrics_note ? String(r.unavailable_metrics_note) : null,
    historical_available: Number(r.historical_available) === 1,
    update_frequency: String(r.update_frequency || "Weekly"),
    platform_weight: Number(r.platform_weight ?? 1),
    is_discovery_platform: Number(r.is_discovery_platform) === 1,
    include_in_aggregate: Number(r.include_in_aggregate) === 1,
    contribution_policy: r.contribution_policy ? String(r.contribution_policy) : null,
    last_sync_at: r.last_sync_at ? String(r.last_sync_at) : null,
    error_status: r.error_status ? String(r.error_status) : null,
    sort_order: Number(r.sort_order ?? 50),
  }));
  await upsertInBatches(supabase, "dsp_integrations", dsps, "dsp_slug");

  // 5. DSP Mappings
  const mappings = (
    db.prepare("SELECT * FROM dsp_mappings").all() as Array<Record<string, unknown>>
  ).map((r) => ({
    dsp: String(r.dsp),
    entity_type: String(r.entity_type),
    external_key: String(r.external_key),
    external_id: String(r.external_id || r.external_key),
    external_title: String(r.external_title || ""),
    external_artist: String(r.external_artist || ""),
    external_url: r.external_url ? String(r.external_url) : null,
    artwork_url: r.artwork_url ? String(r.artwork_url) : null,
    canonical_id: String(r.canonical_id),
    match_confidence: Number(r.confidence ?? 0.9),
    mapping_status: ["pending", "approved", "rejected", "needs_review"].includes(
      String(r.status || "")
    )
      ? String(r.status)
      : "approved",
    reason: r.reason ? String(r.reason) : null,
  }));
  await upsertInBatches(supabase, "dsp_mappings", mappings, "dsp,external_key");

  // 6. Chart Editions
  const editions = (
    db.prepare("SELECT * FROM chart_editions").all() as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    period_type: String(r.period_type),
    period_key: String(r.period_key),
    reporting_start: String(r.reporting_start),
    reporting_end: String(r.reporting_end),
    publication_date: String(r.publication_date),
    edition_status: String(r.edition_status || "preliminary"),
    has_prior_edition: Number(r.has_prior_edition) === 1,
    last_updated_at: String(r.last_updated_at || new Date().toISOString()),
  }));
  await upsertInBatches(supabase, "chart_editions", editions, "period_type,period_key");

  // 7. Chart Entries
  const entries = (
    db.prepare("SELECT * FROM chart_entries").all() as Array<Record<string, unknown>>
  ).map((r) => {
    const rank = Number(r.rank);
    const prev = r.last_week_rank != null ? Number(r.last_week_rank) : null;
    const movement_status =
      prev == null ? "new" : rank < prev ? "up" : rank > prev ? "down" : "same";
    return {
      period_type: String(r.period_type),
      tracking_week: String(r.tracking_week),
      chart_slug: String(r.chart_slug),
      scope: String(r.scope || "tanzanian"),
      entity_type: String(r.entity_type),
      entity_id: String(r.entity_id),
      rank,
      last_week_rank: prev,
      peak_rank: Number(r.peak_rank ?? rank),
      weeks_on_chart: Number(r.weeks_on_chart ?? 1),
      movement_status,
      total_points: Number(r.total_points ?? 0),
      dsp_count: Number(r.dsp_count ?? 1),
      display_title: String(r.display_title),
      display_artist: String(r.display_artist),
      main_artist: String(r.main_artist || r.display_artist),
      featured_artists: parseJsonSafe(r.featured_artists, []),
      artwork_url: r.artwork_url ? String(r.artwork_url) : null,
      dsp_breakdown: parseJsonSafe(r.dsp_breakdown, {}),
    };
  });
  await upsertInBatches(
    supabase,
    "chart_entries",
    entries,
    "period_type,tracking_week,chart_slug,scope,rank"
  );

  console.log("Migration summary:", {
    artists: artists.length,
    albums: albums.length,
    songs: songs.length,
    dsp_integrations: dsps.length,
    dsp_mappings: mappings.length,
    chart_editions: editions.length,
    chart_entries: entries.length,
  });
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
