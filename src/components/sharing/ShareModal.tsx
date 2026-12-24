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

const SELECTABLE_FORMATS: ShareImageFormat[] = ["4:5", "1:1", "9:16"];

export function ShareModal({ payload, onClose }: ShareModalProps) {
  const achievements = useMemo(() => detectAchievements(payload), [payload]);
  const [selectedAchIdx, setSelectedAchIdx] = useState(0);
  const [format, setFormat] = useState<ShareImageFormat>("4:5");
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);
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
    setImgError(false);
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
      setStatusMsg("Image saved! Ready to post.");
    } catch {
      setStatusMsg("Could not save image. Please try again.");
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
            ? "Shared card & link via your device."
            : "Shared link via your device."
        );
      } else if (result.method === "unsupported") {
        setStatusMsg("Native share is unavailable on this browser. Use Save image or Copy link below.");
      }
    } catch {
      setStatusMsg("Could not open device share sheet.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleVisualAppShare = async (appName: "Instagram" | "Snapchat") => {
    const targetFormat: ShareImageFormat = "9:16";
    setFormat(targetFormat);

    if (hasFileShare) {
      await handleNativeShare(targetFormat);
      return;
    }

    try {
      setBusyAction(appName);
      const blob = await fetchCardBlob(targetFormat);
      triggerImageDownload(
        blob,
        `${slugifyFilename(payload.title)}-9x16-bongo-charts.png`
      );
      await copyToClipboard(caption);
      setStatusMsg(`9:16 card saved & caption copied. Open ${appName} to post!`);
    } catch {
      setStatusMsg(`Save the 9:16 card below to post on ${appName}.`);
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

  const handleEmailShare = () => {
    const subject = encodeURIComponent(`${payload.title} — Bongo Charts`);
    const body = encodeURIComponent(caption);
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };

  const handleCopyLink = async () => {
    const ok = await copyToClipboard(canonicalUrl);
    setStatusMsg(ok ? "Link copied to clipboard" : "Could not copy link");
  };

  return (
    <div
      className="yt-share-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Share ${payload.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="yt-share-dialog">
        {/* Top Live Preview Image Container (YouTube Music Charts style) */}
        <div className="yt-share-preview-container">
          {!imgLoaded && !imgError && (
            <div className="yt-share-preview-skeleton">Generating card…</div>
          )}
          {imgError && (
            <div className="yt-share-preview-skeleton">
              Preview unavailable — try another format or Copy link below.
            </div>
          )}
          <img
            src={cardUrl}
            alt={`${payload.title} Bongo Charts share card`}
            className={`yt-share-preview-img ${imgLoaded ? "loaded" : ""}`}
            onLoad={() => {
              setImgLoaded(true);
              setImgError(false);
            }}
            onError={() => {
              setImgLoaded(false);
              setImgError(true);
            }}
          />

          <div className="yt-share-format-bar" role="tablist" aria-label="Card size">
            {SELECTABLE_FORMATS.map((f) => (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={format === f}
                className={`yt-share-format-chip ${format === f ? "active" : ""}`}
                onClick={() => setFormat(f)}
              >
                {SHARE_FORMATS[f].label}
              </button>
            ))}
          </div>
        </div>

        {/* Share Panel Body */}
        <div className="yt-share-panel">
          <div className="yt-share-header">
            <h2 className="yt-share-heading">Share</h2>
            <button
              type="button"
              className="yt-share-close"
              aria-label="Close"
              onClick={onClose}
            >
              <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                <path d="M17.293 5.293 12 10.586 6.707 5.293a1 1 0 10-1.414 1.414L10.586 12l-5.293 5.293a1 1 0 001.414 1.414L12 13.414l5.293 5.293a1 1 0 001.414-1.414L13.414 12l5.293-5.293a1 1 0 10-1.414-1.414Z" />
              </svg>
            </button>
          </div>

          {achievements.length > 1 && (
            <div className="yt-share-ach-row">
              {achievements.map((ach, idx) => (
                <button
                  key={ach.id}
                  type="button"
                  className={`yt-share-ach-chip ${idx === selectedAchIdx ? "active" : ""}`}
                  onClick={() => setSelectedAchIdx(idx)}
                >
                  {ach.badge}
                </button>
              ))}
            </div>
          )}

          {/* Horizontal Row of Circular Branded Share Targets */}
          <div className="yt-share-targets" role="toolbar" aria-label="Share platforms">
            <button
              type="button"
              className="yt-share-target"
              onClick={() => handleDirectPlatform("whatsapp")}
            >
              <span className="yt-share-circle" style={{ background: "#25D366" }}>
                <svg viewBox="0 0 60 60" width="56" height="56" aria-hidden="true">
                  <path
                    d="M39.77 19.35C37.05 16.55 33.42 15 29.56 15c-7.96 0-14.44 6.66-14.44 14.87 0 2.62.66 5.18 1.93 7.43L15 45l7.66-2.07c2.11 1.19 4.49 1.8 6.9 1.8 7.95 0 14.44-6.66 14.44-14.87 0-3.96-1.5-7.7-4.23-10.51Z"
                    fill="#fff"
                  />
                </svg>
              </span>
              <span className="yt-share-target-label">WhatsApp</span>
            </button>

            <button
              type="button"
              className="yt-share-target"
              onClick={() => handleDirectPlatform("facebook")}
            >
              <span className="yt-share-circle" style={{ background: "#1877F2" }}>
                <svg viewBox="0 0 60 60" width="56" height="56" aria-hidden="true">
                  <path
                    d="M25.73 45h5.46V30.01h4.09l.81-4.69h-4.9v-3.39c0-1.09.71-2.24 1.72-2.24h2.79V15h-3.42c-5.35.19-6.44 3.29-6.54 6.54v3.78H23v4.69h2.73V45z"
                    fill="#fff"
                  />
                </svg>
              </span>
              <span className="yt-share-target-label">Facebook</span>
            </button>

            <button
              type="button"
              className="yt-share-target"
              onClick={() => handleDirectPlatform("x")}
            >
              <span className="yt-share-circle" style={{ background: "#000000", border: "1px solid rgba(255,255,255,0.22)" }}>
                <svg viewBox="0 0 192 192" width="56" height="56" aria-hidden="true">
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M42 47h34l24 31.5L127 47h17l-36.5 41.5L150 145h-33l-26-34-30 34H44l39-44.5L42 47zm20 10h9.5l59 78h-9L62 57z"
                    fill="#fff"
                  />
                </svg>
              </span>
              <span className="yt-share-target-label">X</span>
            </button>

            <button
              type="button"
              className="yt-share-target"
              onClick={() => handleDirectPlatform("telegram")}
            >
              <span className="yt-share-circle" style={{ background: "#229ED9" }}>
                <svg viewBox="0 0 24 24" width="28" height="28" fill="#fff" aria-hidden="true">
                  <path d="M21.2 4.6 2.9 11.7c-1.2.5-1.2 1.2-.2 1.5l4.7 1.5 10.9-6.9c.5-.3 1-.1.6.2l-8.8 8-.3 4.8c.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.9-1.5-1.6Z" />
                </svg>
              </span>
              <span className="yt-share-target-label">Telegram</span>
            </button>

            <button
              type="button"
              className="yt-share-target"
              disabled={busyAction !== null}
              onClick={() => handleVisualAppShare("Instagram")}
            >
              <span
                className="yt-share-circle"
                style={{
                  background:
                    "radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285AEB 90%)",
                }}
              >
                <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" strokeWidth="2.1" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle cx="17.5" cy="6.5" r="1" fill="#fff" stroke="none" />
                </svg>
              </span>
              <span className="yt-share-target-label">Instagram</span>
            </button>

            <button
              type="button"
              className="yt-share-target"
              onClick={handleEmailShare}
            >
              <span className="yt-share-circle" style={{ background: "#64748b" }}>
                <svg viewBox="0 0 60 60" width="56" height="56" aria-hidden="true">
                  <path
                    d="M40.53 19.16h-22c-1.74 0-2.99 1.24-3 3v16c0 1.76 1.26 3 3 3h22c1.74 0 3-1.24 3-3v-16c0-1.76-1.26-3-3-3zm0 6-11 7-11-7v-3l11 7 11-7v3z"
                    fill="#fff"
                  />
                </svg>
              </span>
              <span className="yt-share-target-label">Email</span>
            </button>

            {hasNativeShare && (
              <button
                type="button"
                className="yt-share-target"
                disabled={busyAction !== null}
                onClick={() => handleNativeShare(format)}
              >
                <span className="yt-share-circle" style={{ background: "#f1920c" }}>
                  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#000000" strokeWidth="2.2" aria-hidden="true">
                    <circle cx="18" cy="5" r="3" />
                    <circle cx="6" cy="12" r="3" />
                    <circle cx="18" cy="19" r="3" />
                    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                  </svg>
                </span>
                <span className="yt-share-target-label">More</span>
              </button>
            )}
          </div>

          {/* First-Party Action List (Copy link & Save image, just like YouTube Music Charts) */}
          <div className="yt-share-list" role="list">
            <button
              type="button"
              className="yt-share-list-item"
              role="listitem"
              onClick={handleCopyLink}
            >
              <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                <path d="M19 1H9a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V3a2 2 0 00-2-2ZM9 17V3h10v14H9Zm-4 4V5a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2H5Z" />
              </svg>
              <span>Copy link</span>
            </button>

            <button
              type="button"
              className="yt-share-list-item"
              role="listitem"
              disabled={busyAction !== null}
              onClick={handleDownload}
            >
              <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                <path d="M12 2a1 1 0 00-1 1v11.586l-4.293-4.293a1 1 0 10-1.414 1.414L12 18.414l6.707-6.707a1 1 0 10-1.414-1.414L13 14.586V3a1 1 0 00-1-1Zm7 18H5a1 1 0 000 2h14a1 1 0 000-2Z" />
              </svg>
              <span>{busyAction === "download" ? "Saving image…" : "Save image"}</span>
            </button>
          </div>

          {statusMsg && <div className="yt-share-toast">{statusMsg}</div>}
        </div>
      </div>
    </div>
  );
}
