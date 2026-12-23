export type ShareContentType = "song" | "artist" | "album" | "chart";

export type AchievementCategory =
  | "ranking"
  | "movement"
  | "longevity"
  | "milestone";

export interface DetectedAchievement {
  id: string;
  category: AchievementCategory;
  badge: string;
  headline: string;
  subline?: string;
}

export interface SharePayload {
  type: ShareContentType;
  title: string;
  artist?: string;
  artworkUrl?: string | null;
  rank?: number | null;
  previousRank?: number | null;
  peakRank?: number | null;
  weeksOnChart?: number | null;
  periodUnit?: string;
  movementType?: "up" | "down" | "same" | "new" | "re-entry" | "inaugural";
  movementDelta?: number | null;
  isBiggestClimber?: boolean;
  chartName: string;
  platform: string;
  periodLabel: string;
  isAllTime?: boolean;
  metricBadge?: string | null;
  chartingSongsCount?: number | null;
  chartingAlbumsCount?: number | null;
  /** Top 3 highlights when sharing an entire chart */
  topHighlights?: Array<{ rank: number; title: string; artist?: string }>;
  /** Canonical Bongo Charts URL (e.g. https://www.bongo-chart.com/charts/...) */
  canonicalUrl: string;
}

/**
 * Inspects verified database-backed chart fields and returns real,
 * non-duplicate achievements. Never fabricates unsupported stats.
 */
export function detectAchievements(payload: SharePayload): DetectedAchievement[] {
  const achievements: DetectedAchievement[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: DetectedAchievement) => {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      achievements.push(item);
    }
  };

  if (payload.type === "chart") {
    const top1 = payload.topHighlights?.[0];
    pushUnique({
      id: "chart-snapshot",
      category: "ranking",
      badge: payload.isAllTime ? "ALL-TIME CHART" : "OFFICIAL CHART",
      headline: payload.chartName,
      subline: top1
        ? `#1: ${top1.title}${top1.artist ? ` — ${top1.artist}` : ""}`
        : payload.periodLabel,
    });
    return achievements;
  }

  const rank = payload.rank ?? null;
  const peak = payload.peakRank ?? null;
  const weeks = payload.weeksOnChart ?? null;
  const unit = (payload.periodUnit || "Weeks").toLowerCase();
  const unitSingular = unit.endsWith("s") ? unit.slice(0, -1) : unit;
  const delta = payload.movementDelta ?? null;
  const chartLabel = payload.chartName;

  // 1. Ranking achievements
  if (rank === 1) {
    pushUnique({
      id: "rank-no1",
      category: "ranking",
      badge: payload.isAllTime ? "#1 ALL-TIME" : "#1 THIS WEEK",
      headline: `#1 on ${chartLabel}`,
      subline: payload.isAllTime
        ? `All-Time Leader on ${payload.platform}`
        : `${payload.periodLabel} · ${payload.platform}`,
    });
  } else if (rank != null && rank <= 5) {
    pushUnique({
      id: "rank-top5",
      category: "ranking",
      badge: `TOP 5 · #${rank}`,
      headline: `#${rank} on ${chartLabel}`,
      subline: payload.periodLabel,
    });
  } else if (rank != null && rank <= 10) {
    pushUnique({
      id: "rank-top10",
      category: "ranking",
      badge: `TOP 10 · #${rank}`,
      headline: `#${rank} on ${chartLabel}`,
      subline: payload.periodLabel,
    });
  } else if (rank != null) {
    pushUnique({
      id: "rank-charted",
      category: "ranking",
      badge: `RANK #${rank}`,
      headline: `#${rank} on ${chartLabel}`,
      subline: payload.periodLabel,
    });
  }

  // 2. Movement achievements (only for non-all-time charts with movement)
  if (!payload.isAllTime) {
    if (payload.isBiggestClimber && delta != null && delta > 0) {
      pushUnique({
        id: "move-biggest-climber",
        category: "movement",
        badge: `BIGGEST CLIMBER +${delta}`,
        headline: `Biggest Climber (+${delta}) on ${chartLabel}`,
        subline:
          payload.previousRank != null && rank != null
            ? `Up from #${payload.previousRank} to #${rank}`
            : undefined,
      });
    } else if (payload.movementType === "new") {
      pushUnique({
        id: "move-new",
        category: "movement",
        badge: "NEW ENTRY",
        headline:
          rank != null
            ? `New Entry at #${rank} on ${chartLabel}`
            : `New Entry on ${chartLabel}`,
        subline: payload.periodLabel,
      });
    } else if (payload.movementType === "re-entry") {
      pushUnique({
        id: "move-reentry",
        category: "movement",
        badge: "RE-ENTRY",
        headline:
          rank != null
            ? `Re-enters at #${rank} on ${chartLabel}`
            : `Re-entry on ${chartLabel}`,
        subline: payload.periodLabel,
      });
    } else if (payload.movementType === "up" && delta != null && delta >= 3) {
      pushUnique({
        id: "move-climber",
        category: "movement",
        badge: `UP ${delta} SPOTS`,
        headline: `Climbs +${delta} to #${rank ?? ""} on ${chartLabel}`,
        subline:
          payload.previousRank != null
            ? `Previous: #${payload.previousRank}`
            : undefined,
      });
    }
  }

  // 3. New Peak achievement
  if (
    !payload.isAllTime &&
    rank != null &&
    peak != null &&
    rank === peak &&
    payload.previousRank != null &&
    rank < payload.previousRank
  ) {
    pushUnique({
      id: "peak-new",
      category: "ranking",
      badge: `NEW PEAK #${peak}`,
      headline: `Reaches New Peak of #${peak} on ${chartLabel}`,
      subline: payload.periodLabel,
    });
  }

  // 4. Longevity achievements
  if (!payload.isAllTime && weeks != null && weeks >= 4) {
    const label = `${weeks} ${weeks === 1 ? unitSingular : unit}`;
    pushUnique({
      id: "longevity-weeks",
      category: "longevity",
      badge: `${label.toUpperCase()} ON CHART`,
      headline: `${label} on ${chartLabel}`,
      subline: peak != null ? `Peak position: #${peak}` : undefined,
    });
  }

  // 5. Milestone / Lifetime metric achievements
  if (payload.metricBadge) {
    pushUnique({
      id: "milestone-metric",
      category: "milestone",
      badge: payload.metricBadge.toUpperCase(),
      headline: `${payload.metricBadge} · ${chartLabel}`,
      subline: payload.platform,
    });
  }

  return achievements;
}

export function getPrimaryAchievement(payload: SharePayload): DetectedAchievement {
  const list = detectAchievements(payload);
  return (
    list[0] || {
      id: "default",
      category: "ranking",
      badge: "BONGO CHARTS",
      headline: payload.chartName,
      subline: payload.periodLabel,
    }
  );
}
