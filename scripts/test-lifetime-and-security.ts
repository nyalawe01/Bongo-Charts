import assert from "node:assert/strict";
import {
  aggregateYouTubeSongUploads,
  calculatePeriodDelta,
  computeChartMovement,
  computeNormalizedAllDspLifetimeScore,
} from "../src/lib/lifetime-engine";

function runTests() {
  // 1. Initial observation baseline
  const init = calculatePeriodDelta(1_000_000, null);
  assert.equal(init.lifetimeTotal, 1_000_000);
  assert.equal(init.periodDelta, null);
  assert.equal(init.qualityStatus, "valid");
  assert.equal(init.flaggedForReview, false);

  // 2. Normal weekly cumulative delta
  const growth = calculatePeriodDelta(1_120_000, 1_000_000);
  assert.equal(growth.lifetimeTotal, 1_120_000);
  assert.equal(growth.periodDelta, 120_000);
  assert.equal(growth.qualityStatus, "valid");
  assert.equal(growth.flaggedForReview, false);

  // 3. Negative platform correction (never report negative audience activity)
  const correction = calculatePeriodDelta(980_000, 1_000_000);
  assert.equal(correction.lifetimeTotal, 980_000);
  assert.equal(correction.periodDelta, 0);
  assert.equal(correction.qualityStatus, "anomaly_negative_delta");
  assert.equal(correction.flaggedForReview, true);

  // 4. Abnormal spike flagged for review
  const spike = calculatePeriodDelta(12_000_000, 1_000_000);
  assert.equal(spike.periodDelta, 11_000_000);
  assert.equal(spike.qualityStatus, "anomaly_spike");
  assert.equal(spike.flaggedForReview, true);

  // 5. Multiple YouTube uploads per canonical song (deduped + excludes pending & excluded)
  const ytAgg = aggregateYouTubeSongUploads("song-wewe", [
    {
      videoId: "vid-official",
      canonicalSongId: "song-wewe",
      mappingStatus: "approved",
      cumulativeViews: 10_000_000,
      previousCumulativeViews: 9_700_000,
    },
    {
      // Duplicate videoId in same batch — must NOT double-count
      videoId: "vid-official",
      canonicalSongId: "song-wewe",
      mappingStatus: "approved",
      cumulativeViews: 10_000_000,
      previousCumulativeViews: 9_700_000,
    },
    {
      videoId: "vid-audio",
      canonicalSongId: "song-wewe",
      mappingStatus: "approved",
      cumulativeViews: 2_500_000,
      previousCumulativeViews: 2_400_000,
    },
    {
      // Pending mapping — must be excluded
      videoId: "vid-unofficial",
      canonicalSongId: "song-wewe",
      mappingStatus: "pending",
      cumulativeViews: 5_000_000,
    },
    {
      // Explicitly excluded by admin — must be excluded
      videoId: "vid-excluded",
      canonicalSongId: "song-wewe",
      mappingStatus: "approved",
      isExcluded: true,
      cumulativeViews: 3_000_000,
    },
  ]);
  assert.deepEqual(ytAgg.approvedVideoIds.sort(), ["vid-audio", "vid-official"]);
  assert.equal(ytAgg.lifetimeViews, 12_500_000);
  assert.equal(ytAgg.weeklyViewsDelta, 400_000);
  assert.equal(ytAgg.hasAnomaly, false);

  // 6. Chart movement states
  assert.equal(computeChartMovement(5, null, false), "new");
  assert.equal(computeChartMovement(5, null, true), "re_entry");
  assert.equal(computeChartMovement(3, 7, true), "up");
  assert.equal(computeChartMovement(9, 4, true), "down");
  assert.equal(computeChartMovement(1, 1, true), "same");

  // 7. Normalized All-DSP lifetime score (missing platform NOT treated as zero)
  const scoreRes = computeNormalizedAllDspLifetimeScore(
    { youtube: 15_000_000, audiomack: 2_000_000, spotify: null },
    { youtube: 50_000_000, audiomack: 5_000_000, spotify: 20_000_000 },
    { youtube: 1.0, audiomack: 0.8, spotify: 1.0 }
  );
  assert.deepEqual(scoreRes.contributingPlatforms.sort(), ["audiomack", "youtube"]);
  assert.ok(scoreRes.score > 80 && scoreRes.score <= 100, `Unexpected score: ${scoreRes.score}`);

  console.log("ALL 7 LIFETIME, DEDUPLICATION, MOVEMENT & ALL-DSP TESTS PASSED!");
}

runTests();
