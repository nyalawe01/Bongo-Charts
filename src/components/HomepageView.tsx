"use client";

import React, { useState } from "react";
import Link from "next/link";
import { GlobalNav } from "./GlobalNav";
import { Footer } from "./Footer";
import { DspLogo } from "./DspIcons";
import { AdSlot } from "./AdSlot";
import { HeroCarousel, type HeroSlide } from "./HeroCarousel";
import type { DspIntegrationRecord } from "@/lib/dsp-registry";
import type { ChartEditionInfo, ChartScope, HydratedChartEntry } from "@/lib/queries";

export interface HomepageChartPreviewCard {
  id: string;
  title: string;
  href: string;
  items: Array<{
    id: string;
    rank: number;
    previousRank: number | null;
    title: string;
    subtitle: string;
    artworkUrl: string | null;
  }>;
}

interface HomepageProps {
  heroSlides?: HeroSlide[];
  extraPreviews?: HomepageChartPreviewCard[];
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

function FeaturedMovementArrow({ entry }: { entry: HydratedChartEntry }) {
  if (entry.last_week_rank == null) {
    return null;
  }
  if (entry.rank < entry.last_week_rank) {
    return (
      <span className="featured-arrow up" aria-label="Moved up">
        <span className="oc-tri oc-tri-up" aria-hidden="true" />
      </span>
    );
  }
  if (entry.rank > entry.last_week_rank) {
    return (
      <span className="featured-arrow down" aria-label="Moved down">
        <span className="oc-tri oc-tri-down" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="featured-arrow same" aria-label="Maintained position">
      <span className="oc-tri oc-tri-same" aria-hidden="true" />
    </span>
  );
}

export function HomepageView({
  data,
  heroSlides = [],
  extraPreviews = [],
}: HomepageProps) {
  const { nav, scope, featured, dspPreviews } = data;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <GlobalNav enabledDsps={nav.enabledDsps} />

        {/* FULL-VIEWPORT EDITORIAL HERO (fills entire screen before scrolling) */}
        <section className="bc-hero" aria-label="Bongo Charts Tanzania">
          <div className="bc-hero-container">
            <div className="bc-hero-top">
              <svg
                width="36"
                height="36"
                viewBox="0 0 37 37"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="bc-hero-disc"
                aria-hidden="true"
              >
                <path
                  d="M18.5.35c10.024 0 18.15 8.126 18.15 18.15S28.524 36.65 18.5 36.65.35 28.524.35 18.5 8.476.35 18.5.35Zm.197 13.864a4.484 4.484 0 1 0 0 8.967 4.484 4.484 0 0 0 0-8.967Z"
                  fill="url(#bc_disc_grad)"
                  stroke="#E3EF4F"
                  strokeWidth="0.9"
                />
                <defs>
                  <linearGradient id="bc_disc_grad" x1="18.5" y1="0" x2="18.5" y2="37" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#0F42C0" />
                    <stop offset="1" stopColor="#1F06AC" />
                  </linearGradient>
                </defs>
              </svg>
              <p className="bc-hero-eyebrow">Tanzania&apos;s No. 1 Music Charting Platform</p>
            </div>

            <div className="bc-hero-middle">
              <h1 className="bc-hero-heading">Tanzania&apos;s Official</h1>
              <h1 className="bc-hero-heading">Music Chart</h1>
            </div>

            <p className="bc-hero-sub">
              Bongo Charts brings to you the best performing songs, artists, and albums
              <br />
              tracked across streaming platforms in Tanzania every week.
            </p>

            <div className="bc-hero-cta-wrap">
              <Link href="/charts" className="bc-hero-cta">
                Explore the Charts
              </Link>
            </div>
          </div>

          <div className="bc-hero-wave" aria-hidden="true">
            <svg width="100%" height="85" viewBox="0 0 1440 85" fill="none" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none">
              <path
                d="m-35 26.523 9.184-1.47v34.055H-35V26.523ZM-20.148 16.207l9.184-1.47v54.687h-9.184V16.207ZM3.888 1.47-5.296 0v84.16h9.184V1.47ZM18.74 16.207l-9.184-1.47v54.687h9.184V16.207ZM33.592 26.523l-9.184-1.47v34.055h9.184V26.523ZM39.26 33.892l9.184-1.47v19.317H39.26V33.892ZM54.112 26.523l9.184-1.47v34.055h-9.184V26.523ZM68.964 16.207l9.184-1.47v54.687h-9.184V16.207ZM83.816 1.47 93 0v84.16h-9.184V1.47ZM107 26.523l9.184-1.47v34.055H107V26.523ZM121.852 16.207l9.184-1.47v54.687h-9.184V16.207ZM145.888 1.47 136.704 0v84.16h9.184V1.47ZM160.74 16.207l-9.184-1.47v54.687h9.184V16.207ZM175.592 26.523l-9.184-1.47v34.055h9.184V26.523ZM181.26 33.892l9.184-1.47v19.317h-9.184V33.892ZM196.112 26.523l9.184-1.47v34.055h-9.184V26.523ZM210.964 16.207l9.184-1.47v54.687h-9.184V16.207ZM225.816 1.47 235 0v84.16h-9.184V1.47ZM249 26.523l9.184-1.47v34.055H249V26.523ZM263.852 16.207l9.184-1.47v54.687h-9.184V16.207ZM287.888 1.47 278.704 0v84.16h9.184V1.47ZM302.74 16.207l-9.184-1.47v54.687h9.184V16.207ZM317.592 26.523l-9.184-1.47v34.055h9.184V26.523ZM323.26 33.892l9.184-1.47v19.317h-9.184V33.892ZM338.112 26.523l9.184-1.47v34.055h-9.184V26.523ZM352.964 16.207l9.184-1.47v54.687h-9.184V16.207ZM367.816 1.47 377 0v84.16h-9.184V1.47ZM391 26.523l9.184-1.47v34.055H391V26.523ZM405.852 16.207l9.184-1.47v54.687h-9.184V16.207ZM429.888 1.47 420.704 0v84.16h9.184V1.47ZM444.74 16.207l-9.184-1.47v54.687h9.184V16.207ZM459.592 26.523l-9.184-1.47v34.055h9.184V26.523ZM465.26 33.892l9.184-1.47v19.317h-9.184V33.892ZM480.112 26.523l9.184-1.47v34.055h-9.184V26.523ZM494.964 16.207l9.184-1.47v54.687h-9.184V16.207ZM509.816 1.47 519 0v84.16h-9.184V1.47ZM533 26.523l9.184-1.47v34.055H533V26.523ZM547.852 16.207l9.184-1.47v54.687h-9.184V16.207ZM571.888 1.47 562.704 0v84.16h9.184V1.47ZM586.74 16.207l-9.184-1.47v54.687h9.184V16.207ZM601.592 26.523l-9.184-1.47v34.055h9.184V26.523ZM607.26 33.892l9.184-1.47v19.317h-9.184V33.892ZM622.112 26.523l9.184-1.47v34.055h-9.184V26.523ZM636.964 16.207l9.184-1.47v54.687h-9.184V16.207ZM651.816 1.47 661 0v84.16h-9.184V1.47ZM675 26.523l9.184-1.47v34.055H675V26.523ZM689.852 16.207l9.184-1.47v54.687h-9.184V16.207ZM713.888 1.47 704.704 0v84.16h9.184V1.47ZM728.74 16.207l-9.184-1.47v54.687h9.184V16.207ZM743.592 26.523l-9.184-1.47v34.055h9.184V26.523ZM749.26 33.892l9.184-1.47v19.317h-9.184V33.892ZM764.112 26.523l9.184-1.47v34.055h-9.184V26.523ZM778.964 16.207l9.184-1.47v54.687h-9.184V16.207ZM793.816 1.47 803 0v84.16h-9.184V1.47ZM817 26.523l9.184-1.47v34.055H817V26.523ZM831.852 16.207l9.184-1.47v54.687h-9.184V16.207ZM855.888 1.47 846.704 0v84.16h9.184V1.47ZM870.74 16.207l-9.184-1.47v54.687h9.184V16.207ZM885.592 26.523l-9.184-1.47v34.055h9.184V26.523ZM891.26 33.892l9.184-1.47v19.317h-9.184V33.892ZM906.112 26.523l9.184-1.47v34.055h-9.184V26.523ZM920.964 16.207l9.184-1.47v54.687h-9.184V16.207ZM935.816 1.47 945 0v84.16h-9.184V1.47ZM959 26.523l9.184-1.47v34.055H959V26.523ZM973.852 16.207l9.184-1.47v54.687h-9.184V16.207ZM997.888 1.47 988.704 0v84.16h9.184V1.47ZM1012.74 16.207l-9.18-1.47v54.687h9.18V16.207ZM1027.59 26.523l-9.18-1.47v34.055h9.18V26.523ZM1033.26 33.892l9.18-1.47v19.317h-9.18V33.892ZM1048.11 26.523l9.19-1.47v34.055h-9.19V26.523ZM1062.96 16.207l9.19-1.47v54.687h-9.19V16.207ZM1077.82 1.47 1087 0v84.16h-9.18V1.47ZM1101 26.523l9.18-1.47v34.055H1101V26.523ZM1115.85 16.207l9.19-1.47v54.687h-9.19V16.207ZM1139.89 1.47 1130.7 0v84.16h9.19V1.47ZM1154.74 16.207l-9.18-1.47v54.687h9.18V16.207ZM1169.59 26.523l-9.18-1.47v34.055h9.18V26.523ZM1175.26 33.892l9.18-1.47v19.317h-9.18V33.892ZM1190.11 26.523l9.19-1.47v34.055h-9.19V26.523ZM1204.96 16.207l9.19-1.47v54.687h-9.19V16.207ZM1219.82 1.47 1229 0v84.16h-9.18V1.47ZM1243 26.523l9.18-1.47v34.055H1243V26.523ZM1257.85 16.207l9.19-1.47v54.687h-9.19V16.207ZM1281.89 1.47 1272.7 0v84.16h9.19V1.47ZM1296.74 16.207l-9.18-1.47v54.687h9.18V16.207ZM1311.59 26.523l-9.18-1.47v34.055h9.18V26.523ZM1317.26 33.892l9.18-1.47v19.317h-9.18V33.892ZM1332.11 26.523l9.19-1.47v34.055h-9.19V26.523ZM1346.96 16.207l9.19-1.47v54.687h-9.19V16.207ZM1361.82 1.47 1371 0v84.16h-9.18V1.47ZM1385 26.523l9.18-1.47v34.055H1385V26.523ZM1399.85 16.207l9.19-1.47v54.687h-9.19V16.207ZM1423.89 1.47 1414.7 0v84.16h9.19V1.47ZM1438.74 16.207l-9.18-1.47v54.687h9.18V16.207ZM1453.59 26.523l-9.18-1.47v34.055h9.18V26.523ZM1459.26 33.892l9.18-1.47v19.317h-9.18V33.892ZM1474.11 26.523l9.19-1.47v34.055h-9.19V26.523ZM1488.96 16.207l9.19-1.47v54.687h-9.19V16.207ZM1503.82 1.47 1513 0v84.16h-9.18V1.47Z"
                fill="rgba(88, 130, 232, 0.32)"
              />
            </svg>
          </div>
        </section>

        {/* TURNTABLE-INSPIRED OFFICIAL TOP 10 SHOWCASE */}
        {featured.songs.length > 0 && (
          <section className="tt-top10-section" aria-label="Official Bongo Top 50 Preview">
            <div className="tt-top10-inner">
              <div className="tt-top10-head">
                <h2 className="tt-top10-heading">Official Bongo Top 50</h2>
                <p className="tt-top10-sub">
                  The top performing Tanzanian songs across verified streaming platforms this week.
                </p>
              </div>

              <div className="tt-top10-grid">
                {/* #1 Spotlight Card */}
                {featured.songs[0] && (
                  <Link
                    href={`/charts/all-dsp/songs?period=weekly&scope=${scope}`}
                    className="tt-no1-card"
                  >
                    <div className="tt-no1-art-wrap">
                      {featured.songs[0].artwork_url ? (
                        <img
                          src={featured.songs[0].artwork_url}
                          alt={featured.songs[0].display_title}
                          className="tt-no1-art"
                        />
                      ) : (
                        <div className="tt-no1-art" />
                      )}
                      <span className="tt-no1-badge">1</span>
                    </div>
                    <div className="tt-no1-meta">
                      <div className="tt-no1-title">{featured.songs[0].display_title}</div>
                      <div className="tt-no1-artist">{featured.songs[0].display_artist}</div>
                    </div>
                  </Link>
                )}

                {/* #1–#10 Compact List */}
                <div className="tt-top10-list">
                  {featured.songs.slice(0, 10).map((entry) => (
                    <div key={entry.id} className="tt-top10-row">
                      <div className="tt-top10-rank">
                        <span>{entry.rank}</span>
                        <FeaturedMovementArrow entry={entry} />
                      </div>
                      {entry.artwork_url ? (
                        <img
                          src={entry.artwork_url}
                          alt={entry.display_title}
                          className="tt-top10-thumb"
                          loading="lazy"
                        />
                      ) : (
                        <div className="tt-top10-thumb" />
                      )}
                      <div className="tt-top10-info">
                        <div className="tt-top10-title">{entry.display_title}</div>
                        <div className="tt-top10-artist">{entry.display_artist}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Mobile Horizontal Scroll Cards (< 900px) */}
              <div className="tt-mobile-cards" aria-label="Official Bongo Top 10 mobile cards">
                {featured.songs.slice(0, 10).map((entry) => (
                  <Link
                    key={entry.id}
                    href={`/charts/all-dsp/songs?period=weekly&scope=${scope}`}
                    className="tt-mc-card"
                  >
                    <div className="tt-mc-img-wrap">
                      {entry.artwork_url ? (
                        <img
                          src={entry.artwork_url}
                          alt={entry.display_title}
                          className="tt-mc-img"
                          loading="lazy"
                        />
                      ) : (
                        <div className="tt-mc-img" />
                      )}
                    </div>
                    <div className="tt-mc-rank-row">
                      <span className="tt-mc-rank-num">{entry.rank}</span>
                      <FeaturedMovementArrow entry={entry} />
                    </div>
                    <div className="tt-mc-info">
                      <div className="tt-mc-title">{entry.display_title}</div>
                      <div className="tt-mc-artist">{entry.display_artist}</div>
                    </div>
                  </Link>
                ))}
              </div>

              <div style={{ textAlign: "center", marginTop: 28 }}>
                <Link href={`/charts/all-dsp/songs?period=weekly&scope=${scope}`} className="bc-hero-cta">
                  Explore the Full Top 50 →
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* TURNTABLE-INSPIRED HORIZONTAL CHART MARQUEE */}
        <div className="tt-marquee" aria-label="Bongo Charts quick links">
          <div className="tt-marquee-track">
            {[0, 1].map((dup) => (
              <div key={dup} className="tt-marquee-group">
                <Link href="/charts/all-dsp/songs?period=weekly">Official Bongo Top 50</Link>
                <span aria-hidden="true">•</span>
                <Link href="/charts/all-dsp/artists?period=weekly">Official Top 25 Artists</Link>
                <span aria-hidden="true">•</span>
                <Link href="/charts/all-dsp/albums?period=weekly">Official Top 50 Albums</Link>
                <span aria-hidden="true">•</span>
                <Link href="/charts/dsp/apple-music/songs?period=daily">Apple Music Tanzania</Link>
                <span aria-hidden="true">•</span>
                <Link href="/charts/youtube/songs">YouTube Tanzania</Link>
                <span aria-hidden="true">•</span>
                <Link href="/charts/all-time/all-dsp/songs">All-Time Most Streamed</Link>
                <span aria-hidden="true">•</span>
              </div>
            ))}
          </div>
        </div>

        <main className="page-shell" style={{ flex: 1 }}>
          {/* HERO CAROUSEL */}
          <HeroCarousel slides={heroSlides} />

          <div className="section-header-row" style={{ marginBottom: 20 }}>
            <div>
              <h2 className="section-heading">Bongo Charts Flagship Rankings</h2>
              <p className="section-sub">
                Tanzanian artists ranked across verified official digital platforms
              </p>
            </div>
          </div>

          {/* FEATURED CHARTS (3 COLUMNS) */}
          <section className="featured-charts-grid">
            {/* Top 50 Songs */}
          <div className="featured-chart-card">
            <div className="featured-chart-header">
              <h3 className="featured-chart-title">Bongo Top 50 Songs · Weekly</h3>
              <Link href={`/charts/all-dsp/songs?period=weekly&scope=${scope}`} className="featured-chart-link">
                Full Chart →
              </Link>
            </div>

            <div className="featured-chart-entries">
              {featured.songs.slice(0, 5).map((entry) => (
                <div key={entry.id} className="featured-entry-row">
                  <div className="featured-rank-wrap">
                    <span className="featured-rank">{entry.rank}</span>
                    <FeaturedMovementArrow entry={entry} />
                  </div>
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
            <div className="featured-chart-header">
              <h3 className="featured-chart-title">Bongo Top 50 Albums · Weekly</h3>
              <Link href={`/charts/all-dsp/albums?period=weekly&scope=${scope}`} className="featured-chart-link">
                Full Chart →
              </Link>
            </div>

            <div className="featured-chart-entries">
              {featured.albums.slice(0, 5).map((entry) => (
                <div key={entry.id} className="featured-entry-row">
                  <div className="featured-rank-wrap">
                    <span className="featured-rank">{entry.rank}</span>
                    <FeaturedMovementArrow entry={entry} />
                  </div>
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

          {/* Top 25 Artists */}
          <div className="featured-chart-card">
            <div className="featured-chart-header">
              <h3 className="featured-chart-title">Bongo Top 25 Artists · Weekly</h3>
              <Link href={`/charts/all-dsp/artists?period=weekly&scope=${scope}`} className="featured-chart-link">
                Full Chart →
              </Link>
            </div>

            <div className="featured-chart-entries">
              {featured.artists.slice(0, 5).map((entry) => (
                <div key={entry.id} className="featured-entry-row">
                  <div className="featured-rank-wrap">
                    <span className="featured-rank">{entry.rank}</span>
                    <FeaturedMovementArrow entry={entry} />
                  </div>
                  {entry.artwork_url ? (
                    <img src={entry.artwork_url} alt={entry.display_title} className="featured-art" loading="lazy" />
                  ) : (
                    <div className="featured-art" />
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

        <AdSlot slotId="homepage-banner-1" label="Advertisement" format="horizontal" />

        {/* INDIVIDUAL DSP CHARTS (ALL REVEALED AT ONCE) */}
        {nav.enabledDsps.length > 0 && (
          <section className="section-block">
            <div className="section-header-row" style={{ marginBottom: 16 }}>
              <div>
                <h2 className="section-heading">Individual DSP Charts</h2>
                <p className="section-sub">
                  Verified platform-native rankings for Tanzania
                </p>
              </div>
            </div>

            <div className="featured-charts-grid">
              {nav.enabledDsps.map((dsp) => {
                const preview = dspPreviews[dsp.route_slug] || dspPreviews[dsp.dsp_slug];
                if (!preview) return null;
                const fullHref =
                  dsp.dsp_slug === "youtube"
                    ? "/charts/youtube/songs"
                    : `/charts/dsp/${dsp.route_slug}/songs?period=weekly&scope=${scope}`;

                return (
                  <div key={dsp.dsp_slug} className="featured-chart-card">
                    <div className="featured-chart-header">
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <DspLogo slug={dsp.dsp_slug} size={22} onDark />
                        <h3 className="featured-chart-title">{dsp.name} · Weekly</h3>
                      </div>
                      <Link href={fullHref} className="featured-chart-link">
                        Full Chart →
                      </Link>
                    </div>

                    <div className="featured-chart-entries">
                      {preview.songs.slice(0, 5).map((entry) => (
                        <div key={entry.id} className="featured-entry-row">
                          <div className="featured-rank-wrap">
                            <span className="featured-rank">{entry.rank}</span>
                            <FeaturedMovementArrow entry={entry} />
                          </div>
                          {entry.artwork_url ? (
                            <img
                              src={entry.artwork_url}
                              alt={entry.display_title}
                              className="featured-art"
                              loading="lazy"
                            />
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
                );
              })}
            </div>
          </section>
        )}

        {/* ALL-TIME & MORE CHART SHORTCUT PREVIEWS */}
        {extraPreviews.length > 0 && (
          <section className="section-block">
            <div className="section-header-row" style={{ marginBottom: 16 }}>
              <div>
                <h2 className="section-heading">All-Time &amp; Trending Charts</h2>
                <p className="section-sub">
                  Most streamed Tanzanian classics &amp; daily video leaders
                </p>
              </div>
              <Link href="/charts" className="featured-chart-link" style={{ color: "var(--cobalt)" }}>
                Browse All Charts →
              </Link>
            </div>

            <div className="featured-charts-grid">
              {extraPreviews.map((card) => (
                <div key={card.id} className="featured-chart-card">
                  <div className="featured-chart-header">
                    <h3 className="featured-chart-title">{card.title}</h3>
                    <Link href={card.href} className="featured-chart-link">
                      Full Chart →
                    </Link>
                  </div>

                  <div className="featured-chart-entries">
                    {card.items.map((item) => {
                      let triClass = "oc-tri-same";
                      if (item.previousRank != null) {
                        if (item.rank < item.previousRank) triClass = "oc-tri-up";
                        else if (item.rank > item.previousRank) triClass = "oc-tri-down";
                      }
                      return (
                        <div key={item.id} className="featured-entry-row">
                          <div className="featured-rank-wrap">
                            <span className="featured-rank">{item.rank}</span>
                            {item.previousRank != null && (
                              <span className="featured-arrow" aria-hidden="true">
                                <span className={`oc-tri ${triClass}`} />
                              </span>
                            )}
                          </div>
                          {item.artworkUrl ? (
                            <img
                              src={item.artworkUrl}
                              alt={item.title}
                              className="featured-art"
                              loading="lazy"
                            />
                          ) : (
                            <div className="featured-art" />
                          )}
                          <div className="featured-meta">
                            <div className="featured-title">{item.title}</div>
                            <div className="featured-artist">{item.subtitle}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}

