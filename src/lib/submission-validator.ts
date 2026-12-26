export const SOCIAL_KEYS = ["instagram", "tiktok", "youtube", "x", "facebook"] as const;
export const DSP_KEYS = [
  "spotify",
  "apple_music",
  "audiomack",
  "boomplay",
  "shazam",
  "deezer",
] as const;

export type SocialKey = (typeof SOCIAL_KEYS)[number];
export type DspKey = (typeof DSP_KEYS)[number];
export type PlatformKey = SocialKey | DspKey;

export type LinkStatus = "valid" | "invalid" | "check_manually";

export interface LinkValidationResult {
  key: PlatformKey;
  kind: "social" | "dsp";
  raw: string;
  normalizedUrl: string;
  status: LinkStatus;
  reason: string;
  httpStatus?: number;
}

export interface SubmissionValidationSummary {
  flaggedCount: number;
  validCount: number;
  checkManuallyCount: number;
  results: Record<string, LinkValidationResult>;
}

const DOMAIN_RULES: Record<PlatformKey, { hosts: string[]; label: string; handleBase?: string }> = {
  instagram: { hosts: ["instagram.com", "www.instagram.com", "m.instagram.com"], label: "Instagram", handleBase: "https://www.instagram.com/" },
  tiktok: { hosts: ["tiktok.com", "www.tiktok.com", "vm.tiktok.com"], label: "TikTok", handleBase: "https://www.tiktok.com/@" },
  youtube: { hosts: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "music.youtube.com"], label: "YouTube", handleBase: "https://www.youtube.com/@" },
  x: { hosts: ["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"], label: "X (Twitter)", handleBase: "https://x.com/" },
  facebook: { hosts: ["facebook.com", "www.facebook.com", "m.facebook.com", "fb.com", "www.fb.com"], label: "Facebook", handleBase: "https://www.facebook.com/" },
  spotify: { hosts: ["open.spotify.com", "spotify.com", "www.spotify.com"], label: "Spotify" },
  apple_music: { hosts: ["music.apple.com", "itunes.apple.com"], label: "Apple Music" },
  audiomack: { hosts: ["audiomack.com", "www.audiomack.com"], label: "Audiomack" },
  boomplay: { hosts: ["boomplay.com", "www.boomplay.com"], label: "Boomplay" },
  shazam: { hosts: ["shazam.com", "www.shazam.com"], label: "Shazam" },
  deezer: { hosts: ["deezer.com", "www.deezer.com"], label: "Deezer" },
};

export const PLATFORM_LABELS: Record<PlatformKey, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  x: "X (Twitter)",
  facebook: "Facebook",
  spotify: "Spotify",
  apple_music: "Apple Music",
  audiomack: "Audiomack",
  boomplay: "Boomplay",
  shazam: "Shazam",
  deezer: "Deezer",
};

function normalizeCandidateUrl(raw: string, key: PlatformKey, kind: "social" | "dsp"): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Allow @handles for social links
  if (kind === "social" && !/^https?:\/\//i.test(trimmed) && !trimmed.includes("/")) {
    const clean = trimmed.replace(/^@+/, "").trim();
    if (!clean || !/^[A-Za-z0-9._-]{1,60}$/.test(clean)) return null;
    const base = DOMAIN_RULES[key].handleBase;
    if (base) return `${base}${clean}`;
  }

  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(withProto);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

function validatePlatformPath(key: PlatformKey, url: URL): string | null {
  const p = url.pathname.toLowerCase();
  if (!p || p === "/") return "URL points to the homepage instead of a profile page.";

  if (key === "spotify") {
    if (!p.includes("/artist/")) {
      return "Spotify link must be an artist profile URL (/artist/...).";
    }
    if (!/\/artist\/[a-z0-9]{15,30}/i.test(url.pathname)) {
      return "Spotify artist ID appears incomplete or invalid.";
    }
  } else if (key === "apple_music") {
    if (!p.includes("/artist/")) {
      return "Apple Music link must be an artist profile URL (/artist/...).";
    }
    if (!/\/\d{4,}/.test(url.pathname)) {
      return "Apple Music artist ID appears missing.";
    }
  } else if (key === "audiomack") {
    const first = p.split("/").filter(Boolean)[0] || "";
    if (["song", "album", "playlist", "top", "search", "trending", "discover"].includes(first)) {
      return "Audiomack link must point to an artist profile, not a song/chart page.";
    }
  } else if (key === "boomplay") {
    if (!p.includes("/artists/")) {
      return "Boomplay link must be an artist profile URL (/artists/...).";
    }
  } else if (key === "shazam") {
    if (!p.includes("/artist/")) {
      return "Shazam link must be an artist profile URL (/artist/...).";
    }
  } else if (key === "deezer") {
    if (!p.includes("/artist/") || !/\/artist\/\d+/.test(url.pathname)) {
      return "Deezer link must be an artist profile URL (/artist/<id>).";
    }
  }
  return null;
}

async function checkReachability(url: string): Promise<{ status: LinkStatus; reason: string; httpStatus?: number }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; BongoChartsLinkVerifier/1.0)",
      },
    });
    if (res.ok) {
      return { status: "valid", reason: "Reachable and format verified.", httpStatus: res.status };
    }
    if (res.status === 404 || res.status === 410) {
      return {
        status: "invalid",
        reason: `Page not found (HTTP ${res.status}) — contact user or locate manually.`,
        httpStatus: res.status,
      };
    }
    // 401/403/405/429/999 are commonly returned by bot-protected platforms (IG, TikTok, Spotify, Apple)
    if ([401, 403, 405, 429, 999].includes(res.status)) {
      return {
        status: "check_manually",
        reason: `Valid format; platform blocked automated check (HTTP ${res.status}).`,
        httpStatus: res.status,
      };
    }
    return {
      status: "check_manually",
      reason: `Valid format; unexpected response (HTTP ${res.status}).`,
      httpStatus: res.status,
    };
  } catch {
    return {
      status: "check_manually",
      reason: "Valid format; live check timed out — verify manually if needed.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function validateSingleLink(
  key: PlatformKey,
  kind: "social" | "dsp",
  rawValue: string
): Promise<LinkValidationResult> {
  const raw = rawValue.trim();
  const rule = DOMAIN_RULES[key];
  const normalizedUrl = normalizeCandidateUrl(raw, key, kind);

  if (!normalizedUrl) {
    return {
      key,
      kind,
      raw,
      normalizedUrl: raw,
      status: "invalid",
      reason: `Invalid ${rule.label} link or handle format.`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(normalizedUrl);
  } catch {
    return {
      key,
      kind,
      raw,
      normalizedUrl,
      status: "invalid",
      reason: `Malformed ${rule.label} URL.`,
    };
  }

  const host = parsed.hostname.toLowerCase();
  const hostAllowed = rule.hosts.some((h) => host === h || host.endsWith(`.${h}`));
  if (!hostAllowed) {
    return {
      key,
      kind,
      raw,
      normalizedUrl,
      status: "invalid",
      reason: `Wrong domain (${host}) — expected a ${rule.label} link.`,
    };
  }

  const pathError = validatePlatformPath(key, parsed);
  if (pathError) {
    return {
      key,
      kind,
      raw,
      normalizedUrl,
      status: "invalid",
      reason: pathError,
    };
  }

  const reach = await checkReachability(normalizedUrl);
  return {
    key,
    kind,
    raw,
    normalizedUrl,
    status: reach.status,
    reason: reach.reason,
    httpStatus: reach.httpStatus,
  };
}

export async function validateSubmissionLinks(
  role: "artist" | "creator",
  socialLinks: Partial<Record<SocialKey, string>>,
  dspLinks: Partial<Record<DspKey, string>>
): Promise<SubmissionValidationSummary> {
  const tasks: Array<Promise<LinkValidationResult>> = [];

  for (const key of SOCIAL_KEYS) {
    const val = socialLinks[key];
    if (val && val.trim()) {
      tasks.push(validateSingleLink(key, "social", val));
    }
  }

  if (role === "artist") {
    for (const key of DSP_KEYS) {
      const val = dspLinks[key];
      if (val && val.trim()) {
        tasks.push(validateSingleLink(key, "dsp", val));
      }
    }
  }

  const settled = await Promise.all(tasks);
  const results: Record<string, LinkValidationResult> = {};
  let flaggedCount = 0;
  let validCount = 0;
  let checkManuallyCount = 0;

  for (const r of settled) {
    results[r.key] = r;
    if (r.status === "invalid") flaggedCount += 1;
    else if (r.status === "valid") validCount += 1;
    else checkManuallyCount += 1;
  }

  return { flaggedCount, validCount, checkManuallyCount, results };
}

/* ---------------------------------------------------------
   ID / HANDLE EXTRACTORS (for Approve & Connect)
--------------------------------------------------------- */

export function extractSpotifyArtistId(url: string): string | null {
  const m = /\/artist\/([A-Za-z0-9]{15,30})/.exec(url);
  return m ? m[1] : null;
}

export function extractAppleArtistId(url: string): string | null {
  const m = /\/artist\/(?:[^/]+\/)?(\d{4,})/.exec(url);
  return m ? m[1] : null;
}

export function extractAudiomackSlug(url: string): string | null {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    const seg = u.pathname.split("/").filter(Boolean)[0];
    if (!seg) return null;
    if (["song", "album", "playlist", "top", "search", "trending", "discover"].includes(seg.toLowerCase())) {
      return null;
    }
    return seg.replace(/[^A-Za-z0-9._-]/g, "");
  } catch {
    return null;
  }
}

export function extractDeezerArtistId(url: string): string | null {
  const m = /\/artist\/(\d+)/.exec(url);
  return m ? m[1] : null;
}

export function extractYoutubeInfo(input: string): { channelId: string | null; handle: string | null } {
  const trimmed = input.trim();
  if (!trimmed) return { channelId: null, handle: null };
  if (/^UC[A-Za-z0-9_-]{20,}$/.test(trimmed)) return { channelId: trimmed, handle: null };
  if (/^@[A-Za-z0-9._-]+$/.test(trimmed)) return { channelId: null, handle: trimmed };
  try {
    const u = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    const ch = /\/channel\/(UC[A-Za-z0-9_-]{20,})/.exec(u.pathname);
    if (ch) return { channelId: ch[1], handle: null };
    const h = /\/(@[A-Za-z0-9._-]+)/.exec(u.pathname);
    if (h) return { channelId: null, handle: h[1] };
    return { channelId: null, handle: null };
  } catch {
    return { channelId: null, handle: null };
  }
}

export function extractSocialHandle(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (!trimmed.includes("/")) return trimmed.replace(/^@+/, "").trim() || null;
  try {
    const u = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    const segs = u.pathname.split("/").filter(Boolean);
    if (!segs.length) return null;
    return segs[0].replace(/^@+/, "").trim() || null;
  } catch {
    return null;
  }
}
