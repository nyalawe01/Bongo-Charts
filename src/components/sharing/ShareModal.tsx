"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  detectAchievements,
  type SharePayload,
} from "@/lib/sharing/achievement-engine";
import {
  buildShareCaption,
  buildShareCardUrl,
  canUseNativeFileShare,
  canUseNativeShare,
  copyToClipboard,
  getPlatformShareUrl,
  SHARE_FORMATS,
  shareViaNativeApi,
  slugifyFilename,
  toAbsoluteUrl,
  triggerImageDownload,
  type DirectWebPlatform,
  type ShareImageFormat,
} from "@/lib/sharing/social-sharing";

interface ShareModalProps {
  payload: SharePayload;
  onClose: () => void;
}

const SELECTABLE_FORMATS: ShareImageFormat[] = ["1:1", "4:5", "9:16"];

export function ShareModal({ payload, onClose }: ShareModalProps) {
  const achievements = useMemo(() => detectAchievements(payload), [payload]);
  const [selectedAchIdx, setSelectedAchIdx] = useState(0);
  const [format, setFormat] = useState<ShareImageFormat>("1:1");
  const [imgLoaded, setImgLoaded] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [hasNativeShare, setHasNativeShare] = useState(false);
  const [hasFileShare, setHasFileShare] = useState(false);

  const activeAchievement = achievements[selectedAchIdx] || achievements[0];
  const canonicalUrl = toAbsoluteUrl(payload.canonicalUrl);
  const caption = useMemo(
    () => buildShareCaption(payload, activeAchievement),
    [payload, activeAchievement]
  );

  const cardUrl = useMemo(
    () => buildShareCardUrl(payload, format, activeAchievement, false),
    [payload, format, activeAchievement]
  );

  useEffect(() => {
    setHasNativeShare(canUseNativeShare());
    setHasFileShare(canUseNativeFileShare());
  }, []);

  useEffect(() => {
    setImgLoaded(false);
  }, [cardUrl]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const fetchCardBlob = async (targetFormat: ShareImageFormat = format): Promise<Blob> => {
    const url = buildShareCardUrl(payload, targetFormat, activeAchievement, false);
    const res = await fetch(url);
    if (!res.ok) throw new Error("Failed to generate share image");
    return res.blob();
  };

  const filename = `${slugifyFilename(payload.title)}-${format.replace(":", "x")}-bongo-charts.png`;

  const handleDownload = async () => {
    try {
      setBusyAction("download");
      setStatusMsg(null);
      const blob = await fetchCardBlob(format);
      triggerImageDownload(blob, filename);
      setStatusMsg("Image downloaded! Ready to post.");
    } catch {
      setStatusMsg("Could not download image. Please try again.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleNativeShare = async (preferredFormat: ShareImageFormat = format) => {
    try {
      setBusyAction("native");
      setStatusMsg(null);
      const blob = hasFileShare ? await fetchCardBlob(preferredFormat) : null;
      const result = await shareViaNativeApi({
        title: `${payload.title} — Bongo Charts`,
        text: caption,
        url: canonicalUrl,
        imageBlob: blob,
        filename,
      });
      if (result.shared) {
        setStatusMsg(
          result.method === "file"
            ? "Shared image & link via your device."
            : "Shared link via your device."
        );
      } else if (result.method === "unsupported") {
        setStatusMsg("Native sharing is not supported on this browser. Use Download or Copy Link below.");
      }
    } catch {
      setStatusMsg("Could not open device share sheet.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleVisualAppShare = async (appName: "Instagram Stories" | "Instagram Feed" | "Snapchat") => {
    const targetFormat: ShareImageFormat =
      appName === "Instagram Feed" ? "4:5" : "9:16";
    setFormat(targetFormat);

    if (hasFileShare) {
      await handleNativeShare(targetFormat);
      return;
    }

    try {
      setBusyAction(appName);
      const blob = await fetchCardBlob(targetFormat);
      triggerImageDownload(blob, `${slugifyFilename(payload.title)}-${targetFormat.replace(":", "x")}-bongo-charts.png`);
      await copyToClipboard(caption);
      setStatusMsg(
        `${SHARE_FORMATS[targetFormat].label} card downloaded & caption copied. Open ${appName} to post it!`
      );
    } catch {
      setStatusMsg(`Download the ${SHARE_FORMATS[targetFormat].label} card to share on ${appName}.`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDirectPlatform = (platform: DirectWebPlatform) => {
    const shareUrl = getPlatformShareUrl(platform, {
      text: caption,
      url: canonicalUrl,
    });
    window.open(shareUrl, "_blank", "noopener,noreferrer");
  };

  const handleCopyLink = async () => {
    const ok = await copyToClipboard(canonicalUrl);
    setStatusMsg(ok ? "Chart link copied to clipboard!" : "Could not copy link.");
  };

  const handleCopyCaption = async () => {
    const ok = await copyToClipboard(caption);
    setStatusMsg(ok ? "Achievement caption & link copied!" : "Could not copy caption.");
  };

  return (
    <div
      className="bc-share-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Share ${payload.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bc-share-modal">
        <div className="bc-share-header">
          <div>
            <h3 className="bc-share-title">Share Achievement Card</h3>
            <p className="bc-share-sub">
              {payload.title}
              {payload.artist && payload.type !== "artist" ? ` · ${payload.artist}` : ""}
            </p>
          </div>
          <button
            type="button"
            className="bc-share-close"
            aria-label="Close share dialog"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="bc-share-body">
          {/* Left: Live Card Preview */}
          <div className="bc-share-preview-col">
            <div className="bc-share-format-tabs" role="tablist" aria-label="Image format">
              {SELECTABLE_FORMATS.map((f) => (
                <button
                  key={f}
                  type="button"
                  role="tab"
                  aria-selected={format === f}
                  className={`bc-share-format-btn ${format === f ? "active" : ""}`}
                  onClick={() => setFormat(f)}
                >
                  <strong>{SHARE_FORMATS[f].label}</strong>
                  <span>{SHARE_FORMATS[f].description}</span>
                </button>
              ))}
            </div>

            <div className={`bc-share-preview-frame format-${format.replace(":", "-")}`}>
              {!imgLoaded && <div className="bc-share-preview-skeleton">Generating card…</div>}
              <img
                src={cardUrl}
                alt={`${payload.title} Bongo Charts share card`}
                className={`bc-share-preview-img ${imgLoaded ? "loaded" : ""}`}
                onLoad={() => setImgLoaded(true)}
              />
            </div>
          </div>

          {/* Right: Achievements + Actions */}
          <div className="bc-share-actions-col">
            {achievements.length > 1 && (
              <div className="bc-share-section">
                <div className="bc-share-label">Select Achievement</div>
                <div className="bc-share-ach-list">
                  {achievements.map((ach, idx) => (
                    <button
                      key={ach.id}
                      type="button"
                      className={`bc-share-ach-pill ${idx === selectedAchIdx ? "active" : ""}`}
                      onClick={() => setSelectedAchIdx(idx)}
                    >
                      {ach.badge}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="bc-share-section">
              <div className="bc-share-label">Share Image &amp; Link</div>
              <div className="bc-share-primary-grid">
                {hasNativeShare && (
                  <button
                    type="button"
                    className="bc-share-btn bc-share-btn-primary"
                    disabled={busyAction !== null}
                    onClick={() => handleNativeShare(format)}
                  >
                    {busyAction === "native" ? "Opening…" : "Share via Device"}
                  </button>
                )}
                <button
                  type="button"
                  className="bc-share-btn bc-share-btn-accent"
                  disabled={busyAction !== null}
                  onClick={handleDownload}
                >
                  {busyAction === "download" ? "Preparing PNG…" : `Download PNG (${format})`}
                </button>
              </div>
            </div>

            <div className="bc-share-section">
              <div className="bc-share-label">Visual Apps (Image Card)</div>
              <div className="bc-share-platforms-grid">
                <button
                  type="button"
                  className="bc-share-plat-btn"
                  disabled={busyAction !== null}
                  onClick={() => handleVisualAppShare("Instagram Stories")}
                >
                  Instagram Stories
                </button>
                <button
                  type="button"
                  className="bc-share-plat-btn"
                  disabled={busyAction !== null}
                  onClick={() => handleVisualAppShare("Instagram Feed")}
                >
                  Instagram Feed
                </button>
                <button
                  type="button"
                  className="bc-share-plat-btn"
                  disabled={busyAction !== null}
                  onClick={() => handleVisualAppShare("Snapchat")}
                >
                  Snapchat
                </button>
              </div>
            </div>

            <div className="bc-share-section">
              <div className="bc-share-label">Share Link &amp; Preview</div>
              <div className="bc-share-platforms-grid">
                <button
                  type="button"
                  className="bc-share-plat-btn"
                  onClick={() => handleDirectPlatform("whatsapp")}
                >
                  WhatsApp
                </button>
                <button
                  type="button"
                  className="bc-share-plat-btn"
                  onClick={() => handleDirectPlatform("x")}
                >
                  X (Twitter)
                </button>
                <button
                  type="button"
                  className="bc-share-plat-btn"
                  onClick={() => handleDirectPlatform("facebook")}
                >
                  Facebook
                </button>
                <button
                  type="button"
                  className="bc-share-plat-btn"
                  onClick={() => handleDirectPlatform("telegram")}
                >
                  Telegram
                </button>
              </div>
            </div>

            <div className="bc-share-copy-row">
              <button type="button" className="bc-share-copy-btn" onClick={handleCopyLink}>
                Copy Link
              </button>
              <button type="button" className="bc-share-copy-btn" onClick={handleCopyCaption}>
                Copy Caption
              </button>
            </div>

            {statusMsg && <div className="bc-share-status">{statusMsg}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
