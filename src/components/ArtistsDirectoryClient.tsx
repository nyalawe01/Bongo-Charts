"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import type { ArtistDirectoryItem } from "@/lib/artist-profiles";
import {
  ensureGsapRegistered,
  Flip,
  gsap,
  MOTION_EASE,
  prefersReducedMotion,
  scheduleScrollTriggerRefresh,
  ScrollTrigger,
  useGSAP,
} from "@/lib/motion/gsap-client";

type FilterKey =
  | "all"
  | "charting"
  | "bongo-flava"
  | "gospel"
  | "singeli"
  | "hip-hop"
  | "taarab";

const FILTER_TABS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "All Artists" },
  { key: "charting", label: "Charting Now" },
  { key: "bongo-flava", label: "Bongo Flava" },
  { key: "gospel", label: "Gospel" },
  { key: "singeli", label: "Singeli" },
  { key: "hip-hop", label: "Hip-Hop / Rap" },
  { key: "taarab", label: "Taarab" },
];

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function matchesGenreFilter(artist: ArtistDirectoryItem, filter: FilterKey): boolean {
  if (filter === "all") return true;
  if (filter === "charting") {
    return (
      artist.flagshipRank != null ||
      artist.youtubeRank != null ||
      artist.spotifyRank != null ||
      artist.audiomackRank != null ||
      artist.appleMusicRank != null ||
      artist.shazamRank != null ||
      artist.activeChartingCount > 0
    );
  }
  const blob = artist.genres.join(" ").toLowerCase();
  if (filter === "bongo-flava") return blob.includes("bongo") || blob.includes("afro") || artist.genres.length === 0;
  if (filter === "gospel") return blob.includes("gospel") || blob.includes("worship") || blob.includes("choir");
  if (filter === "singeli") return blob.includes("singeli");
  if (filter === "hip-hop") return blob.includes("hip") || blob.includes("rap") || blob.includes("trap");
  if (filter === "taarab") return blob.includes("taarab");
  return true;
}

export function ArtistsDirectoryClient({
  artists,
}: {
  artists: ArtistDirectoryItem[];
}) {
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<FilterKey>("all");
  const pageRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const flipStateRef = useRef<ReturnType<typeof Flip.getState> | null>(null);
  const hasHydratedGrid = useRef(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = artists.filter((a) => {
      if (!matchesGenreFilter(a, filter)) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.primaryGenre.toLowerCase().includes(q) ||
        a.genres.some((g) => g.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      const aHas = a.flagshipRank != null;
      const bHas = b.flagshipRank != null;
      if (aHas !== bHas) return aHas ? -1 : 1;
      if (aHas && bHas && a.flagshipRank !== b.flagshipRank) return a.flagshipRank! - b.flagshipRank!;
      if (b.combinedTrackedReach !== a.combinedTrackedReach) {
        return b.combinedTrackedReach - a.combinedTrackedReach;
      }
      return ((b.spotifyMonthlyListeners ?? -1) - (a.spotifyMonthlyListeners ?? -1)) || a.name.localeCompare(b.name);
    });
  }, [artists, query, filter]);

  const handleFilterChange = (nextFilter: FilterKey) => {
    if (nextFilter === filter) return;
    if (
      typeof window !== "undefined" &&
      !prefersReducedMotion() &&
      gridRef.current &&
      filtered.length <= 36
    ) {
      ensureGsapRegistered();
      flipStateRef.current = Flip.getState(
        gridRef.current.querySelectorAll(".ap-avatar-card")
      );
    } else {
      flipStateRef.current = null;
    }
    setFilter(nextFilter);
  };

  // Initial Hero & CTA Reveal
  useGSAP(
    () => {
      ensureGsapRegistered();
      const root = pageRef.current;
      if (!root || prefersReducedMotion()) return;

      const heroItems = root.querySelectorAll(
        ".ap-eyebrow, .ap-dir-title, .ap-dir-subtitle, .ap-controls-bar"
      );
      if (heroItems.length > 0) {
        gsap.fromTo(
          heroItems,
          { y: 18, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.52,
            stagger: 0.06,
            ease: MOTION_EASE.editorial,
            clearProps: "transform,opacity",
          }
        );
      }

      const cta = root.querySelector(".ap-submit-cta");
      if (cta) {
        gsap.fromTo(
          cta,
          { y: 18, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.52,
            ease: MOTION_EASE.editorial,
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: cta,
              start: "top 90%",
              once: true,
            },
          }
        );
      }
    },
    { scope: pageRef }
  );

  // C1. Batched Circular Avatar Grid Reveal & Filter/Search Reflow
  useGSAP(
    () => {
      ensureGsapRegistered();
      const gridEl = gridRef.current;
      if (!gridEl) return;

      const cards = Array.from(gridEl.querySelectorAll<HTMLElement>(".ap-avatar-card"));
      if (cards.length === 0) return;

      if (prefersReducedMotion()) {
        gsap.set(cards, { clearProps: "all" });
        return;
      }

      if (!hasHydratedGrid.current) {
        hasHydratedGrid.current = true;
        gsap.set(cards, { opacity: 0, y: 18, scale: 0.94 });
        const triggers = ScrollTrigger.batch(cards, {
          start: "top 93%",
          interval: 0.06,
          batchMax: 12,
          once: true,
          onEnter: (batch) => {
            gsap.to(batch, {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.46,
              stagger: 0.028,
              ease: MOTION_EASE.editorial,
              overwrite: "auto",
              clearProps: "transform,opacity",
            });
          },
        });
        return () => triggers.forEach((t) => t.kill());
      }

      // Subsequent filter/search updates
      if (countRef.current) {
        gsap.fromTo(
          countRef.current,
          { opacity: 0.35, y: -3 },
          { opacity: 1, y: 0, duration: 0.24, ease: MOTION_EASE.crisp, clearProps: "transform,opacity" }
        );
      }

      if (flipStateRef.current && cards.length <= 36) {
        const state = flipStateRef.current;
        flipStateRef.current = null;
        Flip.from(state, {
          duration: 0.38,
          ease: MOTION_EASE.editorial,
          stagger: 0.015,
          scale: false,
          onEnter: (els) =>
            gsap.fromTo(
              els,
              { opacity: 0, scale: 0.9 },
              { opacity: 1, scale: 1, duration: 0.32, ease: MOTION_EASE.editorial }
            ),
          onComplete: () => {
            gsap.set(cards, { clearProps: "transform,opacity" });
            scheduleScrollTriggerRefresh(60);
          },
        });
      } else {
        flipStateRef.current = null;
        const visibleSubset = cards.slice(0, 24);
        const restSubset = cards.slice(24);
        if (restSubset.length > 0) {
          gsap.set(restSubset, { clearProps: "transform,opacity" });
        }
        gsap.fromTo(
          visibleSubset,
          { opacity: 0, y: 12, scale: 0.95 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.32,
            stagger: 0.018,
            ease: MOTION_EASE.crisp,
            overwrite: "auto",
            clearProps: "transform,opacity",
            onComplete: () => scheduleScrollTriggerRefresh(60),
          }
        );
      }
    },
    { scope: pageRef, dependencies: [filter, query] }
  );

  return (
    <div ref={pageRef} className="ap-page">
      <section className="ap-dir-hero">
        <div className="ap-dir-hero-top">
          <div>
            <p className="ap-eyebrow">Official Artist Registry · Tanzania</p>
            <h1 className="ap-dir-title">
              <span>TANZANIAN </span>
              <span className="ap-accent">ARTISTS</span>
            </h1>
            <p className="ap-dir-subtitle">
              Verified recording artist profiles tracking live rankings, YouTube views, Spotify monthly
              listeners, Audiomack plays, and top catalog releases across every monitored DSP.
            </p>
          </div>
        </div>
      </section>

      <div className="ap-controls-bar" aria-label="Search and filter artists">
        <div className={`ap-search-wrap${searchOpen ? " is-open" : ""}`}>
          <button
            type="button"
            className="ap-search-toggle"
            aria-label={searchOpen ? "Search artists" : "Open artist search"}
            aria-expanded={searchOpen}
            onClick={() => {
              if (!searchOpen) {
                setSearchOpen(true);
                requestAnimationFrame(() => inputRef.current?.focus());
              } else {
                inputRef.current?.focus();
              }
            }}
          >
            <Search size={18} aria-hidden="true" />
          </button>
          <input
            ref={inputRef}
            type="text"
            className="ap-search-input"
            placeholder="Search Tanzanian artist or genre..."
            value={query}
            tabIndex={searchOpen ? 0 : -1}
            onChange={(e) => setQuery(e.target.value)}
            onBlur={() => {
              if (!query.trim()) setSearchOpen(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setQuery("");
                setSearchOpen(false);
                inputRef.current?.blur();
              }
            }}
            aria-label="Search Tanzanian artists"
          />
          {searchOpen && (
            <button
              type="button"
              className="ap-search-close"
              aria-label="Close search"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setQuery("");
                setSearchOpen(false);
              }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="ap-filter-row" role="tablist" aria-label="Filter artists by category">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={filter === tab.key}
              className={`ap-filter-tab ${filter === tab.key ? "active" : ""}`}
              onClick={() => handleFilterChange(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span ref={countRef} className="ap-result-count">
          {filtered.length} artist{filtered.length === 1 ? "" : "s"}
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="ap-empty">
          <p>No verified Tanzanian artists match your search.</p>
          <button
            type="button"
            className="btn-secondary ap-reset-btn"
            onClick={() => {
              setQuery("");
              setFilter("all");
            }}
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div ref={gridRef} className="ap-avatar-grid">
          {filtered.map((artist) => (
            <Link
              key={artist.id}
              href={`/artists/${artist.slug}`}
              className="ap-avatar-card"
              data-flip-id={`artist-${artist.id}`}
            >
              <div className="ap-avatar-circle">
                {artist.artworkUrl ? (
                  <img
                    src={artist.artworkUrl}
                    alt={artist.name}
                    className="ap-avatar-img"
                    loading="lazy"
                  />
                ) : (
                  <div className="ap-avatar-fallback">{getInitials(artist.name)}</div>
                )}
              </div>
              <h2 className="ap-avatar-name">{artist.name}</h2>
            </Link>
          ))}
        </div>
      )}

      <section className="ap-submit-cta">
        <div>
          <h3>Are you a Tanzanian artist not listed yet?</h3>
          <p>Submit your official DSP links to be verified and tracked on Bongo Charts.</p>
        </div>
        <Link href="/submit" className="btn-primary ap-cta-btn">
          Submit Artist Profile →
        </Link>
      </section>
    </div>
  );
}
