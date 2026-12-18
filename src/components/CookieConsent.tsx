"use client";

import React, { useEffect, useState } from "react";

const STORAGE_KEY = "bongo_cookie_consent";

export function CookieConsent() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }
  }, []);

  function saveChoice(choice: "all" | "essential") {
    try {
      window.localStorage.setItem(STORAGE_KEY, choice);
      document.cookie = `${STORAGE_KEY}=${choice}; max-age=31536000; path=/; SameSite=Lax`;
    } catch {
      // Ignore storage errors
    }
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div
      className="cookie-banner"
      role="dialog"
      aria-live="polite"
      aria-label="Cookie preferences"
    >
      <div className="cookie-banner-inner">
        <div className="cookie-banner-text">
          <strong>Cookies &amp; Privacy</strong> — Bongo Charts uses essential cookies to keep the
          site running smoothly and optional cookies for analytics and relevant advertising.
        </div>
        <div className="cookie-banner-actions">
          <button
            type="button"
            className="btn-secondary cookie-btn"
            onClick={() => saveChoice("essential")}
          >
            Essential Only
          </button>
          <button
            type="button"
            className="btn-primary cookie-btn"
            onClick={() => saveChoice("all")}
          >
            Accept All
          </button>
        </div>
      </div>
    </div>
  );
}
