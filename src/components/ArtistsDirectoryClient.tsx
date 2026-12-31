"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import type { ArtistDirectoryItem } from "@/lib/artist-profiles";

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

  return (
    <div className="ap-page">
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
              onClick={() => setFilter(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="ap-result-count">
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
        <div className="ap-avatar-grid">
          {filtered.map((artist) => (
            <Link
              key={artist.id}
              href={`/artists/${artist.slug}`}
              className="ap-avatar-card"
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
