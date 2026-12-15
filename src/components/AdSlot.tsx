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
}

/**
 * Non-intrusive manual Google AdSense placement.
 * - When NEXT_PUBLIC_ADSENSE_CLIENT_ID is set in Vercel env vars, renders a live Google AdSense unit.
 * - Otherwise renders a subtle, clean placeholder box so you can verify placement without disturbing readers.
 */
export function AdSlot({
  slotId,
  label = "Advertisement",
  format = "horizontal",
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

  const minHeight = format === "horizontal" ? 90 : 250;

  return (
    <aside
      aria-label={label}
      style={{
        margin: "24px 0",
        padding: "10px 14px",
        borderRadius: 12,
        background: "rgba(7, 21, 45, 0.025)",
        border: "1px dashed rgba(7, 21, 45, 0.12)",
        textAlign: "center",
      }}
    >
      <div
        style={{
          fontSize: "0.68rem",
          fontWeight: 700,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          color: "var(--ink-muted)",
          marginBottom: 6,
        }}
      >
        {label}
      </div>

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
        <div
          style={{
            minHeight: format === "horizontal" ? 72 : 160,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "0.8rem",
            color: "var(--ink-muted)",
          }}
        >
          Google AdSense Slot ({slotId}) — Set NEXT_PUBLIC_ADSENSE_CLIENT_ID to activate
        </div>
      )}
    </aside>
  );
}
