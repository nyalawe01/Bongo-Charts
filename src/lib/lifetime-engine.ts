/**
 * Pure, deterministic Lifetime & Weekly Performance Calculation Engine.
 * - Never adds successive cumulative observations together.
 * - Handles initial baselines, missing observations, negative platform corrections, and spikes.
 * - Deduplicates multiple YouTube uploads per canonical song.
 * - Computes normalized cross-platform All-DSP lifetime scores without naively summing incomparable metrics.
 */

export type ObservationQualityStatus =
  | "valid"
  | "anomaly_negative_delta"
  | "anomaly_spike"
  | "incomplete";

export interface PeriodDeltaResult {
  lifetimeTotal: number;
  periodDelta: number | null;
  qualityStatus: ObservationQualityStatus;
  flaggedForReview: boolean;
}

export function calculatePeriodDelta(
  currentCumulative: number | null | undefined,
  previousCumulative: number | null | undefined
): PeriodDeltaResult {
  if (currentCumulative == null || !Number.isFinite(currentCumulative) || currentCumulative < 0) {
    return {
      lifetimeTotal: 0,
      periodDelta: null,
      qualityStatus: "incomplete",
      flaggedForReview: true,
    };
  }

  // First observation establishes initial baseline (no fabricated delta)
  if (previousCumulative == null || !Number.isFinite(previousCumulative)) {
    return {
      lifetimeTotal: Math.round(currentCumulative),
      periodDelta: null,
      qualityStatus: "valid",
      flaggedForReview: false,
    };
  }

  // Platform correction / view audit causing a drop: do NOT report negative audience activity
  if (currentCumulative < previousCumulative) {
    return {
      lifetimeTotal: Math.round(currentCumulative),
      periodDelta: 0,
      qualityStatus: "anomaly_negative_delta",
      flaggedForReview: true,
    };
  }

  const delta = Math.round(currentCumulative - previousCumulative);

  // Flag extreme abnormal spikes for curator review (e.g. >5x jump AND >1M gain in one period)
  if (previousCumulative > 0 && delta > previousCumulative * 5 && delta > 1_000_000) {
    return {
      lifetimeTotal: Math.round(currentCumulative),
      periodDelta: delta,
      qualityStatus: "anomaly_spike",
      flaggedForReview: true,
    };
  }

  return {
    lifetimeTotal: Math.round(currentCumulative),
    periodDelta: delta,
    qualityStatus: "valid",
    flaggedForReview: false,
  };
}

export interface YouTubeUploadObservation {
  videoId: string;
  canonicalSongId: string;
  mappingStatus: "pending" | "approved" | "rejected" | "needs_review";
  isExcluded?: boolean;
  cumulativeViews: number;
  previousCumulativeViews?: number | null;
}

export interface SongYouTubeAggregation {
  canonicalSongId: string;
  approvedVideoIds: string[];
  lifetimeViews: number;
  weeklyViewsDelta: number | null;
  hasAnomaly: boolean;
}

/**
 * Sums distinct, approved, non-excluded YouTube uploads for one canonical song.
 * Prevents duplicate videoId double-counting and ignores unapproved mappings.
 */
export function aggregateYouTubeSongUploads(
  canonicalSongId: string,
  uploads: YouTubeUploadObservation[]
): SongYouTubeAggregation {
  const deduped = new Map<string, YouTubeUploadObservation>();

  for (const u of uploads) {
    if (u.canonicalSongId !== canonicalSongId) continue;
    if (u.mappingStatus !== "approved" || u.isExcluded) continue;
    const existing = deduped.get(u.videoId);
    // Keep highest valid cumulative observation if duplicate videoId appears in batch
    if (!existing || u.cumulativeViews > existing.cumulativeViews) {
      deduped.set(u.videoId, u);
    }
  }

  let lifetimeViews = 0;
  let weeklyDeltaSum = 0;
  let hasAnyDelta = false;
  let hasAnomaly = false;

  for (const u of deduped.values()) {
    const res = calculatePeriodDelta(u.cumulativeViews, u.previousCumulativeViews);
    lifetimeViews += res.lifetimeTotal;
    if (res.periodDelta != null) {
      weeklyDeltaSum += res.periodDelta;
      hasAnyDelta = true;
    }
    if (res.flaggedForReview) hasAnomaly = true;
  }

  return {
    canonicalSongId,
    approvedVideoIds: Array.from(deduped.keys()),
    lifetimeViews,
    weeklyViewsDelta: hasAnyDelta ? weeklyDeltaSum : null,
    hasAnomaly,
  };
}

export type ChartMovementStatus = "new" | "up" | "down" | "same" | "re_entry";

export function computeChartMovement(
  currentRank: number,
  previousRank: number | null,
  everChartedBefore: boolean
): ChartMovementStatus {
  if (previousRank == null) {
    return everChartedBefore ? "re_entry" : "new";
  }
  if (currentRank < previousRank) return "up";
  if (currentRank > previousRank) return "down";
  return "same";
}

/**
 * Normalized cross-platform All-DSP lifetime score.
 * Uses log10 normalization per platform so incomparable metrics (e.g. YouTube views vs
 * Audiomack plays vs Spotify streams) do not distort the combined ranking, and missing
 * platforms are NOT treated as zero performance.
 */
export function computeNormalizedAllDspLifetimeScore(
  platformMetrics: Record<string, number | null | undefined>,
  platformMaxValues: Record<string, number>,
  platformWeights: Record<string, number>
): {
  score: number;
  contributingPlatforms: string[];
  platformScores: Record<string, number>;
} {
  let weightedSum = 0;
  let weightTotal = 0;
  const contributingPlatforms: string[] = [];
  const platformScores: Record<string, number> = {};

  for (const [dsp, rawVal] of Object.entries(platformMetrics)) {
    if (rawVal == null || rawVal <= 0) continue;
    const maxVal = platformMaxValues[dsp] ?? rawVal;
    const weight = platformWeights[dsp] ?? 1.0;
    if (weight <= 0 || maxVal <= 0) continue;

    const norm = Math.min(100, (Math.log10(1 + rawVal) / Math.log10(1 + maxVal)) * 100);
    const rounded = Number(norm.toFixed(2));
    platformScores[dsp] = rounded;
    contributingPlatforms.push(dsp);
    weightedSum += rounded * weight;
    weightTotal += weight;
  }

  return {
    score: weightTotal > 0 ? Number((weightedSum / weightTotal).toFixed(2)) : 0,
    contributingPlatforms,
    platformScores,
  };
}
