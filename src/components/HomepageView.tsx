"use client";

import React, { useState } from "react";
import Link from "next/link";
import { GlobalNav } from "./GlobalNav";
import { Footer } from "./Footer";
import { DspLogo } from "./DspIcons";
import { AdSlot } from "./AdSlot";
import type { HeroSlide } from "./HeroCarousel";
import { AnimatedBanner } from "./ui/animated-banner";
import { TiltedGridHero, type TiltedGridImage } from "./ui/tilted-grid-hero";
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
      <span className="featured-arrow up" role="img" aria-label="Moved up">
        <span className="oc-tri oc-tri-up" aria-hidden="true" />
      </span>
    );
  }
  if (entry.rank > entry.last_week_rank) {
    return (
      <span className="featured-arrow down" role="img" aria-label="Moved down">
        <span className="oc-tri oc-tri-down" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="featured-arrow same" role="img" aria-label="Maintained position">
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

  // Build deduplicated cover art list from charting songs & albums
  const heroCoverImages: TiltedGridImage[] = [];
  const seenArt = new Set<string>();
  const addArt = (url: string | null | undefined, alt: string) => {
    if (!url || seenArt.has(url)) return;
    seenArt.add(url);
    heroCoverImages.push({ src: url, alt });
  };

  // Interleave charting songs and albums for rich visual variety
  const maxLen = Math.max(featured.songs.length, featured.albums.length);
  for (let i = 0; i < maxLen && heroCoverImages.length < 18; i++) {
    const s = featured.songs[i];
    if (s) addArt(s.artwork_url, `${s.display_title} — ${s.display_artist}`);
    const a = featured.albums[i];
    if (a) addArt(a.artwork_url, `${a.display_title} — ${a.display_artist}`);
  }
  for (const slide of heroSlides) {
    if (heroCoverImages.length >= 18) break;
    addArt(slide.artworkUrl, `${slide.itemTitle} — ${slide.itemSubtitle}`);
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <GlobalNav enabledDsps={nav.enabledDsps} />

        {/* TILTED GRID CURVED COVER-ART HERO */}
        <section
          aria-label="Bongo Charts Tanzania"
          style={{ width: "100%", background: "#000000" }}
        >
          <TiltedGridHero
            images={heroCoverImages}
            aspectRatio={1}
            tileHeight={30}
            axis={52}
            speed={3.6}
            curve={78}
            fade={14}
            style={{
              height: "clamp(560px, calc(100svh - 64px), 820px)",
              width: "100%",
              background: "#000000",
            }}
          >
            {/* Subtle top/bottom vignette so hero typography stays razor-sharp */}
            <div
              aria-hidden="true"
              style={{
                pointerEvents: "none",
                position: "absolute",
                inset: 0,
                zIndex: 1,
                background:
                  "linear-gradient(180deg, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.18) 38%, rgba(0,0,0,0.18) 64%, rgba(0,0,0,0.92) 100%)",
              }}
            />

            <div
              style={{
                position: "relative",
                zIndex: 10,
                margin: "0 auto",
                display: "flex",
                height: "100%",
                maxWidth: "900px",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "48px 24px",
                textAlign: "center",
              }}
            >
              <div className="bc-hero-middle">
                <h1 className="bc-hero-heading">Tanzania&apos;s Official</h1>
                <h1 className="bc-hero-heading">Music Chart</h1>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "20px",
                }}
              >
                <p className="bc-hero-sub" style={{ margin: 0 }}>
                  Bongo Charts brings to you the best performing songs, artists, and albums
                  <br />
                  tracked across streaming platforms in Tanzania every week.
                </p>

                <div className="bc-hero-cta-wrap" style={{ marginTop: 0 }}>
                  <Link href="/charts" className="bc-hero-cta">
                    Explore the Charts
                  </Link>
                </div>
              </div>
            </div>
          </TiltedGridHero>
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
                    href="/charts?tab=flagship"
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
                    href="/charts?tab=flagship"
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
                <Link href="/charts?tab=flagship" className="bc-hero-cta">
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
                <Link href="/charts?tab=youtube">YouTube Tanzania</Link>
                <span aria-hidden="true">•</span>
                <Link href="/charts/all-time/all-dsp/songs">All-Time Most Streamed</Link>
                <span aria-hidden="true">•</span>
              </div>
            ))}
          </div>
        </div>

        <main className="page-shell" style={{ flex: 1 }}>
          {/* ANIMATED BANNER */}
          <div className="ab-banner-wrap">
            <AnimatedBanner
              title="Official Bongo Top 50"
              subtitle="Next weekly chart drop — Tanzania's biggest songs, albums & artists across all platforms."
              ctaLabel="Explore the Charts"
              href="/charts/all-dsp/songs?period=weekly"
              overlayColor="#000000"
              posterSrc="https://cdn.21st.dev/assets/mirror/8b/8bff605e5d14065f55207c156fec990baef960c1511cec14d017898bdb63857f.jpg"
              videoSrc="https://cdn.21st.dev/assets/mirror/52/5235c63d93989b3d4c94c55d10c6d7e4df11bd462d9bc711535de3b1f8377f89.mp4"
            />
          </div>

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
              <h3 className="featured-chart-title">Bongo Top 50 Songs</h3>
              <Link href="/charts?tab=flagship" className="featured-chart-link">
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
              <h3 className="featured-chart-title">Bongo Top 50 Albums</h3>
              <Link href="/charts?tab=flagship" className="featured-chart-link">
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
              <h3 className="featured-chart-title">Bongo Top 25 Artists</h3>
              <Link href="/charts?tab=flagship" className="featured-chart-link">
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
                      Tanzania Artist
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
                        <h3 className="featured-chart-title">{dsp.name}</h3>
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

