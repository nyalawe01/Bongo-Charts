/**
 * Auto-enriches verified Tanzanian artists in Supabase `public.artists`
 * with their official YouTube Channel ID (`youtube_channel_ids`) and profile photo (`image_url`).
 *
 * Usage:
 *   npx tsx scripts/enrich-tz-artists-youtube.ts
 *   LIMIT=50 npx tsx scripts/enrich-tz-artists-youtube.ts
 */

import { getSupabaseAdmin } from "../src/lib/supabase";

const KNOWN_OFFICIAL_CHANNELS: Record<string, string> = {
  "diamond platnumz": "UCev-b-xy-p5fHK8x3zJyn1Q",
  "rayvanny": "UCo7hxTE3HeKVuu4K7N0dMYQ",
  "harmonize": "UCwIKyl0V5Cb5WRTazrhg-2A",
  "zuchu": "UCOn8zDM533kqzhIA8c3NFbQ",
  "mbosso": "UCuqG1YHwV5wLltChmEvsQPw",
  "marioo": "UCgZGpR80Z-x5fnUsKuKM2kg",
  "alikiba": "UCSlyAXLzVNfsh3geYD9Cc4A",
  "jux": "UCFVUvRFGEA-m6tb_I8fZgXA",
  "jay melody": "UCJ00BzcXtVacrZI02iClO5g",
  "nandy": "UCKzR_v8dQlyrZ_zRMcFsQBA",
  "aslay": "UC6jcUzSgU5iiPVOb_zjiCkA",
  "d voice": "UCxKoKHs7YwjE_6nL6U36BsQ",
  "ibraah": "UC3tB6NSP16cC83ZcYJMajJQ",
  "barnaba classic": "UCPSAHmaJ5AipOR4HvSQBElQ",
  "billnass": "UClk71cJCZcXh5h6RxZFeIuQ",
  "kusah": "UCwq03Sbv4qPHnZ1BdrqkMOw",
  "abigail chams": "UCtAL_GHrSndxJw21JAP-XOw",
  "lava lava": "UCLJ8nU25ZJ0o1W8KHBl2mOg",
  "whozu": "UCxScsQvbRpMwnCrCVr4WxcQ",
  "platform tz": "UCm6BWe0wB3pylgZEhO-LrQQ",
  "platform": "UCm6BWe0wB3pylgZEhO-LrQQ",
};

async function findOfficialYouTubeChannel(
  artistName: string,
  apiKey: string
): Promise<{ channelId: string; avatarUrl: string | null; views: number } | null> {
  const knownId = KNOWN_OFFICIAL_CHANNELS[artistName.trim().toLowerCase()];
  if (knownId) {
    const stRes = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${knownId}&key=${apiKey}`
    );
    if (stRes.ok) {
      const stData = (await stRes.json()) as {
        items?: Array<{
          id: string;
          snippet?: { thumbnails?: { high?: { url: string }; medium?: { url: string } } };
          statistics?: { viewCount?: string };
        }>;
      };
      const ch = stData.items?.[0];
      if (ch) {
        return {
          channelId: ch.id,
          avatarUrl: ch.snippet?.thumbnails?.high?.url ?? ch.snippet?.thumbnails?.medium?.url ?? null,
          views: parseInt(ch.statistics?.viewCount ?? "0", 10) || 0,
        };
      }
    }
  }

  const searchRes = await fetch(
    `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&q=${encodeURIComponent(
      `${artistName} official`
    )}&maxResults=4&key=${apiKey}`
  );
  if (!searchRes.ok) return null;
  const searchData = (await searchRes.json()) as {
    items?: Array<{ id?: { channelId?: string } }>;
  };
  const ids = (searchData.items ?? [])
    .map((i) => i.id?.channelId)
    .filter((id): id is string => Boolean(id));
  if (ids.length === 0) return null;

  const chRes = await fetch(
    `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${ids.join(",")}&key=${apiKey}`
  );
  if (!chRes.ok) return null;
  const chData = (await chRes.json()) as {
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        thumbnails?: { high?: { url: string }; medium?: { url: string } };
      };
      statistics?: { viewCount?: string };
    }>;
  };

  const candidates = (chData.items ?? [])
    .filter((c) => !(c.snippet?.title ?? "").toLowerCase().endsWith("- topic"))
    .sort(
      (a, b) =>
        (parseInt(b.statistics?.viewCount ?? "0", 10) || 0) -
        (parseInt(a.statistics?.viewCount ?? "0", 10) || 0)
    );

  const best = candidates[0] ?? chData.items?.[0];
  if (!best) return null;

  const views = parseInt(best.statistics?.viewCount ?? "0", 10) || 0;
  if (views < 10_000) return null;

  return {
    channelId: best.id,
    avatarUrl: best.snippet?.thumbnails?.high?.url ?? best.snippet?.thumbnails?.medium?.url ?? null,
    views,
  };
}

async function main() {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    console.error("Missing YOUTUBE_API_KEY");
    process.exit(1);
  }
  const sb = getSupabaseAdmin();
  if (!sb) {
    console.error("Supabase is not configured");
    process.exit(1);
  }

  const limit = parseInt(process.env.LIMIT || "40", 10) || 40;
  const { data: artists, error } = await sb
    .from("artists")
    .select("id, canonical_name, youtube_channel_ids, image_url")
    .eq("is_tanzanian", true)
    .order("canonical_name", { ascending: true });

  if (error || !artists) {
    console.error("Failed to load artists:", error?.message);
    process.exit(1);
  }

  const missing = artists.filter(
    (a) => !Array.isArray(a.youtube_channel_ids) || a.youtube_channel_ids.length === 0
  );
  console.log(
    `Total TZ artists: ${artists.length} | Missing YouTube channel ID: ${missing.length} | Processing up to ${limit}...`
  );

  let updated = 0;
  for (const artist of missing.slice(0, limit)) {
    const name = String(artist.canonical_name || "").trim();
    if (!name) continue;
    const found = await findOfficialYouTubeChannel(name, apiKey);
    if (!found) {
      console.log(`  [skip] ${name} (no qualifying channel found)`);
      continue;
    }

    const patch: Record<string, unknown> = {
      youtube_channel_ids: [found.channelId],
      updated_at: new Date().toISOString(),
    };
    if (!artist.image_url && found.avatarUrl) {
      patch.image_url = found.avatarUrl;
    }

    const { error: upErr } = await sb.from("artists").update(patch).eq("id", artist.id);
    if (upErr) {
      console.log(`  [err] ${name}: ${upErr.message}`);
    } else {
      updated++;
      console.log(`  [ok] ${name} -> ${found.channelId} (${found.views.toLocaleString()} views)`);
    }
  }

  console.log(`\nDone! Enriched ${updated} Tanzanian artists in Supabase public.artists.`);
}

main();
