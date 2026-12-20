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
            className={`hamburger-btn oc-mobile-burger ${drawerOpen ? "is-open" : ""}`}
            aria-label={drawerOpen ? "Close main navigation" : "Open main navigation"}
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen((v) => !v)}
          >
            <span className="oc-burger-bar oc-burger-top" />
            <span className="oc-burger-bar oc-burger-mid" />
            <span className="oc-burger-bar oc-burger-bot" />
          </button>

          <Link
            href="/"
            className="brand-identity"
            aria-label="Bongo Charts Home"
            onClick={() => setDrawerOpen(false)}
          >
            <img
              src="/images/bongo-charts-logo.png"
              alt="Bongo Charts"
              style={{ height: 64, width: "auto", objectFit: "contain", display: "block" }}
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

      {/* Official Charts-Style Full-Screen Mobile Menu */}
      {drawerOpen && (
        <div
          className="oc-mobile-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Main navigation"
        >
          <nav className="oc-mobile-menu-nav">
            <ol className="oc-mobile-menu-list">
              <li>
                <Link
                  href="/"
                  onClick={() => setDrawerOpen(false)}
                  className={`oc-mobile-menu-link ${pathname === "/" ? "active" : ""}`}
                >
                  Home
                </Link>
              </li>
              <li>
                <Link
                  href="/charts"
                  onClick={() => setDrawerOpen(false)}
                  className={`oc-mobile-menu-link ${pathname === "/charts" ? "active" : ""}`}
                >
                  Charts
                </Link>
              </li>
              <li>
                <Link
                  href="/charts/all-dsp/songs?period=weekly&scope=tanzanian"
                  onClick={() => setDrawerOpen(false)}
                  className="oc-mobile-menu-link"
                >
                  Top 50 Songs
                </Link>
              </li>
              <li>
                <Link
                  href="/charts/all-dsp/albums?period=weekly&scope=tanzanian"
                  onClick={() => setDrawerOpen(false)}
                  className="oc-mobile-menu-link"
                >
                  Top 50 Albums
                </Link>
              </li>
              <li>
                <Link
                  href="/charts/all-dsp/artists?period=weekly&scope=tanzanian"
                  onClick={() => setDrawerOpen(false)}
                  className="oc-mobile-menu-link"
                >
                  Top 25 Artists
                </Link>
              </li>
              <li>
                <Link
                  href="/charts/all-time/all-dsp/songs"
                  onClick={() => setDrawerOpen(false)}
                  className="oc-mobile-menu-link"
                >
                  All-Time Charts
                </Link>
              </li>
            </ol>
          </nav>
        </div>
      )}
    </header>
  );
}
