import { getDb } from "./db";
import { getInstagramCredentialStatus } from "./connectors/instagram-graph";

export type CreatorChartSlug =
  | "followers"
  | "views-daily"
  | "views-weekly"
  | "growth";

export interface PublicCreatorChartRow {
  rank: number;
  previousRank: number | null;
  movementType: "up" | "down" | "same" | "new";
  creatorId: string;
  name: string;
  handle: string;
  category: string;
  avatarUrl: string | null;
  profileUrl: string;
}

export interface CreatorChartMeta {
  slug: CreatorChartSlug;
  platform: "instagram";
  title: string;
  shortTitle: string;
  cadence: string;
  description: string;
  longDescription: string;
}

export const INSTAGRAM_CREATOR_CHARTS: CreatorChartMeta[] = [
  {
    slug: "followers",
    platform: "instagram",
    title: "Instagram Most Followed Creators",
    shortTitle: "Most Followed",
    cadence: "Daily",
    description:
      "Tanzania's biggest public Instagram creator accounts ranked by audience reach.",
    longDescription:
      "Daily ranking of Tanzania's largest verified Instagram creator, artist, comedy, media, and lifestyle accounts. Raw follower counts remain private to editorial administration.",
  },
  {
    slug: "views-daily",
    platform: "instagram",
    title: "Instagram Most Viewed Creators · Daily",
    shortTitle: "Most Viewed (Daily)",
    cadence: "Daily",
    description:
      "Tanzanian creators generating the strongest 24-hour Instagram Reels view momentum.",
    longDescription:
      "Daily ranking of Tanzanian creators based on verified day-over-day Reels view gains across tracked public posts. Raw view counts are kept private.",
  },
  {
    slug: "views-weekly",
    platform: "instagram",
    title: "Instagram Most Viewed Creators · Weekly",
    shortTitle: "Most Viewed (Weekly)",
    cadence: "Weekly",
    description:
      "Tanzanian creators leading weekly Instagram Reels view performance.",
    longDescription:
      "Weekly ranking measuring cumulative 7-day Instagram Reels view momentum across Tanzanian creators. Raw view counts are kept private.",
  },
  {
    slug: "growth",
    platform: "instagram",
    title: "Instagram Fastest Rising Creators",
    shortTitle: "Fastest Rising",
    cadence: "Weekly",
    description:
      "Tanzanian creators climbing fastest in audience growth and momentum on Instagram.",
    longDescription:
      "Weekly ranking spotlighting Tanzanian creators with the strongest verified net audience growth across Instagram. Raw metrics remain private.",
  },
];

export function getCreatorChartMeta(slug: string): CreatorChartMeta | null {
  return INSTAGRAM_CREATOR_CHARTS.find((c) => c.slug === slug) ?? null;
}

function getMetricColumn(slug: CreatorChartSlug): string {
  switch (slug) {
    case "followers":
      return "followers_count";
    case "views-daily":
      return "daily_views";
    case "views-weekly":
      return "weekly_views";
    case "growth":
      return "follower_delta_weekly";
  }
}

export function getInstagramCreatorChartPublic(
  slug: CreatorChartSlug,
  categoryFilter?: string
): {
  meta: CreatorChartMeta;
  snapshotDate: string | null;
  credentialsConfigured: boolean;
  entries: PublicCreatorChartRow[];
  trackedCreatorCount: number;
  categories: string[];
} {
  const meta = getCreatorChartMeta(slug) ?? INSTAGRAM_CREATOR_CHARTS[0];
  const db = getDb();
  const metricCol = getMetricColumn(meta.slug);

  const countRow = db
    .prepare(
      "SELECT COUNT(*) as cnt FROM creators WHERE is_tanzanian = 1 AND active = 1 AND ig_username IS NOT NULL"
    )
    .get() as { cnt: number } | undefined;

  const catRows = db
    .prepare(
      "SELECT DISTINCT category FROM creators WHERE is_tanzanian = 1 AND active = 1 AND ig_username IS NOT NULL ORDER BY category ASC"
    )
    .all() as Array<{ category: string }>;

  const latestRow = db
    .prepare(
      `SELECT snapshot_date
       FROM creator_snapshots
       WHERE platform = 'instagram' AND ${metricCol} IS NOT NULL
       ORDER BY snapshot_date DESC
       LIMIT 1`
    )
    .get() as { snapshot_date?: string } | undefined;

  const latestDate = latestRow?.snapshot_date ?? null;
  const creds = getInstagramCredentialStatus();

  if (!latestDate) {
    return {
      meta,
      snapshotDate: null,
      credentialsConfigured: creds.configured,
      entries: [],
      trackedCreatorCount: countRow?.cnt ?? 0,
      categories: catRows.map((c) => c.category),
    };
  }

  const prevDateRow = db
    .prepare(
      `SELECT snapshot_date
       FROM creator_snapshots
       WHERE platform = 'instagram' AND ${metricCol} IS NOT NULL AND snapshot_date < ?
       ORDER BY snapshot_date DESC
       LIMIT 1`
    )
    .get(latestDate) as { snapshot_date?: string } | undefined;

  const prevRanks = new Map<string, number>();
  if (prevDateRow?.snapshot_date) {
    const prevRows = db
      .prepare(
        `SELECT creator_id
         FROM creator_snapshots
         WHERE platform = 'instagram' AND snapshot_date = ? AND ${metricCol} IS NOT NULL
         ORDER BY ${metricCol} DESC`
      )
      .all(prevDateRow.snapshot_date) as Array<{ creator_id: string }>;
    prevRows.forEach((r, idx) => prevRanks.set(r.creator_id, idx + 1));
  }

  const filterActive =
    categoryFilter && categoryFilter !== "All" ? categoryFilter.trim() : null;

  const rawRows = db
    .prepare(
      `SELECT c.id, c.name, c.ig_username, c.category, c.avatar_url
       FROM creator_snapshots s
       JOIN creators c ON c.id = s.creator_id
       WHERE s.platform = 'instagram'
         AND s.snapshot_date = ?
         AND s.${metricCol} IS NOT NULL
         AND c.is_tanzanian = 1
         AND c.active = 1
         ${filterActive ? "AND c.category = ?" : ""}
       ORDER BY s.${metricCol} DESC
       LIMIT 100`
    )
    .all(...(filterActive ? [latestDate, filterActive] : [latestDate])) as Array<{
    id: string;
    name: string;
    ig_username: string;
    category: string;
    avatar_url: string | null;
  }>;

  // Public output intentionally omits all numerical follower/view/delta metrics.
  const entries: PublicCreatorChartRow[] = rawRows.map((r, idx) => {
    const rank = idx + 1;
    const prev = prevRanks.get(r.id) ?? null;
    const movementType: PublicCreatorChartRow["movementType"] =
      prev === null ? "new" : rank < prev ? "up" : rank > prev ? "down" : "same";
    return {
      rank,
      previousRank: prev,
      movementType,
      creatorId: r.id,
      name: r.name,
      handle: r.ig_username,
      category: r.category,
      avatarUrl: r.avatar_url,
      profileUrl: `https://www.instagram.com/${encodeURIComponent(r.ig_username)}/`,
    };
  });

  return {
    meta,
    snapshotDate: latestDate,
    credentialsConfigured: creds.configured,
    entries,
    trackedCreatorCount: countRow?.cnt ?? 0,
    categories: catRows.map((c) => c.category),
  };
}

export function getPublicTrackedCreators(): Array<{
  id: string;
  name: string;
  handle: string;
  category: string;
  avatarUrl: string | null;
}> {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, name, ig_username, category, avatar_url
       FROM creators
       WHERE is_tanzanian = 1 AND active = 1 AND ig_username IS NOT NULL
       ORDER BY category ASC, name ASC`
    )
    .all() as Array<{
    id: string;
    name: string;
    ig_username: string;
    category: string;
    avatar_url: string | null;
  }>;
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    handle: r.ig_username,
    category: r.category,
    avatarUrl: r.avatar_url,
  }));
}
