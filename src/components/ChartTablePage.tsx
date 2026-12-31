"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Flame, Users } from "lucide-react";
import { GlobalNav } from "./GlobalNav";
import { Footer } from "./Footer";
import { DspLogo } from "./DspIcons";
import { AdSlot } from "./AdSlot";
import { ChartSidebar } from "./ChartSidebar";
import { BackButton } from "./BackButton";
import { DropdownMenu } from "./ui/dropdown-menu";
import { AnimatedBreakdownDrawer } from "./motion/AnimatedBreakdownDrawer";
import { useChartEntrance } from "@/lib/motion/useChartEntrance";
import { normalizeArtistName } from "@/lib/normalize";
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
  artistChannelViews?: Record<string, { totalViews: number; dailyViews: number | null }>;
  spotifyArtistView?: "popular" | "listeners";
  artistSlugMap?: Record<string, string>;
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
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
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
  artistChannelViews,
  spotifyArtistView,
  artistSlugMap,
  nav,
}: ChartTablePageProps) {
  const router = useRouter();
  const chartSectionRef = useRef<HTMLElement>(null);
  const [query] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "cards">("list");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  useChartEntrance(
    chartSectionRef,
    `${basePath}:${periodType}:${edition.period_key}:${scope}:${spotifyArtistView ?? ""}`
  );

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
    view?: "popular" | "listeners";
  }) => {
    const params = new URLSearchParams();
    params.set("period", next.period ?? periodType);
    if (next.edition) params.set("edition", next.edition);
    params.set("scope", next.scope ?? scope);
    const nextView = next.view ?? spotifyArtistView;
    if (nextView && dsp?.dsp_slug === "spotify" && category === "artists") {
      params.set("view", nextView);
    }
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
        <span className="oc-move-badge oc-move-up" title="Up">
          <span className="oc-tri oc-tri-up" aria-hidden="true" />
        </span>
      );
    }
    if (delta < 0) {
      return (
        <span className="oc-move-badge oc-move-down" title="Down">
          <span className="oc-tri oc-tri-down" aria-hidden="true" />
        </span>
      );
    }
    return (
      <span className="oc-move-badge oc-move-same" title="Unchanged position">
        <span className="oc-tri oc-tri-same" aria-hidden="true" />
      </span>
    );
  };

  const showYtArtistViewsCols =
    mode === "individual-dsp" &&
    dsp?.dsp_slug === "youtube" &&
    category === "artists" &&
    Boolean(artistChannelViews);

  const isSpotifyMonthlyListeners =
    mode === "individual-dsp" &&
    dsp?.dsp_slug === "spotify" &&
    category === "artists" &&
    spotifyArtistView === "listeners";

  const singleMetricColHeader: string | null = showYtArtistViewsCols
    ? null
    : mode === "individual-dsp" && dsp?.dsp_slug === "youtube" && category === "songs"
    ? "Views"
    : isSpotifyMonthlyListeners
    ? "Listeners"
    : null;

  const getNativeMetricValue = (entry: HydratedChartEntry): string | null => {
    if (mode === "all-dsp") return null;
    if (dsp?.dsp_slug === "youtube" && category === "songs") {
      const yt = entry.dsp_breakdown.youtube;
      if (yt?.streams && yt.streams > 0) return formatNumber(yt.streams);
      return null;
    }
    if (isSpotifyMonthlyListeners) {
      const sp = entry.dsp_breakdown.spotify as
        | { monthlyListeners?: number; streams?: number }
        | undefined;
      const val = sp?.monthlyListeners ?? sp?.streams ?? entry.total_points;
      if (val && val > 0) return formatNumber(val);
      return null;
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

  const dateLabel = isSpotifyMonthlyListeners
    ? `Updated ${formatChartDate(edition.publication_date)}`
    : periodType === "daily"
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
              ref={chartSectionRef}
              className={`oc-chart-section tt-single-chart-page ${
                viewMode === "cards" ? "oc-cards-mode" : "oc-list-mode"
              }${
                showYtArtistViewsCols
                  ? " tt-with-view-cols"
                  : singleMetricColHeader
                  ? " tt-with-single-metric-col"
                  : ""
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

                {mode === "individual-dsp" && dsp?.dsp_slug === "spotify" && category === "artists" && (
                  <div className="bc-spotify-view-switcher">
                    <DropdownMenu
                      ariaLabel="Spotify artists ranking mode"
                      options={[
                        {
                          label: "Popular in Tanzania",
                          Icon: <Flame size={15} />,
                          active: spotifyArtistView !== "listeners",
                          onClick: () => {
                            if (spotifyArtistView === "listeners") {
                              router.push(buildUrl({ view: "popular" }));
                            }
                          },
                        },
                        {
                          label: "Monthly Listeners",
                          Icon: <Users size={15} />,
                          active: spotifyArtistView === "listeners",
                          onClick: () => {
                            if (spotifyArtistView !== "listeners") {
                              router.push(buildUrl({ view: "listeners" }));
                            }
                          },
                        },
                      ]}
                    >
                      <span className="bc-dd-trigger-inner">
                        {spotifyArtistView === "listeners" ? (
                          <Users size={15} className="bc-dd-trigger-icon" aria-hidden="true" />
                        ) : (
                          <Flame size={15} className="bc-dd-trigger-icon" aria-hidden="true" />
                        )}
                        <span>
                          {spotifyArtistView === "listeners"
                            ? "Monthly Listeners"
                            : "Popular in Tanzania"}
                        </span>
                      </span>
                    </DropdownMenu>
                  </div>
                )}
              </div>

          {filteredEntries.length === 0 ? (
            <div className="panel" style={{ padding: 36, textAlign: "center" }}>
              <p style={{ color: "var(--ink-soft)", margin: 0 }}>
                {entries.length === 0
                  ? `This ${dsp?.name || ""} chart is awaiting its next automated update. Rankings will appear here as soon as verified data is collected.`
                  : "No entries match your current filter."}
              </p>
            </div>
          ) : (
            <div className="oc-chart-items tt-chart-table">
              <div className="tt-table-head" aria-hidden="true">
                <span>Rank</span>
                <span>Entry</span>
                {showYtArtistViewsCols ? (
                  <>
                    <span className="tt-col-num tt-col-views-head">Total Views</span>
                    <span className="tt-col-num tt-col-daily-head">Daily Views</span>
                  </>
                ) : singleMetricColHeader ? (
                  <span className="tt-col-num tt-col-metric-head">{singleMetricColHeader}</span>
                ) : null}
                <span className={`tt-col-num${showYtArtistViewsCols || singleMetricColHeader ? " tt-col-hide-mobile" : ""}`}>
                  {isSpotifyMonthlyListeners || periodType === "daily" ? "Prev" : "Last Wk"}
                </span>
                <span className={`tt-col-num${showYtArtistViewsCols || singleMetricColHeader ? " tt-col-hide-mobile" : ""}`}>
                  {periodType === "daily" ? "DoC" : periodType === "monthly" ? "MoC" : "WoC"}
                </span>
                <span className={`tt-col-num${showYtArtistViewsCols || singleMetricColHeader ? " tt-col-hide-mobile" : ""}`}>
                  Peak
                </span>
              </div>
              {filteredEntries.map((entry, idx) => {
                const isExpanded = expandedId === entry.id;
                const metricValue = getNativeMetricValue(entry);
                const ytArtistMetric =
                  showYtArtistViewsCols && artistChannelViews
                    ? artistChannelViews[normalizeArtistName(entry.display_title)]
                    : undefined;
                const ytTotalLabel = ytArtistMetric ? formatNumber(ytArtistMetric.totalViews) : "—";
                const ytDailyLabel =
                  ytArtistMetric?.dailyViews != null
                    ? `+${formatNumber(ytArtistMetric.dailyViews)}`
                    : "—";
                const hasBreakdown =
                  mode === "all-dsp" &&
                  (entry.dsp_breakdown.apple_music ||
                    entry.dsp_breakdown.audiomack ||
                    entry.dsp_breakdown.youtube ||
                    entry.dsp_breakdown.shazam ||
                    entry.dsp_breakdown.spotify);
                const showAdAfter = (idx + 1) % 10 === 0 && idx + 1 < filteredEntries.length;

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

                        {/* Title, Artist & Inline Stats (No stream/view counts inside Entry column) */}
                        <div className="oc-description">
                          <div className="oc-title-row">
                            {category === "artists" && artistSlugMap?.[normalizeArtistName(entry.display_title)] ? (
                              <Link
                                href={`/artists/${artistSlugMap[normalizeArtistName(entry.display_title)]}`}
                                className="oc-name oc-profile-link"
                              >
                                {entry.display_title}
                              </Link>
                            ) : (
                              <span className="oc-name">{entry.display_title}</span>
                            )}
                          </div>

                          {category !== "artists" && (
                            <div className="oc-artist">
                              {(() => {
                                const mainNorm = normalizeArtistName(entry.main_artist || "");
                                const slug = mainNorm ? artistSlugMap?.[mainNorm] : undefined;
                                if (slug && entry.main_artist && entry.display_artist.startsWith(entry.main_artist)) {
                                  const rest = entry.display_artist.slice(entry.main_artist.length);
                                  return (
                                    <>
                                      <Link href={`/artists/${slug}`} className="oc-profile-link">
                                        {entry.main_artist}
                                      </Link>
                                      {rest}
                                    </>
                                  );
                                }
                                return entry.display_artist;
                              })()}
                            </div>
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
                          </div>

                          {hasBreakdown && (
                            <div className="oc-stat-toggle-item" style={{ marginTop: 4 }}>
                              <button
                                type="button"
                                className="oc-expand-btn"
                                aria-expanded={isExpanded}
                                onClick={() =>
                                  setExpandedId((prev) => (prev === entry.id ? null : entry.id))
                                }
                              >
                                <span>DSP Ranks</span>
                                <ChevronDown size={11} className="oc-expand-chevron" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Dedicated Metric Column(s): Total/Daily Views OR Streams/Views/Listeners */}
                        {showYtArtistViewsCols ? (
                          <>
                            <div className="tt-metric-col tt-col-views">
                              {ytTotalLabel}
                            </div>
                            <div
                              className={`tt-metric-col tt-col-daily-views${
                                ytDailyLabel.startsWith("+") ? " tt-col-daily-pos" : ""
                              }`}
                            >
                              {ytDailyLabel}
                            </div>
                          </>
                        ) : singleMetricColHeader ? (
                          <div className="tt-metric-col tt-col-single-metric">
                            {metricValue ?? "—"}
                          </div>
                        ) : null}

                        {/* Dedicated Desktop Columns: Last Wk, WoC, Peak */}
                        <div className={`tt-metric-col tt-col-lw${showYtArtistViewsCols || singleMetricColHeader ? " tt-col-hide-mobile" : ""}`}>
                          {entry.movement_type === "new" ? (
                            <span className="tt-new-star" title="New entry" aria-label="New entry">★</span>
                          ) : edition.has_prior_edition && entry.last_week_rank ? (
                            entry.last_week_rank
                          ) : (
                            "—"
                          )}
                        </div>
                        <div className={`tt-metric-col tt-col-woc${showYtArtistViewsCols || singleMetricColHeader ? " tt-col-hide-mobile" : ""}`}>
                          {entry.weeks_on_chart}
                        </div>
                        <div className={`tt-metric-col tt-col-peak${showYtArtistViewsCols || singleMetricColHeader ? " tt-col-hide-mobile" : ""}`}>
                          {entry.peak_rank}
                        </div>
                      </div>

                      {/* Smooth GSAP Expandable Details Drawer */}
                      <AnimatedBreakdownDrawer isOpen={isExpanded}>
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
                        {hasBreakdown && entry.dsp_breakdown.audiomack && (
                          <div className="breakdown-chip">
                            <DspLogo slug="audiomack" size={16} />
                            <span>
                              Audiomack{" "}
                              <strong>#{entry.dsp_breakdown.audiomack.rank}</strong>
                            </span>
                          </div>
                        )}
                        {hasBreakdown && entry.dsp_breakdown.youtube && (
                          <div className="breakdown-chip">
                            <DspLogo slug="youtube" size={16} />
                            <span>
                              YouTube <strong>#{entry.dsp_breakdown.youtube.rank}</strong>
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
                      </AnimatedBreakdownDrawer>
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

