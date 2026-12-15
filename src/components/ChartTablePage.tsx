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

function renderMovementBadge(entry: HydratedChartEntry) {
  if (!entry.has_history || entry.movement_type === "inaugural") {
    return (
      <span className="move-tag move-same" title="No prior edition snapshot for movement comparison">
        —
      </span>
    );
  }
  if (entry.movement_type === "new") {
    return <span className="move-tag move-new">NEW</span>;
  }
  if (entry.movement_type === "re-entry") {
    return <span className="move-tag move-new">RE</span>;
  }
  if (entry.movement_type === "up" && entry.movement_delta) {
    return <span className="move-tag move-up">▲ +{entry.movement_delta}</span>;
  }
  if (entry.movement_type === "down" && entry.movement_delta) {
    return <span className="move-tag move-down">▼ {entry.movement_delta}</span>;
  }
  return <span className="move-tag move-same">=</span>;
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
  const [search, setSearch] = useState("");
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [isSyncing, setIsSyncing] = useState(false);

  const buildUrl = (
    nextPath: string,
    overrides: { period?: PeriodType; editionKey?: string; scope?: ChartScope } = {}
  ) => {
    const p = overrides.period ?? periodType;
    const s = overrides.scope ?? scope;
    const e = overrides.editionKey;
    const qs = new URLSearchParams();
    if (p !== "weekly") qs.set("period", p);
    if (e) qs.set("edition", e);
    if (s !== "tanzanian") qs.set("scope", s);
    const qStr = qs.toString();
    return qStr ? `${nextPath}?${qStr}` : nextPath;
  };

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      await fetch("/api/sync", { method: "POST" });
      router.refresh();
    } finally {
      setIsSyncing(false);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedRows((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.display_title.toLowerCase().includes(q) ||
        e.display_artist.toLowerCase().includes(q) ||
        e.main_artist.toLowerCase().includes(q) ||
        e.featured_artists.some((fa) => fa.toLowerCase().includes(q))
    );
  }, [entries, search]);

  const numberOne = !search.trim() ? filteredEntries[0] ?? null : null;
  const currentEdIdx = availableEditions.findIndex((e) => e.period_key === edition.period_key);
  const olderEdition =
    currentEdIdx >= 0 && currentEdIdx + 1 < availableEditions.length
      ? availableEditions[currentEdIdx + 1]
      : null;
  const newerEdition = currentEdIdx > 0 ? availableEditions[currentEdIdx - 1] : null;

  const periodUnitLabel = periodType === "monthly" ? "Mos" : "Wks";
  const prevUnitLabel = periodType === "monthly" ? "Prev Mo" : "Prev";

  // Platform-specific native metric renderer for Individual DSP Pages (Section 4)
  const renderNativeDspMetricHeader = () => {
    if (!dsp) return <th className="num-col">Aggregate Points</th>;
    if (dsp.dsp_slug === "apple_music") {
      return <th className="center-col">TZ Storefront Pos</th>;
    }
    if (dsp.dsp_slug === "youtube") {
      return (
        <>
          <th className="center-col">Feed Rank</th>
          <th className="num-col">Video Views (Weekly)</th>
        </>
      );
    }
    if (dsp.dsp_slug === "shazam") {
      return <th className="center-col">Discovery Ranking</th>;
    }
    if (dsp.dsp_slug === "spotify") {
      return <th className="num-col">Catalog Popularity</th>;
    }
    return <th className="num-col">Platform Metric</th>;
  };

  const renderNativeDspMetricCells = (entry: HydratedChartEntry) => {
    const b = entry.dsp_breakdown;
    if (!dsp) {
      return <td className="num-col points-val">{entry.total_points.toFixed(1)}</td>;
    }

    if (dsp.dsp_slug === "apple_music") {
      const r = b.apple_music?.rank ?? b.bestDspRank;
      const move = b.apple_music?.upstreamMove;
      return (
        <td className="center-col mono-stat">
          {r ? `#${r}` : "—"}
          {move && move !== "=" ? (
            <span style={{ fontSize: "0.72rem", marginLeft: 6, color: "var(--ink-muted)" }}>
              ({move})
            </span>
          ) : null}
        </td>
      );
    }

    if (dsp.dsp_slug === "youtube") {
      const yt = b.youtube;
      const views = yt?.streams ?? b.youtubeViews;
      return (
        <>
          <td className="center-col mono-stat">
            {yt?.trendingRank ? `Trend #${yt.trendingRank}` : ""}
            {yt?.trendingRank && yt?.weeklyRank ? " · " : ""}
            {yt?.weeklyRank ? `Wk #${yt.weeklyRank}` : ""}
            {!yt && b.bestDspRank ? `Best #${b.bestDspRank}` : ""}
          </td>
          <td className="num-col points-val">
            {views && views > 0 ? `${views.toLocaleString()} views` : "Trending Only"}
          </td>
        </>
      );
    }

    if (dsp.dsp_slug === "shazam") {
      const r = b.shazam?.rank ?? b.bestDspRank;
      const move = b.shazam?.upstreamMove;
      return (
        <td className="center-col points-val">
          {r ? `Discovery #${r}` : "—"}
          {move && move !== "=" ? (
            <span style={{ fontSize: "0.72rem", marginLeft: 6, color: "var(--ink-muted)" }}>
              ({move})
            </span>
          ) : null}
        </td>
      );
    }

    if (dsp.dsp_slug === "spotify") {
      const pop = b.spotify?.popularity;
      return (
        <td className="num-col points-val">
          {pop != null ? `${pop} / 100` : `${entry.total_points.toFixed(0)}`}
        </td>
      );
    }

    return <td className="num-col mono-stat">—</td>;
  };

  return (
    <>
      <GlobalNav
        enabledDsps={nav.enabledDsps}
        pendingMatches={nav.pendingMatches}
        latestPublicationDate={edition.publication_date}
        latestEditionStatus={edition.edition_status}
        onSyncClick={handleSync}
        isSyncing={isSyncing}
      />

      <main className="page-shell">
        {/* Editorial Chart Masthead */}
        <section
          className={`editorial-header ${mode === "all-dsp" ? "flagship-header" : ""}`}
        >
          <div>
            <div className="issue-meta">
              {mode === "all-dsp" ? (
                <span className="flagship-badge">ALL PLATFORMS</span>
              ) : dsp ? (
                <span className="status-badge status-operational">
                  <DspLogo slug={dsp.dsp_slug} size={13} />
                  {dsp.name} Tanzania Verified Feed
                </span>
              ) : null}

              <span
                className={`status-badge ${
                  edition.edition_status === "finalized"
                    ? "status-finalized"
                    : "status-preliminary"
                }`}
              >
                {edition.edition_status === "finalized"
                  ? "Finalized Edition"
                  : "Preliminary Active Edition"}
              </span>

              <span>
                Reporting: {edition.reporting_start} – {edition.reporting_end}
              </span>
              <span>· Published: {edition.publication_date}</span>
            </div>

            <h1 className="chart-headline">{title}</h1>
            <p className="chart-subtitle">{subtitle}</p>
          </div>

          <div className="header-controls">
            <div className="scope-toggle" role="group" aria-label="Eligibility Scope">
              <button
                type="button"
                id="chart-scope-tz"
                className={`scope-btn ${scope === "tanzanian" ? "active" : ""}`}
                onClick={() => router.push(buildUrl(basePath, { scope: "tanzanian" }))}
              >
                Tanzanian Artists
              </button>
              <button
                type="button"
                id="chart-scope-all"
                className={`scope-btn ${scope === "all_tz" ? "active" : ""}`}
                onClick={() => router.push(buildUrl(basePath, { scope: "all_tz" }))}
              >
                All Charting in TZ
              </button>
            </div>
            <span className="mono-stat" style={{ fontSize: "0.72rem" }}>
              Last Updated: {edition.last_updated_at.replace("T", " ").slice(0, 16)} UTC
            </span>
          </div>
        </section>

        {/* Category Tabs + Period & Historical Edition Switcher */}
        <div className="chart-controls-toolbar">
          <div className="toolbar-group">
            {mode === "all-dsp" ? (
              (["songs", "albums", "artists"] as ChartCategorySlug[]).map((cat) => (
                <Link
                  key={cat}
                  href={buildUrl(`/charts/all-dsp/${cat}`)}
                  className={`dsp-switch-btn ${category === cat ? "active" : ""}`}
                >
                  All-DSP {CATEGORY_TITLES[cat]}
                </Link>
              ))
            ) : dsp ? (
              dsp.supported_categories.map((cat) => (
                <Link
                  key={cat}
                  href={buildUrl(`/charts/dsp/${dsp.route_slug}/${cat}`)}
                  className={`dsp-switch-btn ${category === cat ? "active" : ""}`}
                >
                  {dsp.name} {CATEGORY_TITLES[cat]}
                </Link>
              ))
            ) : null}
          </div>

          <div className="toolbar-group">
            {/* Weekly / Monthly Period Switcher */}
            <div className="scope-toggle" role="group" aria-label="Chart Period Cadence">
              <button
                type="button"
                id="period-weekly-btn"
                className={`scope-btn ${periodType === "weekly" ? "active" : ""}`}
                onClick={() =>
                  router.push(buildUrl(basePath, { period: "weekly", editionKey: undefined }))
                }
              >
                Weekly
              </button>
              <button
                type="button"
                id="period-monthly-btn"
                className={`scope-btn ${periodType === "monthly" ? "active" : ""}`}
                onClick={() =>
                  router.push(buildUrl(basePath, { period: "monthly", editionKey: undefined }))
                }
              >
                Monthly
              </button>
            </div>

            {/* Historical Edition Navigator */}
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              {olderEdition && (
                <Link
                  href={buildUrl(basePath, { editionKey: olderEdition.period_key })}
                  className="btn btn-outline"
                  style={{ padding: "6px 10px", fontSize: "0.8rem" }}
                  title={`Previous edition: ${olderEdition.period_key}`}
                >
                  ← Prev
                </Link>
              )}

              <select
                id="edition-selector"
                aria-label="Select Chart Edition"
                className="select-input"
                value={edition.period_key}
                onChange={(e) =>
                  router.push(buildUrl(basePath, { editionKey: e.target.value }))
                }
              >
                {availableEditions.map((ed) => (
                  <option key={ed.id} value={ed.period_key}>
                    {periodType === "monthly" ? `Month ${ed.period_key}` : `Week Ending ${ed.period_key}`}{" "}
                    ({ed.edition_status === "finalized" ? "Final" : "Prelim"})
                  </option>
                ))}
              </select>

              {newerEdition && (
                <Link
                  href={buildUrl(basePath, { editionKey: newerEdition.period_key })}
                  className="btn btn-outline"
                  style={{ padding: "6px 10px", fontSize: "0.8rem" }}
                  title={`Next edition: ${newerEdition.period_key}`}
                >
                  Next →
                </Link>
              )}
            </div>

            <input
              type="search"
              id="chart-search-input"
              className="search-input"
              placeholder="Search title or artist..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Historical Integrity & DSP Metric Policy Notice */}
        {!edition.has_prior_edition && (
          <div className="notice-strip">
            <span>
              <strong>Historical Baseline Notice:</strong> This is the inaugural archived{" "}
              {periodType} edition ({edition.period_key}). Previous positions and rank movement
              indicators display <strong>—</strong> until a subsequent {periodType} edition is
              published.
            </span>
            <Link href="/methodology" className="featured-more-link" style={{ fontSize: "0.84rem" }}>
              Methodology →
            </Link>
          </div>
        )}

        {mode === "individual-dsp" && dsp && (
          <div className="notice-strip">
            <span>
              <strong>{dsp.name} Metric Policy:</strong> {dsp.unavailable_metrics_note}
            </span>
          </div>
        )}

        {/* #1 Spotlight Feature */}
        {numberOne && (
          <section className="number-one-feature" aria-label="Number One Entry">
            {numberOne.artwork_url ? (
              <img
                src={numberOne.artwork_url}
                alt={numberOne.display_title}
                className="feature-artwork"
                style={category === "artists" ? { borderRadius: "50%" } : undefined}
              />
            ) : (
              <div
                className="feature-artwork artwork-monogram"
                style={category === "artists" ? { borderRadius: "50%" } : undefined}
              >
                {getInitials(numberOne.display_title)}
              </div>
            )}

            <div>
              <p className="feature-kicker">
                No. 1 {category === "songs" ? "Song" : category === "albums" ? "Album / EP" : "Artist"} ·{" "}
                {mode === "all-dsp" ? "All Platforms Aggregate" : `${dsp?.name} Tanzania`}
              </p>

              <h2 className="feature-title">
                {category === "albums" ? (
                  <Link href={`/albums/${numberOne.canonical_id}`}>{numberOne.display_title}</Link>
                ) : category === "artists" ? (
                  <Link href={`/artists/${numberOne.canonical_id}`}>{numberOne.display_title}</Link>
                ) : (
                  numberOne.display_title
                )}
              </h2>

              <p className="feature-artist">
                {category === "artists" ? (
                  numberOne.display_artist
                ) : numberOne.primary_artist_id ? (
                  <Link href={`/artists/${numberOne.primary_artist_id}`} className="artist-link">
                    {numberOne.display_artist}
                  </Link>
                ) : (
                  numberOne.display_artist
                )}
              </p>

              <div className="feature-stats-strip">
                <div className="stat-pair">
                  <span className="stat-label">{prevUnitLabel}</span>
                  <span className="stat-val">
                    {numberOne.has_history && numberOne.last_week_rank
                      ? `#${numberOne.last_week_rank}`
                      : "—"}
                  </span>
                </div>
                <div className="stat-pair">
                  <span className="stat-label">Peak Position</span>
                  <span className="stat-val">#{numberOne.peak_rank}</span>
                </div>
                <div className="stat-pair">
                  <span className="stat-label">{periodUnitLabel} on Chart</span>
                  <span className="stat-val">{numberOne.weeks_on_chart}</span>
                </div>
                {mode === "all-dsp" && (
                  <div className="stat-pair">
                    <span className="stat-label">Aggregate Score</span>
                    <span className="stat-val">{numberOne.total_points.toFixed(1)} pts</span>
                  </div>
                )}
                {mode === "individual-dsp" && dsp?.dsp_slug === "youtube" && (
                  <div className="stat-pair">
                    <span className="stat-label">YouTube Views</span>
                    <span className="stat-val">
                      {(numberOne.dsp_breakdown.youtube?.streams ??
                        numberOne.dsp_breakdown.youtubeViews)
                        ? (
                            numberOne.dsp_breakdown.youtube?.streams ??
                            numberOne.dsp_breakdown.youtubeViews ??
                            0
                          ).toLocaleString()
                        : "Trending Feed"}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="feature-rank-stamp">
              #1
              <span>{periodType === "monthly" ? "THIS MONTH" : "THIS WEEK"}</span>
            </div>
          </section>
        )}

        {/* Ranking Table */}
        {filteredEntries.length === 0 ? (
          <div className="panel empty-state">
            <h3>No entries match this filter</h3>
            <p>Try clearing your search query or switching eligibility scope.</p>
          </div>
        ) : (
          <div className="ledger-wrap">
            <table className="chart-ledger">
              <thead>
                {category === "artists" ? (
                  <tr>
                    <th className="center-col">Pos</th>
                    <th className="center-col">Move</th>
                    <th className="center-col">{prevUnitLabel}</th>
                    <th className="center-col">Peak</th>
                    <th className="center-col">{periodUnitLabel}</th>
                    <th>Photo</th>
                    <th>Artist Name</th>
                    <th className="center-col">Charting Songs</th>
                    <th className="center-col">Charting Albums</th>
                    {mode === "all-dsp" ? (
                      <>
                        <th className="num-col">Aggregate Points</th>
                        <th className="center-col">Breakdown</th>
                      </>
                    ) : (
                      renderNativeDspMetricHeader()
                    )}
                  </tr>
                ) : (
                  <tr>
                    <th className="center-col">Pos</th>
                    <th className="center-col">Move</th>
                    <th className="center-col">{prevUnitLabel}</th>
                    <th className="center-col">Peak</th>
                    <th className="center-col">{periodUnitLabel}</th>
                    <th>Artwork</th>
                    <th>{category === "albums" ? "Album / EP Title" : "Song Title"}</th>
                    <th>Main Artist</th>
                    <th className="hide-mobile">Featured Artists</th>
                    {mode === "all-dsp" ? (
                      <>
                        <th className="num-col">Aggregate Points</th>
                        <th className="center-col">Platforms</th>
                      </>
                    ) : (
                      renderNativeDspMetricHeader()
                    )}
                  </tr>
                )}
              </thead>

              <tbody>
                {filteredEntries.map((entry) => {
                  const rowKey = `${entry.chart_slug}-${entry.rank}`;
                  const isExpanded = Boolean(expandedRows[rowKey]);
                  const b = entry.dsp_breakdown;
                  const upstreamYtWeeks =
                    mode === "individual-dsp" && dsp?.dsp_slug === "youtube"
                      ? b.youtube?.upstreamWeeks
                      : undefined;
                  const upstreamYtPeak =
                    mode === "individual-dsp" && dsp?.dsp_slug === "youtube"
                      ? b.youtube?.upstreamPeak
                      : undefined;

                  return (
                    <React.Fragment key={rowKey}>
                      <tr className="ledger-row">
                        <td className="rank-cell">
                          <span className="rank-number">{entry.rank}</span>
                        </td>
                        <td className="move-cell">{renderMovementBadge(entry)}</td>
                        <td className="center-col mono-stat">
                          {entry.has_history && entry.last_week_rank
                            ? entry.last_week_rank
                            : "—"}
                        </td>
                        <td className="center-col mono-stat">
                          {upstreamYtPeak ? Math.min(entry.peak_rank, upstreamYtPeak) : entry.peak_rank}
                        </td>
                        <td className="center-col mono-stat">
                          {upstreamYtWeeks ? Math.max(entry.weeks_on_chart, upstreamYtWeeks) : entry.weeks_on_chart}
                        </td>

                        <td className="artwork-cell">
                          {entry.artwork_url ? (
                            <img
                              src={entry.artwork_url}
                              alt={entry.display_title}
                              className={`row-artwork ${
                                category === "artists" ? "artist-photo" : ""
                              }`}
                              loading="lazy"
                            />
                          ) : (
                            <div
                              className={`row-artwork monogram-sm ${
                                category === "artists" ? "artist-photo" : ""
                              }`}
                            >
                              {getInitials(entry.display_title)}
                            </div>
                          )}
                        </td>

                        {category === "artists" ? (
                          <>
                            <td>
                              <div className="track-title">
                                <Link href={`/artists/${entry.canonical_id}`}>
                                  {entry.display_title}
                                </Link>
                                {entry.is_tanzanian === 1 && <span className="tz-tag">TZ</span>}
                              </div>
                            </td>
                            <td className="center-col mono-stat">
                              {b.chartingSongs ?? 0}
                            </td>
                            <td className="center-col mono-stat">
                              {b.chartingAlbums ?? 0}
                            </td>
                            {mode === "all-dsp" ? (
                              <>
                                <td className="num-col points-val">
                                  {entry.total_points.toFixed(1)}
                                </td>
                                <td className="center-col">
                                  <button
                                    type="button"
                                    className="expand-btn"
                                    onClick={() => toggleExpand(rowKey)}
                                  >
                                    {entry.dsp_count} DSP{entry.dsp_count === 1 ? "" : "s"}{" "}
                                    {isExpanded ? "▴" : "▾"}
                                  </button>
                                </td>
                              </>
                            ) : (
                              renderNativeDspMetricCells(entry)
                            )}
                          </>
                        ) : (
                          <>
                            <td>
                              <div className="track-title">
                                {category === "albums" ? (
                                  <Link href={`/albums/${entry.canonical_id}`}>
                                    {entry.display_title}
                                  </Link>
                                ) : entry.album_id ? (
                                  <Link href={`/albums/${entry.album_id}`}>
                                    {entry.display_title}
                                  </Link>
                                ) : (
                                  <span>{entry.display_title}</span>
                                )}
                                {b.albumType === "EP" && <span className="tz-tag">EP</span>}
                                {b.editionTag && (
                                  <span className="tz-tag">
                                    {String(b.editionTag).toUpperCase()}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td>
                              {entry.primary_artist_id ? (
                                <Link
                                  href={`/artists/${entry.primary_artist_id}`}
                                  className="artist-link"
                                  style={{ fontWeight: 600 }}
                                >
                                  {entry.main_artist}
                                </Link>
                              ) : (
                                <span style={{ fontWeight: 600 }}>{entry.main_artist}</span>
                              )}
                              {entry.is_tanzanian === 1 && <span className="tz-tag">TZ</span>}
                            </td>

                            <td className="hide-mobile" style={{ color: "var(--ink-secondary)", fontSize: "0.86rem" }}>
                              {entry.featured_artists.length > 0
                                ? entry.featured_artists.join(", ")
                                : "—"}
                            </td>

                            {mode === "all-dsp" ? (
                              <>
                                <td className="num-col points-val">
                                  {entry.total_points.toFixed(1)}
                                </td>
                                <td className="center-col">
                                  <button
                                    type="button"
                                    className="expand-btn"
                                    onClick={() => toggleExpand(rowKey)}
                                  >
                                    {entry.dsp_count} DSP{entry.dsp_count === 1 ? "" : "s"}{" "}
                                    {isExpanded ? "▴" : "▾"}
                                  </button>
                                </td>
                              </>
                            ) : (
                              renderNativeDspMetricCells(entry)
                            )}
                          </>
                        )}
                      </tr>

                      {/* Expandable Cross-Platform Performance Breakdown Drawer (All-DSP Charts) */}
                      {mode === "all-dsp" && isExpanded && (
                        <tr className="breakdown-drawer-row">
                          <td colSpan={11}>
                            <div className="breakdown-cards">
                              {category === "artists" ? (
                                <>
                                  <div className="breakdown-card">
                                    <div className="breakdown-card-head">
                                      <span>Charting Songs Rollup</span>
                                      <span>{b.songPoints?.toFixed(1) ?? 0} pts</span>
                                    </div>
                                    <p style={{ fontSize: "0.8rem", color: "var(--ink-secondary)" }}>
                                      {b.chartingSongs ?? 0} charting songs (1.00× lead credit, 0.35×
                                      featured artist credit).
                                    </p>
                                  </div>
                                  <div className="breakdown-card">
                                    <div className="breakdown-card-head">
                                      <span>Charting Albums / EPs Rollup</span>
                                      <span>{b.albumPoints?.toFixed(1) ?? 0} pts</span>
                                    </div>
                                    <p style={{ fontSize: "0.8rem", color: "var(--ink-secondary)" }}>
                                      {b.chartingAlbums ?? 0} charting albums/EPs (0.60× lead album
                                      multiplier).
                                    </p>
                                  </div>
                                  <div className="breakdown-card">
                                    <div className="breakdown-card-head">
                                      <span>Verified Active Platforms</span>
                                      <span>{(b.dsps ?? []).length}</span>
                                    </div>
                                    <div className="dsp-pills">
                                      {(b.dsps ?? []).map((d) => (
                                        <span key={d} className="dsp-pill">
                                          {d.replace(/_/g, " ").toUpperCase()}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                </>
                              ) : (
                                <>
                                  {b.apple_music && (
                                    <div className="breakdown-card">
                                      <div className="breakdown-card-head">
                                        <span>Apple Music TZ</span>
                                        <span>+{b.apple_music.points.toFixed(1)} pts</span>
                                      </div>
                                      <p className="mono-stat" style={{ fontSize: "0.78rem" }}>
                                        Storefront Rank #{b.apple_music.rank} of {b.apple_music.chartSize} ·
                                        Norm {b.apple_music.normPoints.toFixed(1)} × W{" "}
                                        {b.apple_music.weight.toFixed(2)}
                                      </p>
                                    </div>
                                  )}

                                  {b.youtube && (
                                    <div className="breakdown-card">
                                      <div className="breakdown-card-head">
                                        <span>YouTube TZ</span>
                                        <span>+{b.youtube.points.toFixed(1)} pts</span>
                                      </div>
                                      <p className="mono-stat" style={{ fontSize: "0.78rem" }}>
                                        {b.youtube.trendingRank
                                          ? `Trending #${b.youtube.trendingRank}`
                                          : ""}
                                        {b.youtube.trendingRank && b.youtube.weeklyRank ? " · " : ""}
                                        {b.youtube.weeklyRank ? `Weekly #${b.youtube.weeklyRank}` : ""}
                                        {b.youtube.streams
                                          ? ` (${b.youtube.streams.toLocaleString()} views)`
                                          : ""}
                                        {b.youtube.lagDampened ? " · 0.60× lag policy" : ""}
                                      </p>
                                    </div>
                                  )}

                                  {b.shazam && (
                                    <div className="breakdown-card">
                                      <div className="breakdown-card-head">
                                        <span>Shazam TZ (Discovery)</span>
                                        <span>
                                          {b.shazam.includedInAggregate
                                            ? `+${b.shazam.points.toFixed(1)} pts`
                                            : "Indicator Only"}
                                        </span>
                                      </div>
                                      <p className="mono-stat" style={{ fontSize: "0.78rem" }}>
                                        Discovery Rank #{b.shazam.rank} of {b.shazam.chartSize} · Norm{" "}
                                        {b.shazam.normPoints.toFixed(1)} × W{" "}
                                        {b.shazam.weight.toFixed(2)}
                                      </p>
                                    </div>
                                  )}

                                  {b.spotify && (
                                    <div className="breakdown-card">
                                      <div className="breakdown-card-head">
                                        <span>Spotify TZ Catalog</span>
                                        <span>+{b.spotify.points.toFixed(1)} pts</span>
                                      </div>
                                      <p className="mono-stat" style={{ fontSize: "0.78rem" }}>
                                        Popularity {b.spotify.popularity}/100 · Weight{" "}
                                        {b.spotify.weight.toFixed(2)}
                                      </p>
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </>
  );
}
