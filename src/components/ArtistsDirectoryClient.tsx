"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Search, ArrowUpRight, Disc3, Music2, CheckCircle2 } from "lucide-react";
import type { ArtistDirectoryItem } from "@/lib/artist-profiles";

type FilterKey =
  | "all"
  | "charting"
  | "bongo-flava"
  | "gospel"
  | "singeli"
  | "hip-hop"
  | "taarab";

type SortKey =
  | "trending"
  | "reach"
  | "youtube"
  | "spotify_ml"
  | "audiomack"
  | "alpha";

const FILTER_TABS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "All Artists" },
  { key: "charting", label: "Charting Now" },
  { key: "bongo-flava", label: "Bongo Flava" },
  { key: "gospel", label: "Gospel" },
  { key: "singeli", label: "Singeli" },
  { key: "hip-hop", label: "Hip-Hop / Rap" },
  { key: "taarab", label: "Taarab" },
];

function formatCompact(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n) || n <= 0) return "—";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.round(n).toLocaleString("en-US");
}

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
  const [filter, setFilter] = useState<FilterKey>("all");
  const [sort, setSort] = useState<SortKey>("trending");

  const stats = useMemo(() => {
    const chartingNow = artists.filter((a) => a.flagshipRank != null).length;
    const totalYtViews = artists.reduce((sum, a) => sum + (a.youtubeTotalViews ?? 0), 0);
    const totalSpListeners = artists.reduce((sum, a) => sum + (a.spotifyMonthlyListeners ?? 0), 0);
    return { total: artists.length, chartingNow, totalYtViews, totalSpListeners };
  }, [artists]);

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
      if (sort === "alpha") return a.name.localeCompare(b.name);
      if (sort === "reach") {
        return (b.combinedTrackedReach - a.combinedTrackedReach) || a.name.localeCompare(b.name);
      }
      if (sort === "youtube") {
        return ((b.youtubeTotalViews ?? -1) - (a.youtubeTotalViews ?? -1)) || a.name.localeCompare(b.name);
      }
      if (sort === "spotify_ml") {
        return ((b.spotifyMonthlyListeners ?? -1) - (a.spotifyMonthlyListeners ?? -1)) || a.name.localeCompare(b.name);
      }
      if (sort === "audiomack") {
        return ((b.audiomackTotalPlays ?? -1) - (a.audiomackTotalPlays ?? -1)) || a.name.localeCompare(b.name);
      }
      // Default: trending
      const aHas = a.flagshipRank != null;
      const bHas = b.flagshipRank != null;
      if (aHas !== bHas) return aHas ? -1 : 1;
      if (aHas && bHas && a.flagshipRank !== b.flagshipRank) return a.flagshipRank! - b.flagshipRank!;
      if (b.combinedTrackedReach !== a.combinedTrackedReach) {
        return b.combinedTrackedReach - a.combinedTrackedReach;
      }
      return ((b.spotifyMonthlyListeners ?? -1) - (a.spotifyMonthlyListeners ?? -1)) || a.name.localeCompare(b.name);
    });
  }, [artists, query, filter, sort]);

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
          <div className="ap-dir-stats">
            <div className="ap-dir-stat">
              <span className="ap-dir-stat-val">{stats.total}</span>
              <span className="ap-dir-stat-lbl">Verified Artists</span>
            </div>
            <div className="ap-dir-stat">
              <span className="ap-dir-stat-val">{stats.chartingNow}</span>
              <span className="ap-dir-stat-lbl">Top 25 Now</span>
            </div>
            <div className="ap-dir-stat">
              <span className="ap-dir-stat-val">{formatCompact(stats.totalYtViews)}</span>
              <span className="ap-dir-stat-lbl">YouTube Views</span>
            </div>
            <div className="ap-dir-stat">
              <span className="ap-dir-stat-val">{formatCompact(stats.totalSpListeners)}</span>
              <span className="ap-dir-stat-lbl">Spotify Listeners</span>
            </div>
          </div>
        </div>
      </section>

      <section className="ap-toolbar" aria-label="Filter and sort artists">
        <div className="ap-search-wrap">
          <Search size={16} className="ap-search-icon" aria-hidden="true" />
          <input
            type="search"
            className="ap-search-input"
            placeholder="Search Tanzanian artist or genre..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search Tanzanian artists"
          />
        </div>

        <div className="ap-sort-wrap">
          <label htmlFor="artist-sort" className="ap-sort-label">
            Sort
          </label>
          <select
            id="artist-sort"
            className="ap-sort-select"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
          >
            <option value="trending">Trending Rank</option>
            <option value="reach">Combined Reach</option>
            <option value="youtube">YouTube Views</option>
            <option value="spotify_ml">Spotify Monthly Listeners</option>
            <option value="audiomack">Audiomack Plays</option>
            <option value="alpha">A–Z</option>
          </select>
        </div>
      </section>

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
        <div className="ap-grid">
          {filtered.map((artist) => (
            <Link
              key={artist.id}
              href={`/artists/${artist.slug}`}
              className="ap-card"
            >
              <div className="ap-card-media">
                {artist.artworkUrl ? (
                  <img
                    src={artist.artworkUrl}
                    alt={artist.name}
                    className="ap-card-img"
                    loading="lazy"
                  />
                ) : (
                  <div className="ap-card-fallback">{getInitials(artist.name)}</div>
                )}
                {artist.flagshipRank != null && (
                  <span className="ap-rank-badge">#{artist.flagshipRank}</span>
                )}
              </div>

              <div className="ap-card-body">
                <div className="ap-card-head">
                  <h2 className="ap-card-name">
                    {artist.name}
                    {artist.verifiedByAdmin && (
                      <CheckCircle2 size={14} className="ap-verified-icon" aria-label="Verified" />
                    )}
                  </h2>
                  <ArrowUpRight size={15} className="ap-card-arrow" aria-hidden="true" />
                </div>

                <div className="ap-card-meta">
                  <span>{artist.primaryGenre}</span>
                  <span className="ap-dot">·</span>
                  <span className="ap-meta-inline">
                    <Music2 size={12} aria-hidden="true" /> {artist.trackedSongsCount}
                  </span>
                  <span className="ap-meta-inline">
                    <Disc3 size={12} aria-hidden="true" /> {artist.trackedAlbumsCount}
                  </span>
                </div>

                <div className="ap-card-metrics">
                  <div className="ap-card-metric">
                    <span className="ap-cm-lbl">YouTube</span>
                    <span className="ap-cm-val">{formatCompact(artist.youtubeTotalViews)}</span>
                  </div>
                  <div className="ap-card-metric">
                    <span className="ap-cm-lbl">Spotify ML</span>
                    <span className="ap-cm-val">{formatCompact(artist.spotifyMonthlyListeners)}</span>
                  </div>
                  <div className="ap-card-metric">
                    <span className="ap-cm-lbl">Audiomack</span>
                    <span className="ap-cm-val">{formatCompact(artist.audiomackTotalPlays)}</span>
                  </div>
                </div>
              </div>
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
