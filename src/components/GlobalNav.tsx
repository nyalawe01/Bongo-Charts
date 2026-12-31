"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { DspIntegrationRecord } from "@/lib/dsp-registry";
import { CurvedMenu } from "@/components/ui/curved-menu";
import {
  ensureGsapRegistered,
  gsap,
  MOTION_EASE,
  prefersReducedMotion,
  useGSAP,
} from "@/lib/motion/gsap-client";

export interface GlobalNavProps {
  enabledDsps?: DspIntegrationRecord[];
  pendingMatches?: number;
  latestPublicationDate?: string;
  latestEditionStatus?: "preliminary" | "finalized";
}

export function GlobalNav(_props: GlobalNavProps) {
  const pathname = usePathname() || "/";
  const isHomeActive = pathname === "/";
  const isChartsActive = pathname.startsWith("/charts");
  const isArtistsActive = pathname.startsWith("/artists");
  const activeKey = isHomeActive
    ? "home"
    : isChartsActive
    ? "charts"
    : isArtistsActive
    ? "artists"
    : null;

  const lastScrollY = useRef(0);
  const navRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const hasMountedPill = useRef(false);
  const [pillReady, setPillReady] = useState(false);

  useEffect(() => {
    lastScrollY.current = window.scrollY;
    document.documentElement.classList.remove("nav-hidden");
    document.documentElement.classList.toggle("nav-scrolled", window.scrollY > 24);
    let ticking = false;

    const updateOnFrame = () => {
      ticking = false;
      const currentY = window.scrollY;
      const delta = currentY - lastScrollY.current;

      document.documentElement.classList.toggle("nav-scrolled", currentY > 24);

      if (currentY <= 80) {
        document.documentElement.classList.remove("nav-hidden");
      } else if (delta > 8) {
        document.documentElement.classList.add("nav-hidden");
      } else if (delta < -6) {
        document.documentElement.classList.remove("nav-hidden");
      }

      lastScrollY.current = currentY;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateOnFrame);
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.documentElement.classList.remove("nav-hidden");
      document.documentElement.classList.remove("nav-scrolled");
    };
  }, [pathname]);

  useGSAP(
    () => {
      ensureGsapRegistered();
      const navEl = navRef.current;
      const pillEl = pillRef.current;
      if (!navEl || !pillEl) return;

      const syncPill = (animate: boolean) => {
        const activeLink = navEl.querySelector<HTMLElement>(".nav-item.active");
        if (!activeLink) {
          gsap.to(pillEl, {
            opacity: 0,
            duration: animate && !prefersReducedMotion() ? 0.2 : 0,
          });
          setPillReady(false);
          return;
        }

        const targetX = activeLink.offsetLeft;
        const targetW = activeLink.offsetWidth;
        const targetH = activeLink.offsetHeight;
        const targetY = activeLink.offsetTop;

        setPillReady(true);

        if (!animate || !hasMountedPill.current || prefersReducedMotion()) {
          gsap.set(pillEl, {
            x: targetX,
            y: targetY,
            width: targetW,
            height: targetH,
            opacity: 1,
          });
          hasMountedPill.current = true;
        } else {
          gsap.to(pillEl, {
            x: targetX,
            y: targetY,
            width: targetW,
            height: targetH,
            opacity: 1,
            duration: 0.34,
            ease: MOTION_EASE.editorial,
            overwrite: "auto",
          });
        }
      };

      syncPill(true);

      const ro = new ResizeObserver(() => syncPill(false));
      ro.observe(navEl);
      return () => ro.disconnect();
    },
    { scope: navRef, dependencies: [activeKey] }
  );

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

        {/* Desktop Nav: Direct links with sliding GSAP active pill */}
        <nav
          ref={navRef}
          className={`desktop-nav${pillReady ? " has-gsap-pill" : ""}`}
          aria-label="Primary navigation"
        >
          <span ref={pillRef} className="desktop-nav-pill" aria-hidden="true" />
          <Link
            href="/"
            className={`nav-item ${isHomeActive ? "active" : ""}`}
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

