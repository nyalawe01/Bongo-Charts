import { getDb } from "./db";
import {
  fetchInstagramBusinessProfile,
  getInstagramCredentialStatus,
} from "./connectors/instagram-graph";

export interface InstagramCreatorSyncResult {
  configured: boolean;
  reason: string | null;
  attempted: number;
  succeeded: number;
  failed: number;
  mediaSnapshotsSaved: number;
}

/**
 * Daily automated sync for Tanzanian Instagram creators via Meta Business Discovery API.
 * Calculates per-Reel daily & weekly view deltas so deleted posts never cause negative views.
 */
export async function syncInstagramCreators(): Promise<InstagramCreatorSyncResult> {
  const creds = getInstagramCredentialStatus();
  if (!creds.configured) {
    return {
      configured: false,
      reason: creds.reason,
      attempted: 0,
      succeeded: 0,
      failed: 0,
      mediaSnapshotsSaved: 0,
    };
  }

  const db = getDb();
  const now = new Date();
  const nowIso = now.toISOString();
  const today = nowIso.slice(0, 10);
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const creators = db
    .prepare(
      `SELECT id, name, ig_username
       FROM creators
       WHERE is_tanzanian = 1 AND active = 1 AND ig_username IS NOT NULL AND TRIM(ig_username) != ''
       ORDER BY name ASC`
    )
    .all() as Array<{ id: string; name: string; ig_username: string }>;

  const updateCreator = db.prepare(`
    UPDATE creators
    SET avatar_url = COALESCE(?, avatar_url),
        last_fetched_at = ?,
        updated_at = ?
    WHERE id = ?
  `);

  const upsertMediaSnap = db.prepare(`
    INSERT INTO creator_media_snapshots (
      platform, creator_id, media_id, snapshot_date, view_count, like_count, comments_count, media_type, published_at
    ) VALUES ('instagram', ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(platform, creator_id, media_id, snapshot_date) DO UPDATE SET
      view_count = excluded.view_count,
      like_count = excluded.like_count,
      comments_count = excluded.comments_count
  `);

  const getPrevMedia = db.prepare(`
    SELECT view_count
    FROM creator_media_snapshots
    WHERE platform = 'instagram' AND creator_id = ? AND media_id = ? AND snapshot_date = ?
  `);

  const upsertCreatorSnap = db.prepare(`
    INSERT INTO creator_snapshots (
      platform, creator_id, snapshot_date, followers_count, media_count,
      daily_views, weekly_views, follower_delta_daily, follower_delta_weekly,
      engagement_rate, ingested_at
    ) VALUES ('instagram', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(platform, creator_id, snapshot_date) DO UPDATE SET
      followers_count = excluded.followers_count,
      media_count = excluded.media_count,
      daily_views = excluded.daily_views,
      weekly_views = excluded.weekly_views,
      follower_delta_daily = excluded.follower_delta_daily,
      follower_delta_weekly = excluded.follower_delta_weekly,
      engagement_rate = excluded.engagement_rate,
      ingested_at = excluded.ingested_at
  `);

  const getPrevCreatorSnap = db.prepare(`
    SELECT followers_count
    FROM creator_snapshots
    WHERE platform = 'instagram' AND creator_id = ? AND snapshot_date <= ?
    ORDER BY snapshot_date DESC
    LIMIT 1
  `);

  let attempted = 0;
  let succeeded = 0;
  let failed = 0;
  let mediaSnapshotsSaved = 0;

  for (const creator of creators) {
    attempted += 1;
    try {
      const profile = await fetchInstagramBusinessProfile(creator.ig_username);
      if (!profile) {
        failed += 1;
        continue;
      }

      updateCreator.run(profile.profilePictureUrl, nowIso, nowIso, creator.id);

      let dailyViews = 0;
      let weeklyViews = 0;
      let hasDailyBaseline = false;
      let hasWeeklyBaseline = false;
      let engagementTotal = 0;
      let engagementPosts = 0;

      for (const m of profile.media) {
        upsertMediaSnap.run(
          creator.id,
          m.id,
          today,
          m.viewCount,
          m.likeCount,
          m.commentsCount,
          m.mediaType,
          m.timestamp
        );
        mediaSnapshotsSaved += 1;

        if (m.likeCount !== null || m.commentsCount !== null) {
          engagementTotal += (m.likeCount ?? 0) + (m.commentsCount ?? 0);
          engagementPosts += 1;
        }

        if (m.viewCount !== null && m.viewCount >= 0) {
          const prevDay = getPrevMedia.get(creator.id, m.id, yesterday) as
            | { view_count: number | null }
            | undefined;
          if (prevDay && typeof prevDay.view_count === "number") {
            hasDailyBaseline = true;
            dailyViews += Math.max(0, m.viewCount - prevDay.view_count);
          } else if (m.timestamp && m.timestamp.slice(0, 10) >= yesterday) {
            dailyViews += m.viewCount;
          }

          const prevWk = getPrevMedia.get(creator.id, m.id, weekAgo) as
            | { view_count: number | null }
            | undefined;
          if (prevWk && typeof prevWk.view_count === "number") {
            hasWeeklyBaseline = true;
            weeklyViews += Math.max(0, m.viewCount - prevWk.view_count);
          } else if (m.timestamp && m.timestamp.slice(0, 10) >= weekAgo) {
            weeklyViews += m.viewCount;
          }
        }
      }

      const prevDaySnap = getPrevCreatorSnap.get(creator.id, yesterday) as
        | { followers_count: number | null }
        | undefined;
      const prevWkSnap = getPrevCreatorSnap.get(creator.id, weekAgo) as
        | { followers_count: number | null }
        | undefined;

      const followerDeltaDaily =
        profile.followersCount !== null &&
        prevDaySnap &&
        typeof prevDaySnap.followers_count === "number"
          ? profile.followersCount - prevDaySnap.followers_count
          : null;

      const followerDeltaWeekly =
        profile.followersCount !== null &&
        prevWkSnap &&
        typeof prevWkSnap.followers_count === "number"
          ? profile.followersCount - prevWkSnap.followers_count
          : null;

      const engagementRate =
        profile.followersCount && profile.followersCount > 0 && engagementPosts > 0
          ? Number(((engagementTotal / engagementPosts / profile.followersCount) * 100).toFixed(2))
          : null;

      upsertCreatorSnap.run(
        creator.id,
        today,
        profile.followersCount,
        profile.mediaCount,
        hasDailyBaseline || dailyViews > 0 ? dailyViews : null,
        hasWeeklyBaseline || weeklyViews > 0 ? weeklyViews : null,
        followerDeltaDaily,
        followerDeltaWeekly,
        engagementRate,
        nowIso
      );

      succeeded += 1;
    } catch {
      failed += 1;
    }
  }

  return {
    configured: true,
    reason: null,
    attempted,
    succeeded,
    failed,
    mediaSnapshotsSaved,
  };
}
