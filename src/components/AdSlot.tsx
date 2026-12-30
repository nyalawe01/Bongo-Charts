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
  const clientId =
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || "ca-pub-9673174972612434";
  const resolvedSlot = /^\d+$/.test(slotId) ? slotId : "3307600166";

  useEffect(() => {
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // Ignore AdSense push errors in dev/preview or duplicate strict-mode mounts
    }
  }, [clientId, slotId]);

  const isInFeed = variant === "in-feed";
  const insVariantClass = isInFeed ? "ad-slot-ins-infeed" : `ad-slot-ins-${format}`;
  const adFormat = isInFeed || format === "horizontal" ? "horizontal" : "auto";

  return (
    <aside
      aria-label={label}
      className={isInFeed ? "ad-slot-infeed" : "ad-slot-default"}
    >
      <div className="ad-slot-inner">
        <ins
          className={`adsbygoogle ad-slot-ins ${insVariantClass}`}
          style={{ display: "block" }}
          data-ad-client={clientId}
          data-ad-slot={resolvedSlot}
          data-ad-format={adFormat}
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
