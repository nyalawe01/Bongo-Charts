import type { DetectedAchievement, SharePayload } from "./achievement-engine";

export type ShareImageFormat = "1:1" | "4:5" | "9:16" | "og";

export interface FormatSpec {
  id: ShareImageFormat;
  label: string;
  description: string;
  width: number;
  height: number;
}

export const SHARE_FORMATS: Record<ShareImageFormat, FormatSpec> = {
  "1:1": {
    id: "1:1",
    label: "Square (1:1)",
    description: "Feed · X · WhatsApp",
    width: 1080,
    height: 1080,
  },
  "4:5": {
    id: "4:5",
    label: "Portrait (4:5)",
    description: "Instagram · Facebook",
    width: 1080,
    height: 1350,
  },
  "9:16": {
    id: "9:16",
    label: "Story (9:16)",
    description: "IG Story · Snapchat · Status",
    width: 1080,
    height: 1920,
  },
  og: {
    id: "og",
    label: "Link Preview",
    description: "Open Graph",
    width: 1200,
    height: 630,
  },
};

export const SITE_ORIGIN = "https://www.bongo-chart.com";

export function toAbsoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const clean = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${SITE_ORIGIN}${clean}`;
}

export function buildShareCardUrl(
  payload: SharePayload,
  format: ShareImageFormat,
  achievement?: DetectedAchievement,
  absolute = false
): string {
  const params = new URLSearchParams();
  params.set("format", format);
  params.set("type", payload.type);
  params.set("title", payload.title.slice(0, 120));
  if (payload.artist) params.set("artist", payload.artist.slice(0, 120));
  if (payload.artworkUrl) params.set("artwork", payload.artworkUrl);
  if (payload.rank != null) params.set("rank", String(payload.rank));
  if (payload.previousRank != null) params.set("prev", String(payload.previousRank));
  if (payload.peakRank != null) params.set("peak", String(payload.peakRank));
  if (payload.weeksOnChart != null) params.set("weeks", String(payload.weeksOnChart));
  if (payload.periodUnit) params.set("unit", payload.periodUnit);
  if (payload.movementType) params.set("move", payload.movementType);
  if (payload.movementDelta != null) params.set("delta", String(payload.movementDelta));
  params.set("chart", payload.chartName.slice(0, 100));
  params.set("platform", payload.platform.slice(0, 60));
  params.set("period", payload.periodLabel.slice(0, 80));
  if (payload.metricBadge) params.set("metric", payload.metricBadge.slice(0, 60));
  if (achievement) {
    params.set("badge", achievement.badge.slice(0, 60));
    params.set("headline", achievement.headline.slice(0, 110));
  }
  if (payload.topHighlights && payload.topHighlights.length > 0) {
    const encoded = payload.topHighlights
      .slice(0, 3)
      .map((h) => `${h.rank}. ${h.title}${h.artist ? ` — ${h.artist}` : ""}`)
      .join(" | ");
    params.set("highlights", encoded.slice(0, 260));
  }

  params.set("v", "2");
  const path = `/api/share/card?${params.toString()}`;
  return absolute ? `${SITE_ORIGIN}${path}` : path;
}

export function buildShareCaption(
  payload: SharePayload,
  achievement: DetectedAchievement
): string {
  const url = toAbsoluteUrl(payload.canonicalUrl);

  if (payload.type === "chart") {
    const top1 = payload.topHighlights?.[0];
    const topLine = top1
      ? ` #1: ${top1.title}${top1.artist ? ` by ${top1.artist}` : ""}.`
      : "";
    return `${payload.chartName} (${payload.periodLabel}) is live on Bongo Charts!${topLine}\n\nExplore the full chart: ${url}`;
  }

  const subject =
    payload.type === "artist"
      ? payload.title
      : payload.artist
      ? `"${payload.title}" by ${payload.artist}`
      : `"${payload.title}"`;

  return `${subject} — ${achievement.headline}! (${payload.periodLabel})\n\nSee the official chart on Bongo Charts: ${url}`;
}

export function canUseNativeShare(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

export function canUseNativeFileShare(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") {
    return false;
  }
  try {
    const testFile = new File(["x"], "test.png", { type: "image/png" });
    return navigator.canShare({ files: [testFile] });
  } catch {
    return false;
  }
}

export async function shareViaNativeApi(opts: {
  title: string;
  text: string;
  url: string;
  imageBlob?: Blob | null;
  filename?: string;
}): Promise<{ shared: boolean; method: "file" | "link" | "cancelled" | "unsupported" }> {
  if (!canUseNativeShare()) {
    return { shared: false, method: "unsupported" };
  }

  try {
    if (opts.imageBlob && typeof navigator.canShare === "function") {
      const file = new File([opts.imageBlob], opts.filename || "bongo-charts-card.png", {
        type: "image/png",
      });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: opts.title,
          text: opts.text,
          url: opts.url,
          files: [file],
        });
        return { shared: true, method: "file" };
      }
    }

    await navigator.share({
      title: opts.title,
      text: opts.text,
      url: opts.url,
    });
    return { shared: true, method: "link" };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { shared: false, method: "cancelled" };
    }
    return { shared: false, method: "unsupported" };
  }
}

export type DirectWebPlatform = "whatsapp" | "x" | "facebook" | "telegram";

export function getPlatformShareUrl(
  platform: DirectWebPlatform,
  opts: { text: string; url: string }
): string {
  const encodedText = encodeURIComponent(opts.text);
  const encodedUrl = encodeURIComponent(opts.url);

  switch (platform) {
    case "whatsapp":
      return `https://wa.me/?text=${encodedText}`;
    case "x":
      return `https://twitter.com/intent/tweet?text=${encodedText}`;
    case "facebook":
      return `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`;
    case "telegram":
      return `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`;
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function triggerImageDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export function slugifyFilename(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "bongo-charts"
  );
}
