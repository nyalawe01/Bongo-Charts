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

interface NavGroup {
  key: string;
  label: string;
  dspSlug?: string;
  links: Array<{ label: string; href: string }>;
}

export function GlobalNav({ enabledDsps }: GlobalNavProps) {
  const pathname = usePathname() || "/";
  const [openDesktopKey, setOpenDesktopKey] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openDrawerKey, setOpenDrawerKey] = useState<string | null>("overall");
  const navRef = useRef<HTMLElement | null>(null);

  const navGroups: NavGroup[] = [
    {
      key: "overall",
      label: "Bongo Charts",
      links: [
        { label: "Bongo Top 50 Songs (Daily)", href: "/charts/all-dsp/songs?period=daily" },
        { label: "Bongo Top 50 Songs (Weekly)", href: "/charts/all-dsp/songs?period=weekly" },
        { label: "Bongo Top 50 Albums / EPs (Weekly)", href: "/charts/all-dsp/albums?period=weekly" },
        { label: "Bongo Top 25 Artists (Weekly)", href: "/charts/all-dsp/artists?period=weekly" },
        { label: "Most Streamed Songs (All-Time)", href: "/charts/all-time/all-dsp/songs" },
        { label: "Most Streamed Albums (All-Time)", href: "/charts/all-time/all-dsp/albums" },
        { label: "Most Streamed Artists (All-Time)", href: "/charts/all-time/all-dsp/artists" },
      ],
    },
    ...enabledDsps.map((dsp) => ({
      key: dsp.dsp_slug,
      label: dsp.name,
      dspSlug: dsp.dsp_slug,
      links:
        dsp.dsp_slug === "youtube"
          ? [
              { label: "Top 50 Songs (Weekly)", href: "/charts/youtube/songs" },
              { label: "Top 25 Artists (Weekly)", href: "/charts/youtube/artists" },
              { label: "Top 50 Music Videos (Daily)", href: "/charts/youtube/videos-daily" },
              { label: "Top 50 Music Videos (Weekly)", href: "/charts/youtube/videos-weekly" },
              { label: "Most Viewed Songs (All-Time)", href: "/charts/all-time/youtube/songs" },
              { label: "Most Viewed Artists (All-Time)", href: "/charts/all-time/youtube/artists" },
            ]
          : dsp.dsp_slug === "apple_music"
          ? [
              { label: "Top 50 Songs (Daily)", href: "/charts/dsp/apple-music/songs?period=daily" },
              { label: "Top 50 Songs (Weekly)", href: "/charts/dsp/apple-music/songs?period=weekly" },
              { label: "Top 25 Albums / EPs (Daily)", href: "/charts/dsp/apple-music/albums?period=daily" },
              { label: "Top 25 Albums / EPs (Weekly)", href: "/charts/dsp/apple-music/albums?period=weekly" },
              { label: "Top 25 Artists (Weekly)", href: "/charts/dsp/apple-music/artists?period=weekly" },
            ]
          : dsp.dsp_slug === "audiomack"
          ? [
              { label: "Top 50 Songs (Weekly)", href: "/charts/dsp/audiomack/songs?period=weekly" },
              { label: "Top 25 Artists (Weekly)", href: "/charts/dsp/audiomack/artists?period=weekly" },
              { label: "Most Streamed Songs (All-Time)", href: "/charts/all-time/audiomack/songs" },
              { label: "Most Streamed Albums (All-Time)", href: "/charts/all-time/audiomack/albums" },
              { label: "Most Streamed Artists (All-Time)", href: "/charts/all-time/audiomack/artists" },
            ]
          : dsp.supported_categories.map((cat) => ({
              label: CATEGORY_LABELS[cat],
              href: `/charts/dsp/${dsp.route_slug}/${cat}`,
            })),
    })),
  ];

  useEffect(() => {
    setOpenDesktopKey(null);
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDesktopKey(null);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    document.body.style.overflow = drawerOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [drawerOpen]);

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

          <Link href="/" className="brand-identity" aria-label="Bongo Charts Home">
            <img
              src="/images/bongo-charts-logo.png"
              alt="Bongo Charts"
              style={{ height: 46, width: "auto", objectFit: "contain", display: "block" }}
            />
          </Link>
        </div>

        {/* Desktop Nav: Overall + Each Verified DSP with animated + -> x dropdown */}
        <nav className="desktop-nav" aria-label="Chart platforms" ref={navRef}>
          {navGroups.map((group) => {
            const isOpen = openDesktopKey === group.key;
            const isActive = group.links.some((l) => pathname === l.href);

            return (
              <div key={group.key} className="nav-dropdown-wrap">
                <button
                  type="button"
                  className={`nav-item ${isActive || isOpen ? "active" : ""}`}
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpenDesktopKey((prev) => (prev === group.key ? null : group.key))
                  }
                >
                  {group.dspSlug && (
                    <span style={{ marginRight: 6, display: "inline-flex" }}>
                      <DspLogo slug={group.dspSlug} size={15} />
                    </span>
                  )}
                  <span>{group.label}</span>
                  <span
                    className={`nav-plus-icon ${isOpen ? "rotated" : ""}`}
                    aria-hidden="true"
                  >
                    +
                  </span>
                </button>

                {isOpen && (
                  <div className="nav-simple-dropdown">
                    {group.links.map((link) => (
                      <Link
                        key={link.href}
                        href={link.href}
                        onClick={() => setOpenDesktopKey(null)}
                        className={`mega-link ${pathname === link.href ? "active" : ""}`}
                      >
                        {link.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

      </div>

      {/* Mobile & Quick-Access Hamburger Drawer with animated + -> x per DSP */}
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
            {navGroups.map((group) => {
              const isOpen = openDrawerKey === group.key;
              return (
                <div key={group.key} className="drawer-section">
                  <button
                    type="button"
                    className={`drawer-accordion-btn ${isOpen ? "open" : ""}`}
                    aria-expanded={isOpen}
                    onClick={() =>
                      setOpenDrawerKey((prev) => (prev === group.key ? null : group.key))
                    }
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                      {group.dspSlug && <DspLogo slug={group.dspSlug} size={18} />}
                      <span>{group.label.toUpperCase()}</span>
                    </span>
                    <span
                      className={`drawer-plus-anim ${isOpen ? "rotated" : ""}`}
                      aria-hidden="true"
                    >
                      +
                    </span>
                  </button>

                  {isOpen && (
                    <div className="drawer-sublist">
                      {group.links.map((link) => (
                        <Link
                          key={link.href}
                          href={link.href}
                          onClick={() => setDrawerOpen(false)}
                          className="drawer-sublink"
                        >
                          {link.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            <Link href="/" onClick={() => setDrawerOpen(false)} className="drawer-row-link">
              <span>HOME</span>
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
