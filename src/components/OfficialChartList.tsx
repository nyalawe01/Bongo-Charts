"use client";

import React, { useState } from "react";
import { AdSlot } from "./AdSlot";
import { ShareButton } from "./sharing/ShareButton";
import type { ShareContentType } from "@/lib/sharing/achievement-engine";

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
  canonicalPath?: string;
  platformLabel?: string;
  contentType?: ShareContentType;
  isAllTime?: boolean;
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
  canonicalPath = "/charts",
  platformLabel = "Bongo Charts · Tanzania",
  contentType,
  isAllTime = false,
}: OfficialChartListProps) {
  const [viewMode, setViewMode] = useState<"list" | "cards">("list");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const resolvedType: ShareContentType =
    contentType || (entries[0]?.isArtistChart ? "artist" : "song");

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
        <span className="oc-move-badge oc-move-up" title={`Up ${entry.movementDelta ?? ""}`}>
          <span className="oc-tri oc-tri-up" aria-hidden="true" />
          {entry.movementDelta ? <span>{entry.movementDelta}</span> : null}
        </span>
      );
    }
    if (entry.movementType === "down") {
      return (
        <span
          className="oc-move-badge oc-move-down"
          title={`Down ${entry.movementDelta ? Math.abs(entry.movementDelta) : ""}`}
        >
          <span className="oc-tri oc-tri-down" aria-hidden="true" />
          {entry.movementDelta ? <span>{Math.abs(entry.movementDelta)}</span> : null}
        </span>
      );
    }
    return (
      <span className="oc-move-badge oc-move-same" title="Unchanged">
        <span className="oc-tri oc-tri-same" aria-hidden="true" />
      </span>
    );
  };

  return (
    <section
      className={`oc-chart-section ${viewMode === "cards" ? "oc-cards-mode" : "oc-list-mode"}`}
    >
      {/* Chart Editorial Intro */}
      <div className="oc-chart-intro">
        <h1 className="oc-chart-intro-title">{title}</h1>
        <p className="oc-chart-intro-date">{dateLabel}</p>
        {description && <p className="oc-chart-intro-desc">{description}</p>}
      </div>

      {/* Sticky Cobalt Header Bar */}
      <div className="oc-sticky-header">
        <div className="oc-title-bar">
          <img
            src="/images/bongo-charts-logo-white.png"
            alt="Bongo Charts"
            className="oc-title-logo"
          />
          <h2 className="oc-title-text">
            <span>{title}</span>
            {subtitle && <span className="oc-title-sub">{subtitle}</span>}
          </h2>
        </div>
      </div>

      {/* Toolbar: Date + Share Chart + List/Cards Switcher */}
      <div className="oc-toolbar">
        <div className="oc-toolbar-date">{dateLabel}</div>
        <div className="oc-toolbar-actions">
          {entries.length > 0 && (
            <ShareButton
              variant="toolbar"
              label="Share Chart"
              payload={{
                type: "chart",
                title,
                artworkUrl: entries[0]?.artworkUrl ?? null,
                chartName: title,
                platform: platformLabel,
                periodLabel: dateLabel,
                isAllTime,
                topHighlights: entries.slice(0, 3).map((e) => ({
                  rank: e.rank,
                  title: e.title,
                  artist: e.isArtistChart ? undefined : e.artist,
                })),
                canonicalUrl: canonicalPath,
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

      {entries.length === 0 ? (
        <div className="panel" style={{ padding: 36, textAlign: "center" }}>
          <p style={{ color: "var(--ink-soft)", margin: 0 }}>{emptyMessage}</p>
        </div>
      ) : (
        <div className="oc-chart-items tt-chart-table">
          <div className="tt-table-head" aria-hidden="true">
            <span>Rank</span>
            <span>Entry</span>
            <span className="tt-col-num">Last Wk</span>
            <span className="tt-col-num">WoC</span>
            <span className="tt-col-num">Peak</span>
          </div>
          {entries.map((entry, idx) => {
            const isExpanded = expandedId === entry.id;
            const showAdAfter = (idx + 1) % 5 === 0 && idx + 1 < entries.length;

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
                        {entry.href ? (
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
                        <div className="oc-artist">{entry.artist}</div>
                      )}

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

                        {entry.metricBadge && (
                          <span className="oc-metric-pill" title={entry.metricSubLabel ?? undefined}>
                            {entry.metricBadge}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons: Share + Info */}
                    <div className="oc-row-actions">
                      <ShareButton
                        variant="icon"
                        payload={{
                          type: entry.isArtistChart ? "artist" : resolvedType,
                          title: entry.title,
                          artist: entry.isArtistChart ? undefined : entry.artist,
                          artworkUrl: entry.artworkUrl,
                          rank: entry.rank,
                          previousRank: entry.lastWeekRank ?? null,
                          peakRank: entry.peakRank ?? null,
                          weeksOnChart: entry.periodsOnChart ?? null,
                          periodUnit: entry.periodUnit || "Weeks",
                          movementType: entry.movementType,
                          movementDelta: entry.movementDelta ?? null,
                          chartName: title,
                          platform: platformLabel,
                          periodLabel: dateLabel,
                          isAllTime,
                          metricBadge: entry.metricBadge ?? null,
                          canonicalUrl: `${canonicalPath}${canonicalPath.includes("?") ? "&" : "?"}entry=${entry.rank}`,
                        }}
                      />
                      <button
                        type="button"
                        className="oc-more-btn"
                        aria-label="Read more data about this item"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                      >
                        {isExpanded ? "×" : "i"}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="oc-item-info">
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
                      {entry.metricBadge && (
                        <div className="breakdown-chip">
                          <span style={{ color: "var(--ink-soft)" }}>
                            {entry.metricSubLabel || "Metric"}
                          </span>
                          <strong>{entry.metricBadge}</strong>
                        </div>
                      )}
                    </div>
                  )}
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
