"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { DspIntegrationRecord } from "@/lib/dsp-registry";
import { CurvedMenu } from "@/components/ui/curved-menu";

export interface GlobalNavProps {
  enabledDsps?: DspIntegrationRecord[];
  pendingMatches?: number;
  latestPublicationDate?: string;
  latestEditionStatus?: "preliminary" | "finalized";
}

export function GlobalNav(_props: GlobalNavProps) {
  const pathname = usePathname() || "/";
  const isChartsActive = pathname.startsWith("/charts");
  const isArtistsActive = pathname.startsWith("/artists");
  const lastScrollY = useRef(0);

  useEffect(() => {
    lastScrollY.current = window.scrollY;
    document.documentElement.classList.remove("nav-hidden");

    const onScroll = () => {
      const currentY = window.scrollY;
      const delta = currentY - lastScrollY.current;

      if (currentY <= 80) {
        document.documentElement.classList.remove("nav-hidden");
      } else if (delta > 8) {
        document.documentElement.classList.add("nav-hidden");
      } else if (delta < -6) {
        document.documentElement.classList.remove("nav-hidden");
      }

      lastScrollY.current = currentY;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.documentElement.classList.remove("nav-hidden");
    };
  }, [pathname]);

  return (
    <header className="site-header">
      <div className="nav-bar">
        <div className="nav-left">
          <Link
            href="/"
            className="brand-identity"
            aria-label="Bongo Charts Home"
          >
            <img
              src="/images/bongo-charts-logo-white.png"
              alt="Bongo Charts"
              width={95}
              height={64}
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
          <Link
            href="/artists"
            className={`nav-item ${isArtistsActive ? "active" : ""}`}
          >
            ARTISTS
          </Link>
        </nav>

        {/* Mobile Curved Hamburger Menu */}
        <CurvedMenu />
      </div>
    </header>
  );
}

