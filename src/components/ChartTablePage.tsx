"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GlobalNav } from "./GlobalNav";
import { Footer } from "./Footer";
import { DspLogo } from "./DspIcons";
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
  const [query, setQuery] = useState("");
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
      return <span className="billboard-move">—</span>;
    }
    if (entry.movement_type === "new") {
      return <span className="billboard-move new">NEW</span>;
    }
    if (entry.movement_type === "re-entry") {
      return <span className="billboard-move new">RE</span>;
    }
    const delta = entry.movement_delta ?? 0;
    if (delta > 0) {
      return <span className="billboard-move up">↑{delta}</span>;
    }
    if (delta < 0) {
      return <span className="billboard-move down">↓{Math.abs(delta)}</span>;
    }
    return <span className="billboard-move">→</span>;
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
      const pop = entry.dsp_breakdown.spotify?.popularity;
      if (pop && pop > 0) return `Pop ${pop}`;
    }
    if (category === "artists") {
      return `${entry.total_points.toFixed(1)} pts`;
    }
    return null;
  };

  const categoriesToShow: ChartCategorySlug[] =
    mode === "all-dsp"
      ? ["songs", "albums", "artists"]
      : dsp?.supported_categories ?? ["songs"];

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav enabledDsps={nav.enabledDsps} />

      <main className="page-shell" style={{ flex: 1 }}>
        {/* Clean Chart Header */}
        <section className="chart-header">
          <div className="chart-header-top">
            <div>
              {mode === "all-dsp" ? (
                <div className="all-platforms-badge">ALL PLATFORMS</div>
              ) : (
                dsp && (
                  <div className="all-platforms-badge" style={{ gap: 8 }}>
                    <DspLogo slug={dsp.dsp_slug} size={15} />
                    <span>{dsp.name} TANZANIA</span>
                  </div>
                )
              )}
              <h1 className="chart-title">{title}</h1>
              <p className="chart-subtitle">{subtitle}</p>
            </div>

            <div className="edition-meta-bar">
              <span>
                Week of <strong>{edition.publication_date}</strong>
              </span>
              <span>•</span>
              <span>
                {entries.length} {category === "songs" ? "songs" : category === "albums" ? "releases" : "artists"}
              </span>
            </div>
          </div>

          {/* Category Switcher (Each has its own individual page) */}
          <div className="chart-controls-bar">
            <div className="control-group">
              {categoriesToShow.map((cat) => {
                const href =
                  mode === "all-dsp"
                    ? `/charts/all-dsp/${cat}?period=${periodType}&scope=${scope}`
                    : `/charts/dsp/${dsp?.route_slug}/${cat}?period=${periodType}&scope=${scope}`;
                return (
                  <Link
                    key={cat}
                    href={href}
                    className={`pill-btn ${cat === category ? "active" : ""}`}
                  >
                    {CATEGORY_TITLES[cat]}
                  </Link>
                );
              })}
            </div>

            <div className="control-group">
              <Link
                href={buildUrl({ scope: "tanzanian" })}
                className={`pill-btn ${scope === "tanzanian" ? "active" : ""}`}
              >
                Tanzanian Only
              </Link>
              <Link
                href={buildUrl({ scope: "all_tz" })}
                className={`pill-btn ${scope === "all_tz" ? "active" : ""}`}
              >
                All in TZ
              </Link>
            </div>
          </div>

          {/* Period, Edition & Search Row */}
          <div className="chart-controls-bar" style={{ marginTop: 10 }}>
            <div className="control-group">
              <Link
                href={buildUrl({ period: "weekly" })}
                className={`pill-btn ${periodType === "weekly" ? "active" : ""}`}
              >
                Weekly
              </Link>
              <Link
                href={buildUrl({ period: "monthly" })}
                className={`pill-btn ${periodType === "monthly" ? "active" : ""}`}
              >
                Monthly
              </Link>

              {availableEditions.length > 1 && (
                <select
                  aria-label="Select chart edition"
                  className="editorial-input"
                  value={edition.period_key}
                  onChange={(e) => router.push(buildUrl({ edition: e.target.value }))}
                >
                  {availableEditions.map((ed) => (
                    <option key={ed.period_key} value={ed.period_key}>
                      {ed.period_key} ({ed.edition_status})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Filter ${category}...`}
              className="editorial-input"
              style={{ minWidth: 200 }}
            />
          </div>
        </section>

        {/* Billboard-Style Chart List (Zero Horizontal Scroll) */}
        {filteredEntries.length === 0 ? (
          <div className="panel" style={{ padding: 36, textAlign: "center" }}>
            <p style={{ color: "var(--ink-soft)", margin: 0 }}>
              No entries match your current filter.
            </p>
          </div>
        ) : (
          <div className="billboard-chart-list">
            {filteredEntries.map((entry) => {
              const isExpanded = expandedId === entry.id;
              const metricBadge = getNativeMetricLabel(entry);
              const hasBreakdown =
                mode === "all-dsp" &&
                (entry.dsp_breakdown.apple_music ||
                  entry.dsp_breakdown.youtube ||
                  entry.dsp_breakdown.shazam ||
                  entry.dsp_breakdown.spotify);

              return (
                <article key={entry.id} className="billboard-card">
                  <div className="billboard-row">
                    {/* Rank + Movement */}
                    <div className="billboard-rank-col">
                      <span className="billboard-rank-num">{entry.rank}</span>
                      {renderMovement(entry)}
                    </div>

                    {/* Artwork */}
                    {entry.artwork_url ? (
                      <img
                        src={entry.artwork_url}
                        alt={entry.display_title}
                        className="billboard-art"
                        loading="lazy"
                      />
                    ) : (
                      <div className="billboard-art-fallback">
                        {getInitials(entry.display_title)}
                      </div>
                    )}

                    {/* Title, Artist & Inline Stats */}
                    <div className="billboard-info">
                      <div className="billboard-title">{entry.display_title}</div>
                      {category !== "artists" && (
                        <div className="billboard-artist">{entry.display_artist}</div>
                      )}

                      <div className="billboard-stats-inline">
                        <span className="billboard-stat-item">
                          <span>LW</span>
                          <strong>
                            {edition.has_prior_edition && entry.last_week_rank
                              ? entry.last_week_rank
                              : "—"}
                          </strong>
                        </span>
                        <span className="billboard-stat-item">
                          <span>PEAK</span>
                          <strong>{entry.peak_rank}</strong>
                        </span>
                        <span className="billboard-stat-item">
                          <span>WEEKS</span>
                          <strong>{entry.weeks_on_chart}</strong>
                        </span>
                        {category === "artists" && (
                          <>
                            <span className="billboard-stat-item">
                              <span>SONGS</span>
                              <strong>{entry.dsp_breakdown.chartingSongs ?? 0}</strong>
                            </span>
                            <span className="billboard-stat-item">
                              <span>ALBUMS</span>
                              <strong>{entry.dsp_breakdown.chartingAlbums ?? 0}</strong>
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Score / Metric + Expand Breakdown */}
                    {(metricBadge || hasBreakdown) && (
                      <div className="billboard-actions-col">
                        {metricBadge && (
                          <span className="billboard-pts-badge">{metricBadge}</span>
                        )}
                        {hasBreakdown && (
                          <button
                            type="button"
                            className="billboard-expand-btn"
                            aria-label="Toggle platform breakdown"
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setExpandedId(isExpanded ? null : entry.id)
                            }
                          >
                            {isExpanded ? "−" : "+"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Expandable All-DSP Platform Breakdown */}
                  {isExpanded && hasBreakdown && (
                    <div className="billboard-breakdown">
                      {entry.dsp_breakdown.apple_music && (
                        <div className="breakdown-chip">
                          <DspLogo slug="apple_music" size={16} />
                          <span>
                            Apple Music <strong>#{entry.dsp_breakdown.apple_music.rank}</strong>
                          </span>
                        </div>
                      )}
                      {entry.dsp_breakdown.youtube && (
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
                      {entry.dsp_breakdown.shazam && (
                        <div className="breakdown-chip">
                          <DspLogo slug="shazam" size={16} />
                          <span>
                            Shazam Discovery <strong>#{entry.dsp_breakdown.shazam.rank}</strong>
                          </span>
                        </div>
                      )}
                      {entry.dsp_breakdown.spotify && (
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
              );
            })}
          </div>
        )}
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
