"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { normalizeArtistName } from "@/lib/normalize";
import { AdSlot } from "./AdSlot";
import { BackButton } from "./BackButton";
import { AnimatedBreakdownDrawer } from "./motion/AnimatedBreakdownDrawer";
import { useChartEntrance } from "@/lib/motion/useChartEntrance";

export interface OfficialChartRowItem {
  id: string;
  rank: number;
  title: string;
  artist?: string;
  artworkUrl?: string | null;
  href?: string | null;
  movementType: "up" | "down" | "same" | "new" | "re-entry" | "inaugural";
  movementDelta?: number | null;
  lastWeekRank?: number | null;
  peakRank?: number | null;
  periodsOnChart?: number | null;
  periodUnit?: string;
  metricBadge?: string | null;
  metricSubLabel?: string | null;
  totalViewsLabel?: string | null;
  dailyViewsLabel?: string | null;
  dailyViewsSubLabel?: string | null;
  firstEntryDate?: string | null;
  isArtistChart?: boolean;
}

interface OfficialChartListProps {
  title: string;
  subtitle?: string;
  description?: string;
  dateLabel: string;
  adPrefix: string;
  entries: OfficialChartRowItem[];
  emptyMessage?: string;
  showArtistViewsColumns?: boolean;
  singleMetricColHeader?: string | null;
  hideHistoryColumns?: boolean;
  artistSlugMap?: Record<string, string>;
  backHref?: string;
}

function getInitials(text: string): string {
  return text
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase();
}

export function OfficialChartList({
  title,
  subtitle,
  description,
  dateLabel,
  adPrefix,
  entries,
  emptyMessage = "No chart entries available yet.",
  showArtistViewsColumns = false,
  singleMetricColHeader = null,
  hideHistoryColumns = false,
  artistSlugMap,
  backHref = "/charts",
}: OfficialChartListProps) {
  const chartSectionRef = useRef<HTMLElement>(null);
  const [viewMode] = useState<"list" | "cards">("list");
  const [expandedId] = useState<string | null>(null);
  const isAllTimeLayout = hideHistoryColumns && Boolean(singleMetricColHeader);

  useChartEntrance(chartSectionRef, `${title}:${dateLabel}`);

  const renderMovement = (entry: OfficialChartRowItem) => {
    if (entry.movementType === "inaugural") {
      return <span className="oc-move-badge oc-move-same" title="Inaugural">—</span>;
    }
    if (entry.movementType === "new") {
      return <span className="oc-move-badge oc-move-new" title="New entry">NEW</span>;
    }
    if (entry.movementType === "re-entry") {
      return <span className="oc-move-badge oc-move-re" title="Re-entry">RE</span>;
    }
    if (entry.movementType === "up") {
      return (
        <span className="oc-move-badge oc-move-up" title="Up">
          <span className="oc-tri oc-tri-up" aria-hidden="true" />
        </span>
      );
    }
    if (entry.movementType === "down") {
      return (
        <span className="oc-move-badge oc-move-down" title="Down">
          <span className="oc-tri oc-tri-down" aria-hidden="true" />
        </span>
      );
    }
    return (
      <span className="oc-move-badge oc-move-same" title="Unchanged">
        <span className="oc-tri oc-tri-same" aria-hidden="true" />
      </span>
    );
  };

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

  return (
    <section
      ref={chartSectionRef}
      className={`oc-chart-section tt-single-chart-page ${viewMode === "cards" ? "oc-cards-mode" : "oc-list-mode"}${showArtistViewsColumns ? " tt-with-view-cols" : isAllTimeLayout ? " tt-all-time-cols" : singleMetricColHeader ? " tt-with-single-metric-col" : ""}`}
    >
      {/* TurnTable-Style Centered Two-Line Header + Date Bar */}
      <div className="tt-page-header">
        <BackButton fallbackHref={backHref} />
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
            disabled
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
            disabled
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

        {(description || subtitle) && (
          <p className="tt-page-subtitle">{description || subtitle}</p>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="panel" style={{ padding: 36, textAlign: "center" }}>
          <p style={{ color: "var(--ink-soft)", margin: 0 }}>{emptyMessage}</p>
        </div>
      ) : (
        <div className="oc-chart-items tt-chart-table">
          <div className="tt-table-head" aria-hidden="true">
            <span>Rank</span>
            <span>Entry</span>
            {showArtistViewsColumns ? (
              <>
                <span className="tt-col-num tt-col-views-head">Total Views</span>
                <span className="tt-col-num tt-col-daily-head">Daily Views</span>
              </>
            ) : singleMetricColHeader ? (
              <span className="tt-col-num">{singleMetricColHeader}</span>
            ) : null}
            {!isAllTimeLayout && (
              <>
                <span className={`tt-col-num${showArtistViewsColumns || singleMetricColHeader ? " tt-col-hide-mobile" : ""}`}>Last Wk</span>
                <span className={`tt-col-num${showArtistViewsColumns || singleMetricColHeader ? " tt-col-hide-mobile" : ""}`}>WoC</span>
                <span className={`tt-col-num${showArtistViewsColumns || singleMetricColHeader ? " tt-col-hide-mobile" : ""}`}>Peak</span>
              </>
            )}
          </div>
          {entries.map((entry, idx) => {
            const isExpanded = expandedId === entry.id;
            const showAdAfter = (idx + 1) % 10 === 0 && idx + 1 < entries.length;

            return (
              <React.Fragment key={entry.id}>
                <article
                  className={`oc-chart-item ${entry.rank === 1 ? "oc-chart-item-no1" : ""}`}
                >
                  <div className="oc-item-content">
                    {/* Position + Movement + Artwork */}
                    <div className="oc-position">
                      <div className="oc-rank-col">
                        <span className="oc-rank-num">{entry.rank}</span>
                        {renderMovement(entry)}
                      </div>
                      <div className="oc-artwork-wrap">
                        {entry.artworkUrl ? (
                          <>
                            <img
                              src={entry.artworkUrl}
                              alt={entry.title}
                              className="oc-artwork-small"
                              loading="lazy"
                            />
                            <img
                              src={entry.artworkUrl}
                              alt={entry.title}
                              className="oc-artwork-large"
                              loading="lazy"
                            />
                          </>
                        ) : (
                          <>
                            <div className="oc-artwork-small oc-artwork-fallback">
                              {getInitials(entry.title)}
                            </div>
                            <div className="oc-artwork-large oc-artwork-fallback">
                              {getInitials(entry.title)}
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Description + Stats */}
                    <div className="oc-description">
                      <div className="oc-title-row">
                        {entry.isArtistChart && artistSlugMap?.[normalizeArtistName(entry.title)] ? (
                          <Link
                            href={`/artists/${artistSlugMap[normalizeArtistName(entry.title)]}`}
                            className="oc-name oc-profile-link"
                          >
                            {entry.title}
                          </Link>
                        ) : entry.href ? (
                          <a
                            href={entry.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="oc-name"
                          >
                            {entry.title}
                          </a>
                        ) : (
                          <span className="oc-name">{entry.title}</span>
                        )}
                      </div>

                      {!entry.isArtistChart && entry.artist && (
                        <div className="oc-artist">
                          {(() => {
                            const lead = entry.artist.split(/\s*(?:feat\.?|ft\.?|featuring|,|&|\bx\b)\s*/i)[0]?.trim() || "";
                            const slug = lead ? artistSlugMap?.[normalizeArtistName(lead)] : undefined;
                            if (slug && entry.artist.startsWith(lead)) {
                              const rest = entry.artist.slice(lead.length);
                              return (
                                <>
                                  <Link href={`/artists/${slug}`} className="oc-profile-link">
                                    {lead}
                                  </Link>
                                  {rest}
                                </>
                              );
                            }
                            return entry.artist;
                          })()}
                        </div>
                      )}

                      {!isAllTimeLayout && (
                        <div className="oc-stats-row">
                          <ol className="oc-stats-list">
                            <li className="oc-stat-chip">
                              <span>LW:</span>
                              <span className="oc-stat-val">
                                {entry.lastWeekRank != null ? entry.lastWeekRank : "—"}
                              </span>
                            </li>
                            {entry.peakRank != null && (
                              <li className="oc-stat-chip">
                                <span>Peak:</span>
                                <span className="oc-stat-val">{entry.peakRank}</span>
                              </li>
                            )}
                            {entry.periodsOnChart != null && (
                              <li className="oc-stat-chip">
                                <span>{entry.periodUnit || "Weeks"}:</span>
                                <span className="oc-stat-val">{entry.periodsOnChart}</span>
                              </li>
                            )}
                          </ol>
                        </div>
                      )}
                    </div>

                    {/* Optional Total Views (& Daily Views) column(s) */}
                    {showArtistViewsColumns ? (
                      <>
                        <div className="tt-metric-col tt-col-views">
                          {entry.totalViewsLabel ?? "—"}
                        </div>
                        <div
                          className={`tt-metric-col tt-col-daily-views${
                            entry.dailyViewsLabel?.startsWith("+") ? " tt-col-daily-pos" : ""
                          }`}
                        >
                          {entry.dailyViewsLabel ?? "—"}
                        </div>
                      </>
                    ) : singleMetricColHeader ? (
                      <div className="tt-metric-col tt-col-single-metric">
                        {entry.totalViewsLabel ?? entry.metricBadge ?? "—"}
                      </div>
                    ) : null}

                    {/* Dedicated Desktop Columns: Last Wk, WoC, Peak */}
                    {!isAllTimeLayout && (
                      <>
                        <div className={`tt-metric-col tt-col-lw${showArtistViewsColumns || singleMetricColHeader ? " tt-col-hide-mobile" : ""}`}>
                          {entry.movementType === "new" ? (
                            <span className="tt-new-star" title="New entry" aria-label="New entry">★</span>
                          ) : entry.lastWeekRank != null ? (
                            entry.lastWeekRank
                          ) : (
                            "—"
                          )}
                        </div>
                        <div className={`tt-metric-col tt-col-woc${showArtistViewsColumns || singleMetricColHeader ? " tt-col-hide-mobile" : ""}`}>
                          {entry.periodsOnChart != null ? entry.periodsOnChart : "—"}
                        </div>
                        <div className={`tt-metric-col tt-col-peak${showArtistViewsColumns || singleMetricColHeader ? " tt-col-hide-mobile" : ""}`}>
                          {entry.peakRank != null ? entry.peakRank : "—"}
                        </div>
                      </>
                    )}
                  </div>

                  <AnimatedBreakdownDrawer isOpen={isExpanded}>
                    {entry.peakRank != null && (
                      <div className="breakdown-chip">
                        <span style={{ color: "var(--ink-soft)" }}>Peak Position</span>
                        <strong>#{entry.peakRank}</strong>
                      </div>
                    )}
                    {entry.firstEntryDate && (
                      <div className="breakdown-chip">
                        <span style={{ color: "var(--ink-soft)" }}>First Entry</span>
                        <strong>{entry.firstEntryDate}</strong>
                      </div>
                    )}
                    {entry.periodsOnChart != null && (
                      <div className="breakdown-chip">
                        <span style={{ color: "var(--ink-soft)" }}>
                          {entry.periodUnit || "Weeks"} on Chart
                        </span>
                        <strong>{entry.periodsOnChart}</strong>
                      </div>
                    )}
                  </AnimatedBreakdownDrawer>
                </article>

                {showAdAfter && (
                  <div className="oc-ad-span">
                    <AdSlot
                      slotId={`${adPrefix}-infeed-${idx + 1}`}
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
  );
}
