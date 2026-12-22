import { getSupabaseAdmin } from "./supabase";
import { normalizeArtistName } from "./normalize";

/**
 * Loads verified artist profile photos from Supabase (`public.artists.image_url`
 * and `public.lifetime_chart_entries` for YouTube/All-Time artists) so EVERY
 * artist chart across the site uses consistent, real artist profile images
 * instead of song cover art.
 */
let cachedAvatarMap: { map: Map<string, string>; expiresAt: number } | null = null;
const AVATAR_CACHE_TTL_MS = 10 * 60 * 1000;

export async function getVerifiedArtistAvatarMap(): Promise<Map<string, string>> {
  if (cachedAvatarMap && Date.now() < cachedAvatarMap.expiresAt) {
    return cachedAvatarMap.map;
  }
  const map = new Map<string, string>();
  const sb = getSupabaseAdmin();
  if (!sb) return map;

  try {
    // 1. Pull from public.artists (enriched official YouTube/Spotify avatars)
    const { data: artists } = await sb
      .from("artists")
      .select("canonical_name, image_url")
      .not("image_url", "is", null);

    if (Array.isArray(artists)) {
      for (const a of artists) {
        const name = String(a.canonical_name || "").trim();
        const url = String(a.image_url || "").trim();
        if (name && url.startsWith("http")) {
          map.set(normalizeArtistName(name), url);
        }
      }
    }

    // 2. Also pull from latest YouTube All-Time Artists snapshot (guaranteed official profile avatars)
    const { data: ytSnap } = await sb
      .from("lifetime_chart_snapshots")
      .select("id")
      .eq("platform", "youtube")
      .eq("category", "artists")
      .order("snapshot_date", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (ytSnap?.id) {
      const { data: entries } = await sb
        .from("lifetime_chart_entries")
        .select("title, artwork_url")
        .eq("snapshot_id", ytSnap.id)
        .not("artwork_url", "is", null);

      if (Array.isArray(entries)) {
        for (const e of entries) {
          const name = String(e.title || "").trim();
          const url = String(e.artwork_url || "").trim();
          if (name && url.startsWith("http")) {
            map.set(normalizeArtistName(name), url);
          }
        }
      }
    }
  } catch {
    // Non-fatal
  }

  if (map.size > 0) {
    cachedAvatarMap = { map, expiresAt: Date.now() + AVATAR_CACHE_TTL_MS };
  }
  return map;
}

export function resolveArtistAvatar(
  artistName: string,
  fallbackUrl: string | null | undefined,
  avatarMap: Map<string, string>
): string | null {
  const norm = normalizeArtistName(artistName);
  const direct = avatarMap.get(norm);
  if (direct) return direct;

  // Try primary artist before feat./ft./&/,
  const primary = artistName.split(/\s+(?:feat\.|ft\.|x|&|,)\s+/i)[0].trim();
  const primaryMatch = avatarMap.get(normalizeArtistName(primary));
  if (primaryMatch) return primaryMatch;

  return fallbackUrl ?? null;
}
