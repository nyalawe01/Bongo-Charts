"use client";

import React, { useEffect } from "react";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

interface AdSlotProps {
  slotId: string;
  label?: string;
  format?: "horizontal" | "rectangle";
  variant?: "default" | "in-feed";
}

/**
 * Non-intrusive manual Google AdSense placement.
 * - "default": rounded card between homepage/page sections.
 * - "in-feed": full-bleed edge-to-edge banner matching chart item rows (116px height).
 */
export function AdSlot({
  slotId,
  label = "Advertisement",
  format = "horizontal",
  variant = "default",
}: AdSlotProps) {
  const clientId = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || "";

  useEffect(() => {
    if (!clientId) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // Ignore AdSense push errors in dev/preview
    }
  }, [clientId, slotId]);

  const isInFeed = variant === "in-feed";
  const minHeight = isInFeed ? 100 : format === "horizontal" ? 90 : 250;

  return (
    <aside
      aria-label={label}
      className={isInFeed ? "ad-slot-infeed" : "ad-slot-default"}
    >
      <div className="ad-slot-inner">
        <div className="ad-slot-label">{label}</div>

        {clientId ? (
          <ins
            className="adsbygoogle"
            style={{ display: "block", minHeight }}
            data-ad-client={clientId}
            data-ad-slot={slotId}
            data-ad-format="auto"
            data-full-width-responsive="true"
          />
        ) : (
          <div className="ad-slot-placeholder" style={{ minHeight }}>
            Banner Ad Space ({slotId}) — 728×90 / 320×100
          </div>
        )}
      </div>
    </aside>
  );
}
