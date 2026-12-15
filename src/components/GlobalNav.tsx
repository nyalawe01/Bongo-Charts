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
}

const CATEGORY_LABELS: Record<ChartCategorySlug, string> = {
  songs: "Top 100 Songs",
  albums: "Top 50 Albums / EPs",
  artists: "Top 50 Artists",
};

export function GlobalNav({ enabledDsps }: GlobalNavProps) {
  const pathname = usePathname() || "/";
  const [chartsOpen, setChartsOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerChartsOpen, setDrawerChartsOpen] = useState(true);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setChartsOpen(false);
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setChartsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (drawerOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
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
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            )}
          </button>

          <Link href="/" className="brand-identity">
            <span className="brand-wordmark">bongo charts</span>
          </Link>
        </div>

        {/* Desktop Inline Navigation */}
        <nav className="desktop-nav" aria-label="Main navigation">
          <Link href="/" className={`nav-item ${pathname === "/" ? "active" : ""}`}>
            Home
          </Link>

          <div className="nav-dropdown-wrap" ref={dropdownRef}>
            <button
              type="button"
              className={`nav-item ${isChartsActive ? "active" : ""}`}
              onClick={() => setChartsOpen((v) => !v)}
              aria-expanded={chartsOpen}
            >
              Charts
              <span style={{ fontSize: "0.7rem", marginLeft: 4 }}>
                {chartsOpen ? "▲" : "▼"}
              </span>
            </button>

            {chartsOpen && (
              <div className="charts-mega-menu">
                <div className="mega-col">
                  <div className="mega-col-title">ALL-DSP CHARTS · ALL PLATFORMS</div>
                  <Link href="/charts/all-dsp/songs" className="mega-link">
                    All-DSP Top 100 Songs
                  </Link>
                  <Link href="/charts/all-dsp/albums" className="mega-link">
                    All-DSP Top 50 Albums / EPs
                  </Link>
                  <Link href="/charts/all-dsp/artists" className="mega-link">
                    All-DSP Top 50 Artists
                  </Link>
                </div>

                <div className="mega-col">
                  <div className="mega-col-title">INDIVIDUAL DSP CHARTS</div>
                  <div className="mega-dsp-groups">
                    {enabledDsps.map((dsp) => (
                      <div key={dsp.dsp_slug} className="mega-dsp-group">
                        <div className="mega-dsp-head">
                          <DspLogo slug={dsp.dsp_slug} size={16} />
                          <span>{dsp.name}</span>
                        </div>
                        <div className="mega-dsp-links">
                          {dsp.supported_categories.map((cat) => (
                            <Link
                              key={`${dsp.dsp_slug}-${cat}`}
                              href={`/charts/dsp/${dsp.route_slug}/${cat}`}
                              className="mega-sublink"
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
            href="/methodology"
            className={`nav-item ${pathname === "/methodology" ? "active" : ""}`}
          >
            Methodology
          </Link>

          <Link
            href="/about"
            className={`nav-item ${pathname === "/about" ? "active" : ""}`}
          >
            About
          </Link>
        </nav>

        <div className="nav-right">
          <Link href="/charts/all-dsp/songs" className="all-charts-cta">
            ALL CHARTS
          </Link>
        </div>
      </div>

      {/* Billboard-style Hamburger Drawer */}
      {drawerOpen && (
        <div className="drawer-overlay" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="drawer-panel">
            <div className="drawer-section">
              <button
                type="button"
                className={`drawer-accordion-btn ${drawerChartsOpen ? "open" : ""}`}
                onClick={() => setDrawerChartsOpen((v) => !v)}
                aria-expanded={drawerChartsOpen}
              >
                <span>CHARTS</span>
                <span className="drawer-plus">{drawerChartsOpen ? "−" : "+"}</span>
              </button>

              {drawerChartsOpen && (
                <div className="drawer-sublist">
                  <div className="drawer-subhead">All-DSP Flagship Charts</div>
                  <Link href="/charts/all-dsp/songs" className="drawer-sublink">
                    All-DSP Top 100 Songs
                  </Link>
                  <Link href="/charts/all-dsp/albums" className="drawer-sublink">
                    All-DSP Top 50 Albums / EPs
                  </Link>
                  <Link href="/charts/all-dsp/artists" className="drawer-sublink">
                    All-DSP Top 50 Artists
                  </Link>

                  {enabledDsps.map((dsp) => (
                    <div key={dsp.dsp_slug}>
                      <div className="drawer-subhead" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <DspLogo slug={dsp.dsp_slug} size={15} />
                        <span>{dsp.name} Tanzania</span>
                      </div>
                      {dsp.supported_categories.map((cat) => (
                        <Link
                          key={`m-${dsp.dsp_slug}-${cat}`}
                          href={`/charts/dsp/${dsp.route_slug}/${cat}`}
                          className="drawer-sublink"
                        >
                          {dsp.name} {CATEGORY_LABELS[cat]}
                        </Link>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Link href="/" className="drawer-row-link">
              <span>HOME</span>
              <span className="drawer-plus">→</span>
            </Link>

            <Link href="/methodology" className="drawer-row-link">
              <span>METHODOLOGY</span>
              <span className="drawer-plus">→</span>
            </Link>

            <Link href="/about" className="drawer-row-link">
              <span>ABOUT</span>
              <span className="drawer-plus">→</span>
            </Link>

            <Link href="/admin" className="drawer-row-link drawer-curator-link">
              <span>CURATOR STUDIO</span>
              <span className="drawer-plus">→</span>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
