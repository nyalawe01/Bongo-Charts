"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DspLogo } from "./DspIcons";
import type { ChartCategorySlug, DspIntegrationRecord } from "@/lib/dsp-registry";

export interface GlobalNavProps {
  enabledDsps: DspIntegrationRecord[];
  pendingMatches?: number;
  latestPublicationDate?: string;
  latestEditionStatus?: "preliminary" | "finalized";
  onSyncClick?: () => void;
  isSyncing?: boolean;
}

const CATEGORY_LABELS: Record<ChartCategorySlug, string> = {
  songs: "Top 100 Songs",
  albums: "Top 50 Albums / EPs",
  artists: "Top 50 Artists",
};

export function GlobalNav({
  enabledDsps,
  pendingMatches = 0,
  latestPublicationDate,
  latestEditionStatus = "preliminary",
  onSyncClick,
  isSyncing = false,
}: GlobalNavProps) {
  const pathname = usePathname() || "/";
  const [chartsOpen, setChartsOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const current = document.documentElement.getAttribute("data-theme");
    if (current === "dark" || current === "light") {
      setTheme(current);
    }
  }, []);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setChartsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("bongo-charts-theme", next);
    } catch {
      // ignore storage error
    }
  };

  const isChartsRoute = pathname.startsWith("/charts");

  return (
    <header className="site-header">
      {/* Publication Issue Topbar */}
      <div className="topbar-strip">
        <div className="topbar-inner">
          <div className="topbar-meta">
            <span className="topbar-dot" />
            <span>BONGO CHARTS TANZANIA · OFFICIAL MUSIC PUBLICATION</span>
            {latestPublicationDate && (
              <span>
                · EDITION {latestPublicationDate} ({latestEditionStatus.toUpperCase()})
              </span>
            )}
          </div>

          <div className="topbar-actions">
            <Link href="/admin" id="nav-curator-admin" className="topbar-link">
              Curator &amp; Registry Studio
              {pendingMatches > 0 && <span className="queue-count">{pendingMatches}</span>}
            </Link>
            {onSyncClick && (
              <button
                type="button"
                id="btn-trigger-dsp-sync"
                className="theme-toggle-btn"
                style={{ padding: "3px 9px", fontSize: "0.68rem" }}
                disabled={isSyncing}
                onClick={onSyncClick}
              >
                {isSyncing ? "Syncing DSPs..." : "Sync Live DSPs"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Navigation Bar */}
      <div className="nav-main-inner">
        <Link href="/" id="brand-home-link" className="brand-identity">
          <span className="brand-emblem">BC</span>
          <span>
            <span className="brand-wordmark">Bongo Charts</span>
            <span className="brand-tag">Tanzania Music Charts</span>
          </span>
        </Link>

        <nav className="primary-nav" aria-label="Main Navigation">
          <Link
            href="/"
            id="nav-home"
            className={`primary-nav-link ${pathname === "/" ? "active" : ""}`}
          >
            Home
          </Link>

          <div className="primary-nav-item" ref={dropdownRef}>
            <button
              type="button"
              id="nav-charts-trigger"
              aria-expanded={chartsOpen}
              className={`primary-nav-link ${isChartsRoute ? "active" : ""}`}
              onClick={() => setChartsOpen((o) => !o)}
            >
              Charts ▾
            </button>

            {chartsOpen && (
              <div className="charts-dropdown" role="menu" aria-label="Charts Navigation">
                {/* Section A: ALL-DSP CHARTS */}
                <div>
                  <div className="dropdown-col-title">
                    <span>A. All-DSP Charts</span>
                    <span className="flagship-badge">ALL PLATFORMS</span>
                  </div>
                  <div className="dropdown-list">
                    <Link
                      href="/charts/all-dsp/songs"
                      id="menu-all-dsp-songs"
                      className="dropdown-chart-link"
                      onClick={() => setChartsOpen(false)}
                    >
                      <span>All-DSP Top 100 Songs</span>
                      <span>→</span>
                    </Link>
                    <Link
                      href="/charts/all-dsp/albums"
                      id="menu-all-dsp-albums"
                      className="dropdown-chart-link"
                      onClick={() => setChartsOpen(false)}
                    >
                      <span>All-DSP Top 50 Albums / EPs</span>
                      <span>→</span>
                    </Link>
                    <Link
                      href="/charts/all-dsp/artists"
                      id="menu-all-dsp-artists"
                      className="dropdown-chart-link"
                      onClick={() => setChartsOpen(false)}
                    >
                      <span>All-DSP Top 50 Artists</span>
                      <span>→</span>
                    </Link>
                  </div>
                </div>

                {/* Section B: INDIVIDUAL DSP CHARTS (Verified DSPs Only) */}
                <div>
                  <div className="dropdown-col-title">
                    <span>B. Individual DSP Charts</span>
                    <span>{enabledDsps.length} Verified</span>
                  </div>
                  <div>
                    {enabledDsps.map((dsp) => (
                      <div key={dsp.dsp_slug} className="dropdown-dsp-group">
                        <div className="dropdown-dsp-header">
                          <DspLogo slug={dsp.dsp_slug} size={16} />
                          <span>{dsp.name} Tanzania</span>
                        </div>
                        <div className="dropdown-dsp-cats">
                          {dsp.supported_categories.map((cat) => (
                            <Link
                              key={`${dsp.route_slug}-${cat}`}
                              href={`/charts/dsp/${dsp.route_slug}/${cat}`}
                              className="dropdown-cat-chip"
                              onClick={() => setChartsOpen(false)}
                            >
                              {CATEGORY_LABELS[cat]}
                            </Link>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <Link
            href="/artists"
            id="nav-artists"
            className={`primary-nav-link ${pathname.startsWith("/artists") ? "active" : ""}`}
          >
            Artists
          </Link>

          <Link
            href="/albums"
            id="nav-albums"
            className={`primary-nav-link ${pathname.startsWith("/albums") ? "active" : ""}`}
          >
            Albums
          </Link>

          <Link
            href="/about"
            id="nav-about"
            className={`primary-nav-link ${pathname.startsWith("/about") ? "active" : ""}`}
          >
            About
          </Link>

          <Link
            href="/methodology"
            id="nav-methodology"
            className={`primary-nav-link ${pathname.startsWith("/methodology") ? "active" : ""}`}
          >
            Methodology
          </Link>
        </nav>

        <div className="nav-utilities">
          <button
            type="button"
            id="btn-theme-toggle"
            className="theme-toggle-btn"
            onClick={toggleTheme}
            aria-label="Toggle Light or Dark Theme"
          >
            {theme === "light" ? "☾ Dark" : "☀ Light"}
          </button>
        </div>
      </div>

      {/* Persistent Charts Quick-Bar on Chart Routes */}
      {isChartsRoute && (
        <div className="charts-subbar">
          <div className="charts-subbar-inner">
            <div className="subbar-section">
              <span className="all-platforms-pill">ALL PLATFORMS</span>
              <Link
                href="/charts/all-dsp/songs"
                className={`subbar-link ${pathname === "/charts/all-dsp/songs" ? "active" : ""}`}
              >
                Top 100 Songs
              </Link>
              <Link
                href="/charts/all-dsp/albums"
                className={`subbar-link ${pathname === "/charts/all-dsp/albums" ? "active" : ""}`}
              >
                Top 50 Albums / EPs
              </Link>
              <Link
                href="/charts/all-dsp/artists"
                className={`subbar-link ${pathname === "/charts/all-dsp/artists" ? "active" : ""}`}
              >
                Top 50 Artists
              </Link>
            </div>

            <div className="subbar-section">
              <span className="subbar-kicker">Verified DSPs:</span>
              {enabledDsps.map((dsp) => {
                const defaultCat = dsp.supported_categories[0] || "songs";
                const isActive = pathname.startsWith(`/charts/dsp/${dsp.route_slug}`);
                return (
                  <Link
                    key={dsp.route_slug}
                    href={`/charts/dsp/${dsp.route_slug}/${defaultCat}`}
                    className={`subbar-link ${isActive ? "active" : ""}`}
                  >
                    <DspLogo slug={dsp.dsp_slug} size={14} />
                    {dsp.name}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
