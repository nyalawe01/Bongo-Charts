"use client";

import React, { useState } from "react";
import Link from "next/link";
import { GlobalNav } from "./GlobalNav";
import { Footer } from "./Footer";
import { DspLogo } from "./DspIcons";
import { AdSlot } from "./AdSlot";
import { HeroCarousel, type HeroSlide } from "./HeroCarousel";
import { CinematicIntro } from "./intro/CinematicIntro";
import {
  FeaturedMusicProvider,
  type FeaturedMusicTrack,
} from "./music/FeaturedMusicProvider";
import { FeaturedMusicPlayer } from "./music/FeaturedMusicPlayer";
import type { DspIntegrationRecord } from "@/lib/dsp-registry";
import type { ChartEditionInfo, ChartScope, HydratedChartEntry } from "@/lib/queries";

interface HomepageProps {
  heroSlides?: HeroSlide[];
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
        ▲
      </span>
    );
  }
  if (entry.rank > entry.last_week_rank) {
    return (
      <span className="featured-arrow down" aria-label="Moved down">
        ▼
      </span>
    );
  }
  return (
    <span className="featured-arrow same" aria-label="Maintained position">
      →
    </span>
  );
}

export function HomepageView({ data, heroSlides = [] }: HomepageProps) {
  const { nav, scope, featured, dspPreviews } = data;
  const no1Song = featured.songs[0] ?? null;

  const initialTrack: FeaturedMusicTrack | null = no1Song
    ? {
        id: `no1-${no1Song.id}`,
        title: no1Song.display_title,
        artistName: no1Song.display_artist,
        artworkUrl: no1Song.artwork_url,
        chartPosition: 1,
        chartName: "Bongo Top 50 Songs",
        isCurrentNumberOne: true,
      }
    : null;

  const introEntries = featured.songs.slice(0, 5).map((s) => ({
    rank: s.rank,
    title: s.display_title,
    artist: s.display_artist,
    artworkUrl: s.artwork_url,
    movement:
      s.last_week_rank == null
        ? "NEW"
        : s.rank < s.last_week_rank
        ? `▲ ${s.last_week_rank - s.rank}`
        : s.rank > s.last_week_rank
        ? `▼ ${s.rank - s.last_week_rank}`
        : "→",
  }));

  return (
    <FeaturedMusicProvider initialTrack={initialTrack}>
      <CinematicIntro chartTitle="Bongo Top 50 Songs" entries={introEntries} />

      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <GlobalNav enabledDsps={nav.enabledDsps} />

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
            <button
              type="button"
              className="btn-subtle"
              style={{ borderRadius: 8 }}
              onClick={() => window.dispatchEvent(new Event("bongo:replay-intro"))}
            >
              Replay 3D Intro
            </button>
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

      </main>

      <Footer enabledDsps={nav.enabledDsps} />
      <FeaturedMusicPlayer />
    </div>
    </FeaturedMusicProvider>
  );
}

