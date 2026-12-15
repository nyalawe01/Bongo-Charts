"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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

function getInitials(text: string): string {
  return text
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase();
}

function formatSyncTimestamp(iso: string | null): string {
  if (!iso) return "Not yet synchronized";
  try {
    const d = new Date(iso);
    return d.toISOString().replace("T", " ").slice(0, 16) + " UTC";
  } catch {
    return iso;
  }
}

function formatPreviewMetric(entry: HydratedChartEntry, selectedSource: string): string {
  if (selectedSource === "all-dsp") {
    return `${entry.total_points.toFixed(1)} pts`;
  }
  if (selectedSource === "youtube") {
    const views = entry.dsp_breakdown.youtube?.streams ?? entry.dsp_breakdown.youtubeViews;
    if (views && views > 0) {
      return views >= 1_000_000
        ? `${(views / 1_000_000).toFixed(1)}M views`
        : `${Math.round(views / 1000)}K views`;
    }
    if (entry.dsp_breakdown.youtube?.trendingRank) {
      return `Trend #${entry.dsp_breakdown.youtube.trendingRank}`;
    }
    return `${entry.total_points.toFixed(0)} idx`;
  }
  if (selectedSource === "shazam") {
    const r = entry.dsp_breakdown.shazam?.rank ?? entry.dsp_breakdown.bestDspRank;
    return r ? `Disc. #${r}` : `#${entry.rank}`;
  }
  if (selectedSource === "apple-music") {
    const r = entry.dsp_breakdown.apple_music?.rank ?? entry.dsp_breakdown.bestDspRank;
    return r ? `TZ #${r}` : `#${entry.rank}`;
  }
  if (selectedSource === "spotify") {
    const p = entry.dsp_breakdown.spotify?.popularity;
    return p != null ? `Pop ${p}/100` : `${entry.total_points.toFixed(0)} idx`;
  }
  return `${entry.total_points.toFixed(1)} pts`;
}

export function HomepageView({ data }: HomepageProps) {
  const router = useRouter();
  const [selectedSource, setSelectedSource] = useState<string>("all-dsp");
  const [isSyncing, setIsSyncing] = useState(false);

  const activeDspPreview =
    selectedSource !== "all-dsp" ? data.dspPreviews[selectedSource] : null;

  const previewSongs =
    selectedSource === "all-dsp"
      ? data.featured.songs
      : activeDspPreview?.songs ?? [];
  const previewAlbums =
    selectedSource === "all-dsp"
      ? data.featured.albums
      : activeDspPreview?.albums ?? [];
  const previewArtists =
    selectedSource === "all-dsp"
      ? data.featured.artists
      : activeDspPreview?.artists ?? [];

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      await fetch("/api/sync", { method: "POST" });
      router.refresh();
    } finally {
      setIsSyncing(false);
    }
  };

  const handleScopeSwitch = (nextScope: ChartScope) => {
    router.push(nextScope === "all_tz" ? "/?scope=all_tz" : "/");
  };

  const songsHref =
    selectedSource === "all-dsp"
      ? "/charts/all-dsp/songs"
      : `/charts/dsp/${selectedSource}/songs`;
  const albumsHref =
    selectedSource === "all-dsp"
      ? "/charts/all-dsp/albums"
      : `/charts/dsp/${selectedSource}/albums`;
  const artistsHref =
    selectedSource === "all-dsp"
      ? "/charts/all-dsp/artists"
      : `/charts/dsp/${selectedSource}/artists`;

  const albumsSupported =
    selectedSource === "all-dsp" ||
    Boolean(activeDspPreview?.dsp.supported_categories.includes("albums"));

  const firstVerifiedDsp = data.nav.enabledDsps[0];

  return (
    <>
      <GlobalNav
        enabledDsps={data.nav.enabledDsps}
        pendingMatches={data.nav.pendingMatches}
        latestPublicationDate={data.edition.publication_date}
        latestEditionStatus={data.edition.edition_status}
        onSyncClick={handleSync}
        isSyncing={isSyncing}
      />

      {/* 1. HERO SECTION */}
      <section className="hero-banner" aria-label="Tanzania Music Charts Hero">
        <div className="hero-inner">
          <div>
            <div className="hero-kicker-row">
              <span className="flagship-badge">ALL PLATFORMS &amp; VERIFIED DSPs</span>
              <span className="hero-pub-date">
                Published {data.edition.publication_date} ·{" "}
                {data.edition.edition_status === "finalized"
                  ? "Finalized Edition"
                  : "Preliminary Active Edition"}
              </span>
            </div>

            <h1 className="hero-title">TANZANIA MUSIC CHARTS</h1>

            <p className="hero-lead">
              Discover the songs, albums and artists shaping Tanzania&apos;s music industry.
            </p>

            <div className="hero-cta-row">
              <Link
                href="/charts/all-dsp/songs"
                id="cta-explore-all-dsp"
                className="btn btn-electric"
              >
                Explore All-DSP Charts →
              </Link>
              <Link
                href={
                  firstVerifiedDsp
                    ? `/charts/dsp/${firstVerifiedDsp.route_slug}/${
                        firstVerifiedDsp.supported_categories[0] || "songs"
                      }`
                    : "#dsp-overview-section"
                }
                id="cta-view-individual-dsp"
                className="btn btn-ghost-light"
              >
                View Individual DSP Charts
              </Link>
            </div>
          </div>

          <div className="hero-photo-frame">
            <img
              src="/images/tanzania-music-hero.jpg"
              alt="Tanzanian live music performance in Dar es Salaam"
              className="hero-photo"
            />
            <div className="hero-photo-caption">
              <div>
                <div className="hero-caption-label">
                  Current All-DSP No. 1 Song · {data.scope === "tanzanian" ? "Tanzanian Artists" : "All Releases in TZ"}
                </div>
                <div className="hero-caption-title">
                  {data.highlights.numberOneSong
                    ? `#1 ${data.highlights.numberOneSong.display_title} — ${data.highlights.numberOneSong.display_artist}`
                    : "Dar es Salaam Live Performance · Bongo Charts Editorial"}
                </div>
              </div>
              <Link
                href="/charts/all-dsp/songs"
                style={{
                  fontFamily: "var(--font-mono), monospace",
                  fontSize: "0.72rem",
                  color: "#7FB7FF",
                  whiteSpace: "nowrap",
                }}
              >
                Full Top 100 →
              </Link>
            </div>
          </div>
        </div>
      </section>

      <main className="page-shell">
        {/* 2. FEATURED CHARTS SECTION */}
        <section className="section-block" id="featured-charts-section">
          <div className="section-rule-header cobalt-rule">
            <div>
              <p className="section-kicker">
                Reporting Period {data.edition.reporting_start} to {data.edition.reporting_end}
              </p>
              <h2 className="section-heading">
                {selectedSource === "all-dsp"
                  ? "Flagship All-DSP Rankings"
                  : `${activeDspPreview?.dsp.name || ""} Tanzania Rankings`}
              </h2>
            </div>

            <div className="scope-toggle" role="group" aria-label="Chart Eligibility Scope">
              <button
                type="button"
                id="home-scope-tz"
                className={`scope-btn ${data.scope === "tanzanian" ? "active" : ""}`}
                onClick={() => handleScopeSwitch("tanzanian")}
              >
                Tanzanian Artists
              </button>
              <button
                type="button"
                id="home-scope-all"
                className={`scope-btn ${data.scope === "all_tz" ? "active" : ""}`}
                onClick={() => handleScopeSwitch("all_tz")}
              >
                All Charting in TZ
              </button>
            </div>
          </div>

          {/* Interactive DSP Selector */}
          <div className="dsp-selector-strip" id="individual-dsp-explorer">
            <div className="dsp-selector-pills" role="tablist" aria-label="Platform Ranking Preview Selector">
              <button
                type="button"
                id="selector-all-dsp"
                role="tab"
                aria-selected={selectedSource === "all-dsp"}
                className={`dsp-switch-btn ${selectedSource === "all-dsp" ? "active" : ""}`}
                onClick={() => setSelectedSource("all-dsp")}
              >
                <DspLogo slug="all_dsp" size={15} />
                All-DSP Aggregate (All Platforms)
              </button>

              {data.nav.enabledDsps.map((dsp) => (
                <button
                  key={dsp.route_slug}
                  type="button"
                  id={`selector-dsp-${dsp.route_slug}`}
                  role="tab"
                  aria-selected={selectedSource === dsp.route_slug}
                  className={`dsp-switch-btn ${selectedSource === dsp.route_slug ? "active" : ""}`}
                  onClick={() => setSelectedSource(dsp.route_slug)}
                >
                  <DspLogo slug={dsp.dsp_slug} size={15} />
                  {dsp.name}
                </button>
              ))}
            </div>

            <span className="mono-stat" style={{ fontSize: "0.75rem" }}>
              {selectedSource === "all-dsp"
                ? "Normalized platform-weighted composite score"
                : `Platform-native ${activeDspPreview?.dsp.name} Tanzania metrics`}
            </span>
          </div>

          {/* 3 Prominent Chart Preview Columns */}
          <div className="featured-charts-grid">
            {/* Column 1: Top 100 Songs */}
            <article className="featured-column">
              <div className="featured-col-head">
                <div>
                  {selectedSource === "all-dsp" ? (
                    <span className="flagship-badge">ALL PLATFORMS</span>
                  ) : (
                    <span className="status-badge status-operational">
                      {activeDspPreview?.dsp.name} TZ
                    </span>
                  )}
                  <h3 className="featured-col-title">
                    {selectedSource === "all-dsp"
                      ? "All-DSP Top 100 Songs"
                      : `${activeDspPreview?.dsp.name} Top 100 Songs`}
                  </h3>
                </div>
              </div>

              <ol className="featured-list">
                {previewSongs.slice(0, 8).map((entry) => (
                  <li
                    key={`${entry.chart_slug}-${entry.rank}`}
                    className={`featured-item ${entry.rank === 1 ? "is-leader" : ""}`}
                  >
                    <span className="featured-rank">{entry.rank}</span>
                    {entry.artwork_url ? (
                      <img
                        src={entry.artwork_url}
                        alt={entry.display_title}
                        className="featured-thumb"
                        loading="lazy"
                      />
                    ) : (
                      <div className="featured-thumb artwork-monogram" style={{ fontSize: "1rem" }}>
                        {getInitials(entry.display_title)}
                      </div>
                    )}
                    <div className="featured-meta">
                      <Link href={songsHref} className="featured-entry-title">
                        {entry.display_title}
                      </Link>
                      {entry.primary_artist_id ? (
                        <Link
                          href={`/artists/${entry.primary_artist_id}`}
                          className="featured-entry-sub artist-link"
                        >
                          {entry.display_artist}
                        </Link>
                      ) : (
                        <span className="featured-entry-sub">{entry.display_artist}</span>
                      )}
                    </div>
                    <span className="featured-metric">
                      {formatPreviewMetric(entry, selectedSource)}
                    </span>
                  </li>
                ))}
              </ol>

              <div className="featured-col-foot">
                <Link href={songsHref} className="featured-more-link">
                  View Full Top 100 Songs →
                </Link>
              </div>
            </article>

            {/* Column 2: Top 50 Albums / EPs */}
            <article className="featured-column">
              <div className="featured-col-head">
                <div>
                  {selectedSource === "all-dsp" ? (
                    <span className="flagship-badge">ALL PLATFORMS</span>
                  ) : (
                    <span className="status-badge status-operational">
                      {activeDspPreview?.dsp.name} TZ
                    </span>
                  )}
                  <h3 className="featured-col-title">
                    {selectedSource === "all-dsp"
                      ? "All-DSP Top 50 Albums"
                      : `${activeDspPreview?.dsp.name} Top 50 Albums`}
                  </h3>
                </div>
              </div>

              {!albumsSupported ? (
                <div className="empty-state" style={{ padding: "44px 22px", flex: 1 }}>
                  <h3 style={{ fontSize: "1.25rem" }}>Category Not Published by {activeDspPreview?.dsp.name}</h3>
                  <p style={{ fontSize: "0.85rem", marginTop: 8 }}>
                    {activeDspPreview?.dsp.unavailable_metrics_note}
                  </p>
                  <div style={{ marginTop: 18 }}>
                    <Link href="/charts/all-dsp/albums" className="btn btn-outline">
                      View All-DSP Top 50 Albums →
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  <ol className="featured-list">
                    {previewAlbums.slice(0, 8).map((entry) => (
                      <li
                        key={`${entry.chart_slug}-${entry.rank}`}
                        className={`featured-item ${entry.rank === 1 ? "is-leader" : ""}`}
                      >
                        <span className="featured-rank">{entry.rank}</span>
                        {entry.artwork_url ? (
                          <img
                            src={entry.artwork_url}
                            alt={entry.display_title}
                            className="featured-thumb"
                            loading="lazy"
                          />
                        ) : (
                          <div
                            className="featured-thumb artwork-monogram"
                            style={{ fontSize: "1rem" }}
                          >
                            {getInitials(entry.display_title)}
                          </div>
                        )}
                        <div className="featured-meta">
                          <Link
                            href={`/albums/${entry.canonical_id}`}
                            className="featured-entry-title"
                          >
                            {entry.display_title}
                          </Link>
                          {entry.primary_artist_id ? (
                            <Link
                              href={`/artists/${entry.primary_artist_id}`}
                              className="featured-entry-sub artist-link"
                            >
                              {entry.display_artist}
                            </Link>
                          ) : (
                            <span className="featured-entry-sub">{entry.display_artist}</span>
                          )}
                        </div>
                        <span className="featured-metric">
                          {formatPreviewMetric(entry, selectedSource)}
                        </span>
                      </li>
                    ))}
                  </ol>

                  <div className="featured-col-foot">
                    <Link href={albumsHref} className="featured-more-link">
                      View Full Top 50 Albums / EPs →
                    </Link>
                  </div>
                </>
              )}
            </article>

            {/* Column 3: Top 50 Artists */}
            <article className="featured-column">
              <div className="featured-col-head">
                <div>
                  {selectedSource === "all-dsp" ? (
                    <span className="flagship-badge">ALL PLATFORMS</span>
                  ) : (
                    <span className="status-badge status-operational">
                      {activeDspPreview?.dsp.name} TZ
                    </span>
                  )}
                  <h3 className="featured-col-title">
                    {selectedSource === "all-dsp"
                      ? "All-DSP Top 50 Artists"
                      : `${activeDspPreview?.dsp.name} Top 50 Artists`}
                  </h3>
                </div>
              </div>

              <ol className="featured-list">
                {previewArtists.slice(0, 8).map((entry) => (
                  <li
                    key={`${entry.chart_slug}-${entry.rank}`}
                    className={`featured-item ${entry.rank === 1 ? "is-leader" : ""}`}
                  >
                    <span className="featured-rank">{entry.rank}</span>
                    {entry.artwork_url ? (
                      <img
                        src={entry.artwork_url}
                        alt={entry.display_title}
                        className="featured-thumb artist-round"
                        loading="lazy"
                      />
                    ) : (
                      <div
                        className="featured-thumb artist-round artwork-monogram"
                        style={{ fontSize: "1rem" }}
                      >
                        {getInitials(entry.display_title)}
                      </div>
                    )}
                    <div className="featured-meta">
                      <Link
                        href={`/artists/${entry.canonical_id}`}
                        className="featured-entry-title"
                      >
                        {entry.display_title}
                      </Link>
                      <span className="featured-entry-sub">{entry.display_artist}</span>
                    </div>
                    <span className="featured-metric">
                      {entry.total_points.toFixed(1)} pts
                    </span>
                  </li>
                ))}
              </ol>

              <div className="featured-col-foot">
                <Link href={artistsHref} className="featured-more-link">
                  View Full Top 50 Artists →
                </Link>
              </div>
            </article>
          </div>
        </section>

        {/* 3. CHART HIGHLIGHTS SECTION */}
        <section className="section-block" aria-label="Chart Highlights">
          <div className="section-rule-header">
            <div>
              <p className="section-kicker">Edition Snapshot · Verified Data Only</p>
              <h2 className="section-heading">Chart Highlights</h2>
            </div>
            <Link href="/methodology" className="featured-more-link">
              Scoring &amp; Historical Rules →
            </Link>
          </div>

          <div className="highlights-grid">
            {/* Current No. 1 Song */}
            <div className="highlight-feature">
              <span className="highlight-label">Current No. 1 Song</span>
              {data.highlights.numberOneSong ? (
                <>
                  <div className="highlight-body">
                    {data.highlights.numberOneSong.artwork_url && (
                      <img
                        src={data.highlights.numberOneSong.artwork_url}
                        alt={data.highlights.numberOneSong.display_title}
                        className="highlight-art"
                      />
                    )}
                    <div>
                      <div className="highlight-title">
                        {data.highlights.numberOneSong.display_title}
                      </div>
                      <div className="highlight-sub">
                        {data.highlights.numberOneSong.display_artist}
                      </div>
                    </div>
                  </div>
                  <div className="highlight-foot">
                    {data.highlights.numberOneSong.total_points.toFixed(1)} Aggregate Pts ·{" "}
                    {data.highlights.numberOneSong.dsp_count} Active DSPs
                  </div>
                </>
              ) : (
                <p className="highlight-sub">No song data available.</p>
              )}
            </div>

            {/* Current No. 1 Album */}
            <div className="highlight-feature">
              <span className="highlight-label">Current No. 1 Album / EP</span>
              {data.highlights.numberOneAlbum ? (
                <>
                  <div className="highlight-body">
                    {data.highlights.numberOneAlbum.artwork_url && (
                      <img
                        src={data.highlights.numberOneAlbum.artwork_url}
                        alt={data.highlights.numberOneAlbum.display_title}
                        className="highlight-art"
                      />
                    )}
                    <div>
                      <Link
                        href={`/albums/${data.highlights.numberOneAlbum.canonical_id}`}
                        className="highlight-title"
                      >
                        {data.highlights.numberOneAlbum.display_title}
                      </Link>
                      <div className="highlight-sub">
                        {data.highlights.numberOneAlbum.display_artist}
                      </div>
                    </div>
                  </div>
                  <div className="highlight-foot">
                    {data.highlights.numberOneAlbum.total_points.toFixed(1)} Aggregate Pts · Peak #
                    {data.highlights.numberOneAlbum.peak_rank}
                  </div>
                </>
              ) : (
                <p className="highlight-sub">No album data available.</p>
              )}
            </div>

            {/* Current No. 1 Artist */}
            <div className="highlight-feature">
              <span className="highlight-label">Current No. 1 Artist</span>
              {data.highlights.numberOneArtist ? (
                <>
                  <div className="highlight-body">
                    {data.highlights.numberOneArtist.artwork_url && (
                      <img
                        src={data.highlights.numberOneArtist.artwork_url}
                        alt={data.highlights.numberOneArtist.display_title}
                        className="highlight-art"
                        style={{ borderRadius: "50%" }}
                      />
                    )}
                    <div>
                      <Link
                        href={`/artists/${data.highlights.numberOneArtist.canonical_id}`}
                        className="highlight-title"
                      >
                        {data.highlights.numberOneArtist.display_title}
                      </Link>
                      <div className="highlight-sub">
                        {data.highlights.numberOneArtist.display_artist}
                      </div>
                    </div>
                  </div>
                  <div className="highlight-foot">
                    {data.highlights.numberOneArtist.total_points.toFixed(1)} Artist Index Pts
                  </div>
                </>
              ) : (
                <p className="highlight-sub">No artist data available.</p>
              )}
            </div>

            {/* Most Consistently Charting Artist */}
            <div className="highlight-feature">
              <span className="highlight-label">Most Consistently Charting Artist</span>
              {data.highlights.mostConsistentArtist ? (
                <>
                  <div className="highlight-body">
                    {data.highlights.mostConsistentArtist.artwork_url && (
                      <img
                        src={data.highlights.mostConsistentArtist.artwork_url}
                        alt={data.highlights.mostConsistentArtist.display_title}
                        className="highlight-art"
                        style={{ borderRadius: "50%" }}
                      />
                    )}
                    <div>
                      <Link
                        href={`/artists/${data.highlights.mostConsistentArtist.canonical_id}`}
                        className="highlight-title"
                      >
                        {data.highlights.mostConsistentArtist.display_title}
                      </Link>
                      <div className="highlight-sub">
                        {data.highlights.mostConsistentArtist.display_artist}
                      </div>
                    </div>
                  </div>
                  <div className="highlight-foot">
                    Ranked #{data.highlights.mostConsistentArtist.rank} ·{" "}
                    {data.highlights.mostConsistentArtist.dsp_count} Platforms Active
                  </div>
                </>
              ) : (
                <p className="highlight-sub">No artist catalog data.</p>
              )}
            </div>

            {/* Biggest Song Riser */}
            <div className="highlight-feature">
              <span className="highlight-label">Biggest Song Riser</span>
              {data.highlights.biggestRiser ? (
                <>
                  <div>
                    <div className="highlight-title">
                      {data.highlights.biggestRiser.display_title}
                    </div>
                    <div className="highlight-sub">
                      {data.highlights.biggestRiser.display_artist}
                    </div>
                  </div>
                  <div className="highlight-foot">
                    ▲ +{data.highlights.biggestRiser.movement_delta} spots to #
                    {data.highlights.biggestRiser.rank}
                  </div>
                </>
              ) : (
                <>
                  <p className="highlight-sub">
                    Inaugural baseline edition — movement comparison activates once a second weekly
                    snapshot is finalized.
                  </p>
                  <div className="highlight-foot">Historical integrity enforced (no synthetic deltas)</div>
                </>
              )}
            </div>

            {/* Biggest Song Fall */}
            <div className="highlight-feature">
              <span className="highlight-label">Biggest Song Fall</span>
              {data.highlights.biggestFall ? (
                <>
                  <div>
                    <div className="highlight-title">
                      {data.highlights.biggestFall.display_title}
                    </div>
                    <div className="highlight-sub">
                      {data.highlights.biggestFall.display_artist}
                    </div>
                  </div>
                  <div className="highlight-foot">
                    ▼ {data.highlights.biggestFall.movement_delta} spots to #
                    {data.highlights.biggestFall.rank}
                  </div>
                </>
              ) : (
                <>
                  <p className="highlight-sub">
                    Inaugural baseline edition — rank drop tracking requires a prior published period.
                  </p>
                  <div className="highlight-foot">Historical integrity enforced</div>
                </>
              )}
            </div>

            {/* New Entries */}
            <div className="highlight-feature" style={{ gridColumn: "span 2" }}>
              <span className="highlight-label">New Entries</span>
              {data.highlights.newEntries.length > 0 ? (
                <>
                  <div className="dsp-pills" style={{ marginTop: 4 }}>
                    {data.highlights.newEntries.map((ne) => (
                      <span key={ne.canonical_id} className="dsp-pill">
                        #{ne.rank} {ne.display_title} — {ne.main_artist}
                      </span>
                    ))}
                  </div>
                  <div className="highlight-foot">
                    Debuting in this edition compared against previous reporting period
                  </div>
                </>
              ) : (
                <>
                  <p className="highlight-sub">
                    All {data.featured.songs.length > 0 ? "100" : "0"} ranked songs establish the
                    baseline snapshot for Period {data.edition.period_key}. Debut badges appear only
                    against prior archived editions.
                  </p>
                  <div className="highlight-foot">
                    Edition Status: {data.edition.edition_status.toUpperCase()}
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* 4. DSP OVERVIEW SECTION */}
        <section className="section-block" id="dsp-overview-section" aria-label="DSP Integration Overview">
          <div className="section-rule-header">
            <div>
              <p className="section-kicker">Centralized Platform Registry · Live Verification Status</p>
              <h2 className="section-heading">Supported &amp; Audited DSP Identities</h2>
            </div>
            <Link href="/methodology#dsp-registry-table" className="featured-more-link">
              Full Verification Audit →
            </Link>
          </div>

          <div className="dsp-overview-track">
            {data.nav.allDsps.map((dsp) => {
              const isOp = dsp.status === "operational";
              const isPartial = dsp.status === "partial";
              return (
                <div
                  key={dsp.dsp_slug}
                  className={`dsp-overview-item ${isOp ? "is-operational" : ""}`}
                >
                  <div>
                    <div className="dsp-overview-top">
                      <div className="dsp-name-lockup">
                        <span className="dsp-icon-box">
                          <DspLogo slug={dsp.dsp_slug} size={17} />
                        </span>
                        <span>{dsp.name}</span>
                      </div>

                      <span
                        className={`status-badge ${
                          isOp
                            ? "status-operational"
                            : isPartial
                            ? "status-partial"
                            : "status-unsupported"
                        }`}
                      >
                        {isOp ? "Verified" : isPartial ? "Partial" : "Unverified"}
                      </span>
                    </div>

                    <p className="dsp-cats-line" style={{ marginTop: 10 }}>
                      <strong>Categories: </strong>
                      {isOp && dsp.supported_categories.length > 0
                        ? dsp.supported_categories
                            .map((c) =>
                              c === "songs"
                                ? "Top 100 Songs"
                                : c === "albums"
                                ? "Top 50 Albums/EPs"
                                : "Top 50 Artists"
                            )
                            .join(" · ")
                        : isPartial
                        ? "Catalog oEmbed Only (API Credentials Required)"
                        : "Not Enabled (No Verified TZ Feed)"}
                    </p>
                  </div>

                  <div>
                    {isOp && dsp.supported_categories.length > 0 && (
                      <div style={{ marginBottom: 8 }}>
                        <Link
                          href={`/charts/dsp/${dsp.route_slug}/${dsp.supported_categories[0]}`}
                          className="featured-more-link"
                          style={{ fontSize: "0.84rem" }}
                        >
                          Open {dsp.name} Charts →
                        </Link>
                      </div>
                    )}
                    <div className="dsp-sync-line">
                      {isOp
                        ? `Last Sync: ${formatSyncTimestamp(dsp.last_sync_at)}`
                        : dsp.error_status || "Excluded from rankings"}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <Footer enabledDsps={data.nav.enabledDsps} />
    </>
  );
}
