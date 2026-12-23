"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GlobalNav } from "./GlobalNav";
import { Footer } from "./Footer";
import { DspLogo } from "./DspIcons";
import { AdSlot } from "./AdSlot";
import { ChartSidebar } from "./ChartSidebar";
import { ShareButton } from "./sharing/ShareButton";
import { BackButton } from "./BackButton";
import type { ChartCategorySlug, DspIntegrationRecord } from "@/lib/dsp-registry";
import type {
  ChartEditionInfo,
  ChartScope,
  HydratedChartEntry,
  PeriodType,
} from "@/lib/queries";

interface ChartTablePageProps {
  mode: "all-dsp" | "individual-dsp";
  category: ChartCategorySlug;
  dsp?: DspIntegrationRecord;
  title: string;
  subtitle: string;
  basePath: string;
  periodType: PeriodType;
  scope: ChartScope;
  edition: ChartEditionInfo;
  availableEditions: ChartEditionInfo[];
  entries: HydratedChartEntry[];
  nav: {
    enabledDsps: DspIntegrationRecord[];
    pendingMatches: number;
  };
}

const CATEGORY_TITLES: Record<ChartCategorySlug, string> = {
  songs: "Top 100 Songs",
  albums: "Top 50 Albums / EPs",
  artists: "Top 50 Artists",
};

function getInitials(text: string): string {
  return text
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase();
}

function formatNumber(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

export function ChartTablePage({
  mode,
  category,
  dsp,
  title,
  subtitle,
  basePath,
  periodType,
  scope,
  edition,
  availableEditions,
  entries,
  nav,
}: ChartTablePageProps) {
  const router = useRouter();
  const [query] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "cards">("list");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.display_title.toLowerCase().includes(q) ||
        e.display_artist.toLowerCase().includes(q)
    );
  }, [entries, query]);

  const buildUrl = (next: {
    period?: PeriodType;
    edition?: string;
    scope?: ChartScope;
  }) => {
    const params = new URLSearchParams();
    params.set("period", next.period ?? periodType);
    if (next.edition) params.set("edition", next.edition);
    params.set("scope", next.scope ?? scope);
    return `${basePath}?${params.toString()}`;
  };

  const renderMovement = (entry: HydratedChartEntry) => {
    if (!edition.has_prior_edition || entry.movement_type === "inaugural") {
      return <span className="oc-move-badge oc-move-same" title="Inaugural edition">—</span>;
    }
    if (entry.movement_type === "new") {
      return <span className="oc-move-badge oc-move-new" title="New entry">NEW</span>;
    }
    if (entry.movement_type === "re-entry") {
      return <span className="oc-move-badge oc-move-re" title="Re-entry">RE</span>;
    }
    const delta = entry.movement_delta ?? 0;
    if (delta > 0) {
      return (
        <span className="oc-move-badge oc-move-up" title={`Up ${delta}`}>
          <span className="oc-tri oc-tri-up" aria-hidden="true" />
          <span>{delta}</span>
        </span>
      );
    }
    if (delta < 0) {
      return (
        <span className="oc-move-badge oc-move-down" title={`Down ${Math.abs(delta)}`}>
          <span className="oc-tri oc-tri-down" aria-hidden="true" />
          <span>{Math.abs(delta)}</span>
        </span>
      );
    }
    return (
      <span className="oc-move-badge oc-move-same" title="Unchanged position">
        <span className="oc-tri oc-tri-same" aria-hidden="true" />
      </span>
    );
  };

  const getNativeMetricLabel = (entry: HydratedChartEntry): string | null => {
    if (mode === "all-dsp") {
      return `${entry.total_points.toFixed(1)} pts`;
    }
    if (dsp?.dsp_slug === "youtube") {
      const yt = entry.dsp_breakdown.youtube;
      if (yt?.streams && yt.streams > 0) {
        return yt.trendingRank != null
          ? `${formatNumber(yt.streams)} views`
          : `${formatNumber(yt.streams)} weekly views`;
      }
    }
    if (dsp?.dsp_slug === "spotify") {
      const sp = entry.dsp_breakdown.spotify as
        | { streams?: number; popularity?: number }
        | undefined;
      if (category === "artists") {
        const listeners = sp?.streams ?? entry.total_points;
        if (listeners && listeners > 0) return `${formatNumber(listeners)} monthly listeners`;
      }
      const streams = sp?.streams ?? entry.total_points;
      if (streams && streams > 0) return `${formatNumber(streams)} streams`;
      const pop = sp?.popularity;
      if (pop && pop > 0) return `Pop ${pop}`;
    }
    if (category === "artists") {
      return `${entry.total_points.toFixed(1)} pts`;
    }
    return null;
  };

  const formatChartDate = (isoDate: string): string => {
    const parsed = new Date(`${isoDate}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return isoDate;
    return parsed.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  };

  const dateLabel =
    periodType === "daily"
      ? `Daily · ${formatChartDate(edition.publication_date)}`
      : periodType === "monthly"
      ? `Monthly · ${edition.period_key}`
      : `Week of ${formatChartDate(edition.publication_date)}`;

  const splitChartTitle = (raw: string): [string, string] => {
    const topMatch = raw.match(/^(.*?)\s+(Top\s+\d+.*)$/i);
    if (topMatch) return [topMatch[1].trim(), topMatch[2].trim()];
    const dashMatch = raw.match(/^(.*?)\s*[–—-]\s*(.+)$/);
    if (dashMatch) return [dashMatch[1].trim(), dashMatch[2].trim()];
    const words = raw.trim().split(/\s+/);
    if (words.length >= 3) {
      return [words.slice(0, -2).join(" "), words.slice(-2).join(" ")];
    }
    return [raw, ""];
  };

  const [titleLine1, titleLine2] = splitChartTitle(title);

  const currentEditionIdx = availableEditions.findIndex(
    (e) => e.period_key === edition.period_key
  );
  const olderEdition =
    currentEditionIdx >= 0 && currentEditionIdx + 1 < availableEditions.length
      ? availableEditions[currentEditionIdx + 1]
      : null;
  const newerEdition =
    currentEditionIdx > 0 ? availableEditions[currentEditionIdx - 1] : null;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav enabledDsps={nav.enabledDsps} />

      <main className="page-shell" style={{ flex: 1 }}>
        <div className="oc-two-col">
          <div className="oc-main-col">
            <section
              className={`oc-chart-section tt-single-chart-page ${
                viewMode === "cards" ? "oc-cards-mode" : "oc-list-mode"
              }`}
            >
              {/* TurnTable-Style Centered Two-Line Header + Date Navigation */}
              <div className="tt-page-header">
                <BackButton />
                <h1 className="tt-page-heading">
                  <span className="tt-heading-white">{titleLine1}</span>
                  {titleLine2 && (
                    <span className="tt-heading-accent">{titleLine2}</span>
                  )}
                </h1>
                <div className="tt-date-wrapper">
                  <button
                    type="button"
                    className="tt-arrow-btn tt-arrow-left"
                    aria-label="Previous edition"
                    disabled={!olderEdition}
                    onClick={() => {
                      if (olderEdition) {
                        router.push(buildUrl({ edition: olderEdition.period_key }));
                      }
                    }}
                  >
                    <svg width="38" height="38" viewBox="0 0 38 38" fill="none" aria-hidden="true">
                      <rect width="38" height="38" rx="19" fill="#333333" />
                      <path
                        d="m21.5 24-5-5 5-5"
                        stroke="#ffffff"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>

                  <div className="tt-date-container">
                    <svg
                      className="tt-calendar-icon"
                      viewBox="0 0 24 24"
                      width="20"
                      height="20"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M17 12h-5v5h5v-5zM16 1v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-1V1h-2zm3 18H5V8h14v11z" />
                    </svg>
                    <p className="tt-date-text">{dateLabel}</p>
                  </div>

                  <button
                    type="button"
                    className="tt-arrow-btn tt-arrow-right"
                    aria-label="Next edition"
                    disabled={!newerEdition}
                    onClick={() => {
                      if (newerEdition) {
                        router.push(buildUrl({ edition: newerEdition.period_key }));
                      }
                    }}
                  >
                    <svg width="38" height="38" viewBox="0 0 38 38" fill="none" aria-hidden="true">
                      <rect width="38" height="38" rx="19" fill="#333333" />
                      <path
                        d="m16.5 24 5-5-5-5"
                        stroke="#ffffff"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>

                <p className="tt-page-subtitle">
                  {subtitle ||
                    `The ${title} reflects Tanzania's biggest ${category} based on verified audio and video streams across official digital streaming platforms, compiled by Bongo Charts.`}
                </p>

                <div className="tt-header-actions">
                  {entries.length > 0 && (
                    <ShareButton
                      variant="toolbar"
                      label="Share Chart"
                      payload={{
                        type: "chart",
                        title,
                        artworkUrl: entries[0]?.artwork_url ?? null,
                        chartName: title,
                        platform: dsp?.name || "All Platforms · Tanzania",
                        periodLabel: dateLabel,
                        topHighlights: entries.slice(0, 3).map((e) => ({
                          rank: e.rank,
                          title: e.display_title,
                          artist: category === "artists" ? undefined : e.display_artist,
                        })),
                        canonicalUrl: buildUrl({}),
                      }}
                    />
                  )}
                  <button
                    type="button"
                    className="oc-view-switcher"
                    onClick={() => setViewMode(viewMode === "list" ? "cards" : "list")}
                  >
                    {viewMode === "list" ? (
                      <>
                        <svg viewBox="0 0 512 512" aria-hidden="true">
                          <path d="M464 224c0-8.8-7.2-16-16-16H64c-8.8 0-16 7.2-16 16v224c0 8.8 7.2 16 16 16h384c8.8 0 16-7.2 16-16V224zm-16-64c35.3 0 64 28.7 64 64v224c0 35.3-28.7 64-64 64H64c-35.3 0-64-28.7-64-64V224c0-35.3 28.7-64 64-64h384zm-8-80c13.3 0 24 10.7 24 24s-10.7 24-24 24H72c-13.3 0-24-10.7-24-24s10.7-24 24-24h368zM392 0c13.3 0 24 10.7 24 24s-10.7 24-24 24H120c-13.3 0-24-10.7-24-24S106.7 0 120 0h272z" />
                        </svg>
                        <span>view as cards</span>
                      </>
                    ) : (
                      <>
                        <svg viewBox="0 0 512 512" aria-hidden="true">
                          <path d="M40 48C26.7 48 16 58.7 16 72v48c0 13.3 10.7 24 24 24h48c13.3 0 24-10.7 24-24V72c0-13.3-10.7-24-24-24H40zm152 16c-17.7 0-32 14.3-32 32s14.3 32 32 32h288c17.7 0 32-14.3 32-32s-14.3-32-32-32H192zm0 160c-17.7 0-32 14.3-32 32s14.3 32 32 32h288c17.7 0 32-14.3 32-32s-14.3-32-32-32H192zm0 160c-17.7 0-32 14.3-32 32s14.3 32 32 32h288c17.7 0 32-14.3 32-32s-14.3-32-32-32H192zM16 232v48c0 13.3 10.7 24 24 24h48c13.3 0 24-10.7 24-24v-48c0-13.3-10.7-24-24-24H40c-13.3 0-24 10.7-24 24zm24 136c-13.3 0-24 10.7-24 24v48c0 13.3 10.7 24 24 24h48c13.3 0 24-10.7 24-24v-48c0-13.3-10.7-24-24-24H40z" />
                        </svg>
                        <span>view as list</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

          {filteredEntries.length === 0 ? (
            <div className="panel" style={{ padding: 36, textAlign: "center" }}>
              <p style={{ color: "var(--ink-soft)", margin: 0 }}>
                No entries match your current filter.
              </p>
            </div>
          ) : (
            <div className="oc-chart-items tt-chart-table">
              <div className="tt-table-head" aria-hidden="true">
                <span>Rank</span>
                <span>Entry</span>
                <span className="tt-col-num">{periodType === "daily" ? "Prev" : "Last Wk"}</span>
                <span className="tt-col-num">{periodType === "daily" ? "DoC" : "WoC"}</span>
                <span className="tt-col-num">Peak</span>
              </div>
              {filteredEntries.map((entry, idx) => {
                const isExpanded = expandedId === entry.id;
                const metricBadge = getNativeMetricLabel(entry);
                const hasBreakdown =
                  mode === "all-dsp" &&
                  (entry.dsp_breakdown.apple_music ||
                    entry.dsp_breakdown.youtube ||
                    entry.dsp_breakdown.shazam ||
                    entry.dsp_breakdown.spotify);
                const showAdAfter = (idx + 1) % 5 === 0 && idx + 1 < filteredEntries.length;

                return (
                  <React.Fragment key={entry.id}>
                    <article
                      className={`oc-chart-item ${
                        entry.rank === 1 ? "oc-chart-item-no1" : ""
                      }`}
                    >
                      <div className="oc-item-content">
                        {/* Rank + Movement + Artwork */}
                        <div className="oc-position">
                          <div className="oc-rank-col">
                            <span className="oc-rank-num">{entry.rank}</span>
                            {renderMovement(entry)}
                          </div>
                          <div className="oc-artwork-wrap">
                            {entry.artwork_url ? (
                              <>
                                <img
                                  src={entry.artwork_url}
                                  alt={entry.display_title}
                                  className="oc-artwork-small"
                                  loading="lazy"
                                />
                                <img
                                  src={entry.artwork_url}
                                  alt={entry.display_title}
                                  className="oc-artwork-large"
                                  loading="lazy"
                                />
                              </>
                            ) : (
                              <>
                                <div className="oc-artwork-small oc-artwork-fallback">
                                  {getInitials(entry.display_title)}
                                </div>
                                <div className="oc-artwork-large oc-artwork-fallback">
                                  {getInitials(entry.display_title)}
                                </div>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Title, Artist & Inline Stats */}
                        <div className="oc-description">
                          <div className="oc-title-row">
                            <span className="oc-name">{entry.display_title}</span>
                          </div>

                          {category !== "artists" && (
                            <div className="oc-artist">{entry.display_artist}</div>
                          )}

                          <div className="oc-stats-row">
                            <ol className="oc-stats-list">
                              <li className="oc-stat-chip">
                                <span>LW:</span>
                                <span className="oc-stat-val">
                                  {edition.has_prior_edition && entry.last_week_rank
                                    ? entry.last_week_rank
                                    : "—"}
                                </span>
                              </li>
                              <li className="oc-stat-chip">
                                <span>Peak:</span>
                                <span className="oc-stat-val">{entry.peak_rank}</span>
                              </li>
                              <li className="oc-stat-chip">
                                <span>Weeks:</span>
                                <span className="oc-stat-val">{entry.weeks_on_chart}</span>
                              </li>
                              {category === "artists" && (
                                <>
                                  <li className="oc-stat-chip">
                                    <span>Songs:</span>
                                    <span className="oc-stat-val">
                                      {entry.dsp_breakdown.chartingSongs ?? 0}
                                    </span>
                                  </li>
                                  <li className="oc-stat-chip">
                                    <span>Albums:</span>
                                    <span className="oc-stat-val">
                                      {entry.dsp_breakdown.chartingAlbums ?? 0}
                                    </span>
                                  </li>
                                </>
                              )}
                            </ol>

                            {metricBadge && (
                              <span className="oc-metric-pill">{metricBadge}</span>
                            )}
                          </div>
                        </div>

                        {/* Dedicated Desktop Columns: Last Wk, WoC, Peak */}
                        <div className="tt-metric-col tt-col-lw">
                          {edition.has_prior_edition && entry.last_week_rank
                            ? entry.last_week_rank
                            : "—"}
                        </div>
                        <div className="tt-metric-col tt-col-woc">
                          {entry.weeks_on_chart}
                        </div>
                        <div className="tt-metric-col tt-col-peak">
                          {entry.peak_rank}
                        </div>

                        {/* Action Buttons: Share */}
                        <div className="oc-row-actions">
                          <ShareButton
                            variant="icon"
                            payload={{
                              type:
                                category === "artists"
                                  ? "artist"
                                  : category === "albums"
                                  ? "album"
                                  : "song",
                              title: entry.display_title,
                              artist:
                                category === "artists" ? undefined : entry.display_artist,
                              artworkUrl: entry.artwork_url,
                              rank: entry.rank,
                              previousRank: edition.has_prior_edition
                                ? entry.last_week_rank
                                : null,
                              peakRank: entry.peak_rank,
                              weeksOnChart: entry.weeks_on_chart,
                              periodUnit: periodType === "daily" ? "Days" : "Weeks",
                              movementType: entry.movement_type,
                              movementDelta: entry.movement_delta,
                              chartName: title,
                              platform: dsp?.name || "All Platforms · Tanzania",
                              periodLabel: dateLabel,
                              metricBadge,
                              chartingSongsCount: entry.dsp_breakdown.chartingSongs ?? null,
                              chartingAlbumsCount: entry.dsp_breakdown.chartingAlbums ?? null,
                              canonicalUrl: `${buildUrl({})}&entry=${entry.rank}`,
                            }}
                          />
                        </div>
                      </div>

                      {/* Expandable Details Drawer */}
                      {isExpanded && (
                        <div className="oc-item-info">
                          <div className="breakdown-chip">
                            <span style={{ color: "var(--ink-soft)" }}>Peak Position</span>
                            <strong>#{entry.peak_rank}</strong>
                          </div>
                          <div className="breakdown-chip">
                            <span style={{ color: "var(--ink-soft)" }}>First Entry Date</span>
                            <strong>{entry.tracking_week || edition.publication_date}</strong>
                          </div>
                          <div className="breakdown-chip">
                            <span style={{ color: "var(--ink-soft)" }}>Weeks on Chart</span>
                            <strong>
                              {entry.weeks_on_chart}{" "}
                              {entry.weeks_on_chart === 1 ? "week" : "weeks"}
                            </strong>
                          </div>

                          {hasBreakdown && entry.dsp_breakdown.apple_music && (
                            <div className="breakdown-chip">
                              <DspLogo slug="apple_music" size={16} />
                              <span>
                                Apple Music{" "}
                                <strong>#{entry.dsp_breakdown.apple_music.rank}</strong>
                              </span>
                            </div>
                          )}
                          {hasBreakdown && entry.dsp_breakdown.youtube && (
                            <div className="breakdown-chip">
                              <DspLogo slug="youtube" size={16} />
                              <span>
                                YouTube <strong>#{entry.dsp_breakdown.youtube.rank}</strong>
                                {entry.dsp_breakdown.youtube.streams
                                  ? ` · ${formatNumber(entry.dsp_breakdown.youtube.streams)} views`
                                  : ""}
                              </span>
                            </div>
                          )}
                          {hasBreakdown && entry.dsp_breakdown.shazam && (
                            <div className="breakdown-chip">
                              <DspLogo slug="shazam" size={16} />
                              <span>
                                Shazam Discovery{" "}
                                <strong>#{entry.dsp_breakdown.shazam.rank}</strong>
                              </span>
                            </div>
                          )}
                          {hasBreakdown && entry.dsp_breakdown.spotify && (
                            <div className="breakdown-chip">
                              <DspLogo slug="spotify" size={16} />
                              <span>
                                Spotify <strong>#{entry.dsp_breakdown.spotify.rank}</strong>
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                    {showAdAfter && (
                      <div className="oc-ad-span">
                        <AdSlot
                          slotId={`chart-infeed-${idx + 1}`}
                          label="Advertisement"
                          variant="in-feed"
                        />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </section>
          </div>
          <ChartSidebar
            defaultDate={edition.publication_date}
            cadence={periodType === "daily" ? "daily" : "weekly"}
          />
        </div>

        <AdSlot slotId="chart-footer-banner" label="Advertisement" format="horizontal" />
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}

