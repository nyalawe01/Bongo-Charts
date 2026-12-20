"use client";

import React from "react";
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

        {/* Mobile Curved Hamburger Menu */}
        <CurvedMenu />
      </div>
    </header>
  );
}

