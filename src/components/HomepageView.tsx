"use client";

import React, { useState } from "react";
import Link from "next/link";
import { GlobalNav } from "./GlobalNav";
import { Footer } from "./Footer";
import { DspLogo } from "./DspIcons";
import type { DspIntegrationRecord } from "@/lib/dsp-registry";
import type { ChartEditionInfo, ChartScope, HydratedChartEntry } from "@/lib/queries";

interface HomepageProps {
  data: {
    nav: {
      enabledDsps: DspIntegrationRecord[];
      allDsps: DspIntegrationRecord[];
      pendingMatches: number;
      latestPublicationDate: string;
      latestUpdatedAt: string | null;
      latestEditionStatus: "preliminary" | "finalized";
    };
    scope: ChartScope;
    edition: ChartEditionInfo;
    featured: {
      songs: HydratedChartEntry[];
      albums: HydratedChartEntry[];
      artists: HydratedChartEntry[];
    };
    dspPreviews: Record<
      string,
      {
        dsp: DspIntegrationRecord;
        songs: HydratedChartEntry[];
        albums: HydratedChartEntry[];
        artists: HydratedChartEntry[];
      }
    >;
    highlights: {
      hasHistoricalComparison: boolean;
      numberOneSong: HydratedChartEntry | null;
      numberOneAlbum: HydratedChartEntry | null;
      numberOneArtist: HydratedChartEntry | null;
      biggestRiser: HydratedChartEntry | null;
      biggestFall: HydratedChartEntry | null;
      newEntries: HydratedChartEntry[];
      mostConsistentArtist: HydratedChartEntry | null;
    };
  };
}

export function HomepageView({ data }: HomepageProps) {
  const { nav, scope, edition, featured, dspPreviews, highlights } = data;
  const [selectedDspSlug, setSelectedDspSlug] = useState<string>(
    nav.enabledDsps[0]?.dsp_slug || "apple_music"
  );

  const activeDspPreview = dspPreviews[selectedDspSlug];

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav enabledDsps={nav.enabledDsps} />

      <main className="page-shell" style={{ flex: 1 }}>
        {/* HERO SECTION */}
        <section className="hero-banner">
          <div>
            <div
              className="all-platforms-badge"
              style={{ background: "rgba(255,255,255,0.16)", color: "#FFFFFF" }}
            >
              EDITION · {edition.publication_date}
            </div>
            <h1 className="hero-headline">TANZANIA MUSIC CHARTS</h1>
            <p className="hero-sub">
              Discover the songs, albums and artists shaping Tanzania&apos;s music industry.
            </p>
            <div className="hero-actions">
              <Link href="/charts/all-dsp/songs" className="btn-primary" style={{ background: "#FFFFFF", color: "#0756C9" }}>
                Explore All-DSP Charts
              </Link>
              <Link
                href={`/charts/dsp/${nav.enabledDsps[0]?.route_slug || "apple-music"}/songs`}
                className="btn-secondary"
                style={{ background: "rgba(255,255,255,0.12)", color: "#FFFFFF", borderColor: "rgba(255,255,255,0.28)" }}
              >
                View Individual DSP Charts
              </Link>
            </div>
          </div>

          <div className="hero-image-frame">
            <img
              src="/images/tanzania-music-hero.jpg"
              alt="Tanzania Music Industry"
            />
          </div>
        </section>

        {/* SCOPE FILTER */}
        <div className="section-header-row" style={{ marginBottom: 20 }}>
          <div>
            <h2 className="section-heading">All-DSP Flagship Charts</h2>
            <p className="section-sub">
              Aggregate rankings across verified Tanzania streaming platforms
            </p>
          </div>
          <div className="control-group">
            <Link
              href="/?scope=tanzanian"
              className={`pill-btn ${scope === "tanzanian" ? "active" : ""}`}
            >
              Tanzanian Only
            </Link>
            <Link
              href="/?scope=all_tz"
              className={`pill-btn ${scope === "all_tz" ? "active" : ""}`}
            >
              All in TZ
            </Link>
          </div>
        </div>

        {/* FEATURED CHARTS (3 COLUMNS) */}
        <section className="featured-charts-grid">
          {/* Top 100 Songs */}
          <div className="featured-chart-card">
            <div className="section-header-row" style={{ marginBottom: 12 }}>
              <div>
                <div className="all-platforms-badge" style={{ marginBottom: 4 }}>
                  ALL PLATFORMS
                </div>
                <h3 className="section-heading" style={{ fontSize: "1.35rem" }}>
                  Top 100 Songs
                </h3>
              </div>
              <Link href={`/charts/all-dsp/songs?scope=${scope}`} className="editorial-link">
                Full Chart →
              </Link>
            </div>

            <div>
              {featured.songs.slice(0, 5).map((entry) => (
                <div key={entry.id} className="featured-entry-row">
                  <span className="featured-rank">{entry.rank}</span>
                  {entry.artwork_url ? (
                    <img src={entry.artwork_url} alt={entry.display_title} className="featured-art" loading="lazy" />
                  ) : (
                    <div className="featured-art" />
                  )}
                  <div className="featured-meta">
                    <div className="featured-title">{entry.display_title}</div>
                    <div className="featured-artist">{entry.display_artist}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top 50 Albums */}
          <div className="featured-chart-card">
            <div className="section-header-row" style={{ marginBottom: 12 }}>
              <div>
                <div className="all-platforms-badge" style={{ marginBottom: 4 }}>
                  ALL PLATFORMS
                </div>
                <h3 className="section-heading" style={{ fontSize: "1.35rem" }}>
                  Top 50 Albums / EPs
                </h3>
              </div>
              <Link href={`/charts/all-dsp/albums?scope=${scope}`} className="editorial-link">
                Full Chart →
              </Link>
            </div>

            <div>
              {featured.albums.slice(0, 5).map((entry) => (
                <div key={entry.id} className="featured-entry-row">
                  <span className="featured-rank">{entry.rank}</span>
                  {entry.artwork_url ? (
                    <img src={entry.artwork_url} alt={entry.display_title} className="featured-art" loading="lazy" />
                  ) : (
                    <div className="featured-art" />
                  )}
                  <div className="featured-meta">
                    <div className="featured-title">{entry.display_title}</div>
                    <div className="featured-artist">{entry.display_artist}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top 50 Artists */}
          <div className="featured-chart-card">
            <div className="section-header-row" style={{ marginBottom: 12 }}>
              <div>
                <div className="all-platforms-badge" style={{ marginBottom: 4 }}>
                  ALL PLATFORMS
                </div>
                <h3 className="section-heading" style={{ fontSize: "1.35rem" }}>
                  Top 50 Artists
                </h3>
              </div>
              <Link href={`/charts/all-dsp/artists?scope=${scope}`} className="editorial-link">
                Full Chart →
              </Link>
            </div>

            <div>
              {featured.artists.slice(0, 5).map((entry) => (
                <div key={entry.id} className="featured-entry-row">
                  <span className="featured-rank">{entry.rank}</span>
                  {entry.artwork_url ? (
                    <img src={entry.artwork_url} alt={entry.display_title} className="featured-art" style={{ borderRadius: "50%" }} loading="lazy" />
                  ) : (
                    <div className="featured-art" style={{ borderRadius: "50%" }} />
                  )}
                  <div className="featured-meta">
                    <div className="featured-title">{entry.display_title}</div>
                    <div className="featured-artist">
                      {entry.total_points.toFixed(1)} pts
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* INDIVIDUAL DSP EXPLORER */}
        {nav.enabledDsps.length > 0 && (
          <section className="section-block">
            <div className="section-header-row">
              <div>
                <h2 className="section-heading">Individual DSP Charts</h2>
                <p className="section-sub">
                  Verified platform-native rankings for Tanzania
                </p>
              </div>
              <div className="control-group">
                {nav.enabledDsps.map((dsp) => (
                  <button
                    key={dsp.dsp_slug}
                    type="button"
                    className={`pill-btn ${selectedDspSlug === dsp.dsp_slug ? "active" : ""}`}
                    onClick={() => setSelectedDspSlug(dsp.dsp_slug)}
                  >
                    <DspLogo slug={dsp.dsp_slug} size={15} />
                    <span>{dsp.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {activeDspPreview && (
              <div className="panel" style={{ padding: 20 }}>
                <div className="section-header-row" style={{ marginBottom: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <DspLogo slug={activeDspPreview.dsp.dsp_slug} size={22} />
                    <h3 className="section-heading" style={{ fontSize: "1.3rem" }}>
                      {activeDspPreview.dsp.name} Top Songs
                    </h3>
                  </div>
                  <Link
                    href={`/charts/dsp/${activeDspPreview.dsp.route_slug}/songs?scope=${scope}`}
                    className="editorial-link"
                  >
                    View Full {activeDspPreview.dsp.name} Chart →
                  </Link>
                </div>

                <div>
                  {activeDspPreview.songs.slice(0, 5).map((entry) => (
                    <div key={entry.id} className="featured-entry-row">
                      <span className="featured-rank">{entry.rank}</span>
                      {entry.artwork_url ? (
                        <img src={entry.artwork_url} alt={entry.display_title} className="featured-art" loading="lazy" />
                      ) : (
                        <div className="featured-art" />
                      )}
                      <div className="featured-meta">
                        <div className="featured-title">{entry.display_title}</div>
                        <div className="featured-artist">{entry.display_artist}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* CHART HIGHLIGHTS */}
        <section className="section-block">
          <div className="section-header-row">
            <div>
              <h2 className="section-heading">Chart Highlights</h2>
              <p className="section-sub">
                Leading performers from the {edition.publication_date} edition
              </p>
            </div>
          </div>

          <div className="highlights-grid">
            {highlights.numberOneSong && (
              <div className="highlight-card">
                <div className="highlight-label">No. 1 Song</div>
                <div className="highlight-title">{highlights.numberOneSong.display_title}</div>
                <div className="highlight-sub">{highlights.numberOneSong.display_artist}</div>
              </div>
            )}
            {highlights.numberOneAlbum && (
              <div className="highlight-card">
                <div className="highlight-label">No. 1 Album / EP</div>
                <div className="highlight-title">{highlights.numberOneAlbum.display_title}</div>
                <div className="highlight-sub">{highlights.numberOneAlbum.display_artist}</div>
              </div>
            )}
            {highlights.numberOneArtist && (
              <div className="highlight-card">
                <div className="highlight-label">No. 1 Artist</div>
                <div className="highlight-title">{highlights.numberOneArtist.display_title}</div>
                <div className="highlight-sub">
                  {highlights.numberOneArtist.total_points.toFixed(1)} aggregate pts
                </div>
              </div>
            )}
            {highlights.mostConsistentArtist && (
              <div className="highlight-card">
                <div className="highlight-label">Most Consistent Artist</div>
                <div className="highlight-title">{highlights.mostConsistentArtist.display_title}</div>
                <div className="highlight-sub">
                  {highlights.mostConsistentArtist.dsp_breakdown.chartingSongs ?? 0} charting songs
                </div>
              </div>
            )}
          </div>
        </section>

        {/* DSP OVERVIEW */}
        <section className="section-block">
          <div className="section-header-row">
            <div>
              <h2 className="section-heading">Platform Data Coverage</h2>
              <p className="section-sub">
                Transparent status of Tanzania digital streaming integrations
              </p>
            </div>
            <Link href="/methodology#dsp-registry-table" className="editorial-link">
              Full Methodology →
            </Link>
          </div>

          <div className="dsp-overview-grid">
            {nav.allDsps.map((dsp) => (
              <div key={dsp.dsp_slug} className="dsp-card">
                <div className="dsp-card-top">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <DspLogo slug={dsp.dsp_slug} size={18} />
                    <span className="dsp-card-name">{dsp.name}</span>
                  </div>
                  <span className={`status-pill ${dsp.status}`}>{dsp.status}</span>
                </div>
                <div className="dsp-card-meta">
                  <span>
                    {dsp.supported_categories.length > 0
                      ? dsp.supported_categories.join(" · ")
                      : "No TZ feed"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
