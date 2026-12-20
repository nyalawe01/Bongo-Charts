"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { DspIntegrationRecord } from "@/lib/dsp-registry";

export interface GlobalNavProps {
  enabledDsps?: DspIntegrationRecord[];
  pendingMatches?: number;
  latestPublicationDate?: string;
  latestEditionStatus?: "preliminary" | "finalized";
}

export function GlobalNav(_props: GlobalNavProps) {
  const pathname = usePathname() || "/";
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = drawerOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [drawerOpen]);

  const isChartsActive = pathname.startsWith("/charts");

  return (
    <header className="site-header">
      <div className="nav-bar">
        <div className="nav-left">
          <button
            type="button"
            className="hamburger-btn"
            aria-label={drawerOpen ? "Close menu" : "Open menu"}
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen((v) => !v)}
          >
            {drawerOpen ? (
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            ) : (
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              >
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            )}
          </button>

          <Link href="/" className="brand-identity" aria-label="Bongo Charts Home">
            <img
              src="/images/bongo-charts-logo.png"
              alt="Bongo Charts"
              style={{ height: 46, width: "auto", objectFit: "contain", display: "block" }}
            />
          </Link>
        </div>

        {/* Desktop Nav: Direct links (no dropdowns) */}
        <nav className="desktop-nav" aria-label="Primary navigation">
          <Link
            href="/"
            className={`nav-item ${pathname === "/" ? "active" : ""}`}
          >
            HOME
          </Link>
          <Link
            href="/charts"
            className={`nav-item ${isChartsActive ? "active" : ""}`}
          >
            CHARTS
          </Link>
        </nav>
      </div>

      {/* Mobile Hamburger Drawer */}
      {drawerOpen && (
        <div
          className="drawer-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="drawer-panel">
            <Link
              href="/"
              onClick={() => setDrawerOpen(false)}
              className={`drawer-row-link ${pathname === "/" ? "active" : ""}`}
            >
              <span>HOME</span>
              <span className="drawer-plus">→</span>
            </Link>

            <Link
              href="/charts"
              onClick={() => setDrawerOpen(false)}
              className={`drawer-row-link ${isChartsActive ? "active" : ""}`}
            >
              <span>CHARTS</span>
              <span className="drawer-plus">→</span>
            </Link>

            <Link
              href="/admin"
              onClick={() => setDrawerOpen(false)}
              className="drawer-row-link drawer-curator-link"
            >
              <span>CURATOR STUDIO</span>
              <span className="drawer-plus">→</span>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
