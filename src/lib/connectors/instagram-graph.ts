/**
 * Official Meta Instagram Graph API — Business Discovery Connector
 * Docs: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/business-discovery
 *
 * Required environment variables:
 *   - META_IG_ACCESS_TOKEN : Facebook User/Page Graph API Access Token (starts with EAA...)
 *                            with instagram_basic, instagram_manage_insights, pages_read_engagement
 *   - META_IG_USER_ID      : Your own connected Instagram Business/Creator Account ID (numeric)
 *
 * Note: Meta Llama API keys (LLM_... / LLM|...) are NOT Graph API tokens and will be rejected.
 */

export interface InstagramMediaItem {
  id: string;
  mediaType: string;
  timestamp: string | null;
  likeCount: number | null;
  commentsCount: number | null;
  viewCount: number | null;
}

export interface InstagramBusinessProfile {
  igUserId: string;
  username: string;
  name: string | null;
  profilePictureUrl: string | null;
  followersCount: number | null;
  mediaCount: number | null;
  media: InstagramMediaItem[];
}

export interface InstagramCredentialStatus {
  configured: boolean;
  reason: string | null;
}

const GRAPH_VERSION = "v22.0";

export function getInstagramCredentialStatus(): InstagramCredentialStatus {
  const token = (process.env.META_IG_ACCESS_TOKEN || "").trim();
  const igUserId = (process.env.META_IG_USER_ID || "").trim();

  if (!token) {
    return {
      configured: false,
      reason: "META_IG_ACCESS_TOKEN is not configured",
    };
  }
  if (/^LLM[_|]/i.test(token)) {
    return {
      configured: false,
      reason:
        "META_IG_ACCESS_TOKEN looks like a Meta Llama AI key (LLM_...). Instagram Business Discovery requires a Facebook Graph API access token (EAA...) plus META_IG_USER_ID.",
    };
  }
  if (!igUserId || !/^\d+$/.test(igUserId)) {
    return {
      configured: false,
      reason:
        "META_IG_USER_ID (numeric Instagram Business/Creator Account ID linked to your Facebook Page) is missing or invalid.",
    };
  }
  return { configured: true, reason: null };
}

export function hasInstagramGraphCredentials(): boolean {
  return getInstagramCredentialStatus().configured;
}

export async function fetchInstagramBusinessProfile(
  targetUsername: string
): Promise<InstagramBusinessProfile | null> {
  const creds = getInstagramCredentialStatus();
  if (!creds.configured) return null;

  const token = (process.env.META_IG_ACCESS_TOKEN || "").trim();
  const myIgUserId = (process.env.META_IG_USER_ID || "").trim();
  const cleanHandle = targetUsername.replace(/^@/, "").trim().toLowerCase();
  if (!cleanHandle) return null;

  const fields =
    `business_discovery.username(${cleanHandle}){` +
    `id,username,name,followers_count,media_count,profile_picture_url,` +
    `media.limit(25){id,media_type,timestamp,like_count,comments_count,view_count}` +
    `}`;

  const url =
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(myIgUserId)}` +
    `?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(token)}`;

  const res = await fetch(url, {
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });

  if (!res.ok) {
    let errMsg = `HTTP ${res.status}`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string; code?: number } };
      if (errJson?.error?.message) {
        errMsg = `${errMsg}: ${errJson.error.message}`;
      }
    } catch {
      // Ignore parse error
    }
    throw new Error(`Instagram Business Discovery failed for @${cleanHandle} (${errMsg})`);
  }

  const json = (await res.json()) as {
    business_discovery?: {
      id?: string;
      username?: string;
      name?: string;
      followers_count?: number;
      media_count?: number;
      profile_picture_url?: string;
      media?: {
        data?: Array<{
          id?: string;
          media_type?: string;
          timestamp?: string;
          like_count?: number;
          comments_count?: number;
          view_count?: number;
        }>;
      };
    };
  };

  const bd = json.business_discovery;
  if (!bd || !bd.id || !bd.username) return null;

  const media: InstagramMediaItem[] = (bd.media?.data || [])
    .filter((m): m is NonNullable<typeof m> & { id: string } => Boolean(m?.id))
    .map((m) => ({
      id: m.id,
      mediaType: String(m.media_type || "VIDEO"),
      timestamp: m.timestamp ?? null,
      likeCount: typeof m.like_count === "number" ? m.like_count : null,
      commentsCount: typeof m.comments_count === "number" ? m.comments_count : null,
      viewCount: typeof m.view_count === "number" ? m.view_count : null,
    }));

  return {
    igUserId: bd.id,
    username: bd.username,
    name: bd.name ?? null,
    profilePictureUrl: bd.profile_picture_url ?? null,
    followersCount: typeof bd.followers_count === "number" ? bd.followers_count : null,
    mediaCount: typeof bd.media_count === "number" ? bd.media_count : null,
    media,
  };
}
