"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Masthead } from "./Masthead";

interface DspBreakdown {
  apple_music?: { rank: number; points: number };
  shazam?: { rank: number; points: number };
  youtube?: {
    trendingRank?: number;
    weeklyRank?: number;
    streams?: number;
    points: number;
    lagDampened?: boolean;
  };
  spotify?: { popularity: number; points: number };
  songPoints?: number;
  albumPoints?: number;
  chartingSongs?: number;
  chartingAlbums?: number;
  dsps?: string[];
}

interface ChartEntry {
  id: number;
  tracking_week: string;
  chart_slug: string;
  scope: string;
  rank: number;
  last_week_rank: number | null;
  peak_rank: number;
  weeks_on_chart: number;
  movement_type: "up" | "down" | "same" | "new" | "re-entry";
  movement_delta: number | null;
  entity_type: "song" | "album" | "artist";
  canonical_id: string;
  display_title: string;
  display_artist: string;
  artwork_url: string | null;
  is_tanzanian: number;
  verified_match: number;
  dsp_count: number;
  total_points: number;
  dsp_breakdown: DspBreakdown;
}

interface ChartsApiResponse {
  trackingWeek: string;
  availableWeeks: string[];
  chartSlug: string;
  scope: "tanzanian" | "all_tz";
  entries: ChartEntry[];
  stats: {
    pendingMatches: number;
    approvedMatches: number;
    rejectedMatches: number;
    tanzanianArtists: number;
    unverifiedArtists: number;
  };
  integrations: {
    spotifyApiConfigured: boolean;
    youtubeApiConfigured: boolean;
  };
  latestSync: {
    finished_at?: string;
    items_ingested?: number;
    sources?: Array<{
      name: string;
      count: number;
      note: string;
      isStaleWarning?: boolean;
    }>;
  } | null;
}

const CHART_META: Record<
  string,
  { title: string; subtitle: string; group: "combined" | "dsp" }
> = {
  overall_songs: {
    title: "Bongo Hot 100",
    subtitle:
      "Tanzania's definitive weekly multi-DSP song ranking combining Apple Music TZ, YouTube TZ, Shazam TZ, and Spotify catalog metrics.",
    group: "combined",
  },
  overall_albums: {
    title: "Bongo Albums 100",
    subtitle:
      "Top-performing full-length albums and EPs in Tanzania ranked by multi-platform chart performance.",
    group: "combined",
  },
  overall_artists: {
    title: "Bongo Artist 100",
    subtitle:
      "Composite artist power ranking measuring song chart points, album performance, lead & featured credits, and streaming momentum.",
    group: "combined",
  },
  apple_music_songs: {
    title: "Apple Music Tanzania — Top 100 Songs",
    subtitle:
      "Daily-tracked Apple Music Tanzania song chart enriched with official Apple TZ storefront metadata.",
    group: "dsp",
  },
  apple_music_albums: {
    title: "Apple Music Tanzania — Top 100 Albums",
    subtitle: "Top albums streaming on Apple Music in Tanzania.",
    group: "dsp",
  },
  shazam_songs: {
    title: "Shazam Tanzania — Top 100 Songs",
    subtitle:
      "Most-discovered tracks across radio, clubs, street play, and social media in Tanzania.",
    group: "dsp",
  },
  youtube_songs: {
    title: "YouTube Tanzania — Top Music & Trending",
    subtitle:
      "Combined YouTube Tanzania Music Trending and Weekly Insights chart (with automatic upstream lag dampening).",
    group: "dsp",
  },
  spotify_songs: {
    title: "Spotify Tanzania — Catalog Popularity",
    subtitle:
      "Canonical Spotify track popularity index for verified Tanzanian releases.",
    group: "dsp",
  },
};

function getInitials(text: string): string {
  return text
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase();
}

function renderMovementBadge(entry: ChartEntry) {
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
  return <span className="move-tag move-same">—</span>;
}

function renderDspBreakdownPills(entry: ChartEntry) {
  const b = entry.dsp_breakdown;
  if (entry.entity_type === "artist") {
    const dsps = b.dsps || [];
    return (
      <div className="dsp-pills">
        {b.songPoints ? <span className="dsp-pill">Songs {b.songPoints} pts</span> : null}
        {b.albumPoints ? <span className="dsp-pill">Albums {b.albumPoints} pts</span> : null}
        {dsps.map((d) => (
          <span key={d} className="dsp-pill">
            {d.replace("_", " ").toUpperCase()}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="dsp-pills">
      {b.apple_music && (
        <span className="dsp-pill" title={`Apple Music TZ: ${b.apple_music.points} pts`}>
          Apple #{b.apple_music.rank}
        </span>
      )}
      {b.shazam && (
        <span className="dsp-pill" title={`Shazam TZ: ${b.shazam.points} pts`}>
          Shazam #{b.shazam.rank}
        </span>
      )}
      {b.youtube && (
        <span
          className="dsp-pill"
          title={`YouTube TZ: ${b.youtube.points} pts${
            b.youtube.streams ? ` (${b.youtube.streams.toLocaleString()} streams)` : ""
          }`}
        >
          {b.youtube.trendingRank
            ? `YT Trend #${b.youtube.trendingRank}`
            : `YT Wk #${b.youtube.weeklyRank}`}
        </span>
      )}
      {b.spotify && (
        <span className="dsp-pill" title={`Spotify Popularity: ${b.spotify.popularity}/100`}>
          Spotify {b.spotify.popularity}
        </span>
      )}
    </div>
  );
}

export function ChartsExplorer({ initialData }: { initialData: ChartsApiResponse }) {
  const [data, setData] = useState<ChartsApiResponse>(initialData);
  const [chartSlug, setChartSlug] = useState<string>(initialData.chartSlug);
  const [scope, setScope] = useState<"tanzanian" | "all_tz">(initialData.scope);
  const [search, setSearch] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncBanner, setSyncBanner] = useState<string | null>(null);

  const loadChart = useCallback(
    async (nextChart: string, nextScope: "tanzanian" | "all_tz") => {
      setIsLoading(true);
      try {
        const res = await fetch(
          `/api/charts?chart=${encodeURIComponent(nextChart)}&scope=${encodeURIComponent(
            nextScope
          )}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const json = (await res.json()) as ChartsApiResponse;
          setData(json);
        }
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (chartSlug !== data.chartSlug || scope !== data.scope) {
      void loadChart(chartSlug, scope);
    }
  }, [chartSlug, scope, data.chartSlug, data.scope, loadChart]);

  const handleSync = async () => {
    setIsSyncing(true);
    setSyncBanner("Scraping Kworb.net TZ + Apple Music TZ RSS + enriching artwork...");
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const json = (await res.json()) as {
        ok: boolean;
        summary?: { itemsIngested: number; newMatchesQueued: number };
        error?: string;
      };
      if (json.ok && json.summary) {
        setSyncBanner(
          `Synced ${json.summary.itemsIngested} DSP entries (${json.summary.newMatchesQueued} new candidate matches queued for review).`
        );
        await loadChart(chartSlug, scope);
      } else {
        setSyncBanner(`Sync error: ${json.error || "Unknown error"}`);
      }
    } catch (e) {
      setSyncBanner(`Sync failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.entries;
    return data.entries.filter(
      (e) =>
        e.display_title.toLowerCase().includes(q) ||
        e.display_artist.toLowerCase().includes(q)
    );
  }, [data.entries, search]);

  const numberOne = !search.trim() ? filteredEntries[0] : null;
  const meta = CHART_META[chartSlug] || CHART_META.overall_songs;

  return (
    <>
      <Masthead
        pendingMatches={data.stats.pendingMatches}
        isSyncing={isSyncing}
        onSyncClick={handleSync}
      />

      <main className="page-shell">
        {syncBanner && (
          <div className="notice-strip" role="status">
            <span>{syncBanner}</span>
            {data.stats.pendingMatches > 0 && (
              <Link href="/admin" className="btn btn-outline">
                Review {data.stats.pendingMatches} Pending Matches →
              </Link>
            )}
          </div>
        )}

        <section className="editorial-header">
          <div>
            <p className="issue-meta">
              Week Ending {data.trackingWeek} ·{" "}
              {scope === "tanzanian"
                ? "Tanzanian Artists (Lead or Featured)"
                : "All Releases Charting in Tanzania"}
            </p>
            <h1 className="chart-headline">{meta.title}</h1>
            <p className="chart-subtitle">{meta.subtitle}</p>
          </div>

          <div className="header-controls">
            <div className="scope-toggle" role="group" aria-label="Artist eligibility filter">
              <button
                type="button"
                id="scope-btn-tanzanian"
                className={`scope-btn ${scope === "tanzanian" ? "active" : ""}`}
                onClick={() => setScope("tanzanian")}
              >
                Tanzanian Artists
              </button>
              <button
                type="button"
                id="scope-btn-all-tz"
                className={`scope-btn ${scope === "all_tz" ? "active" : ""}`}
                onClick={() => setScope("all_tz")}
              >
                All Charting in TZ
              </button>
            </div>
            <span className="issue-meta" style={{ marginBottom: 0 }}>
              {data.stats.approvedMatches} Verified Matches · {data.stats.tanzanianArtists} TZ
              Artists Tracked
            </span>
          </div>
        </section>

        <div className="chart-tabs-bar">
          <div className="chart-tab-groups">
            <div className="tab-group">
              <span className="tab-group-label">Combined:</span>
              {(["overall_songs", "overall_albums", "overall_artists"] as const).map(
                (slug) => (
                  <button
                    key={slug}
                    type="button"
                    id={`tab-${slug}`}
                    className={`chart-tab ${chartSlug === slug ? "active" : ""}`}
                    onClick={() => setChartSlug(slug)}
                  >
                    {slug === "overall_songs"
                      ? "Hot 100 Songs"
                      : slug === "overall_albums"
                      ? "Albums 100"
                      : "Artist 100"}
                  </button>
                )
              )}
            </div>

            <div className="tab-group">
              <span className="tab-group-label">By DSP:</span>
              {(
                [
                  ["apple_music_songs", "Apple Songs"],
                  ["apple_music_albums", "Apple Albums"],
                  ["shazam_songs", "Shazam TZ"],
                  ["youtube_songs", "YouTube TZ"],
                  ["spotify_songs", "Spotify"],
                ] as const
              ).map(([slug, label]) => (
                <button
                  key={slug}
                  type="button"
                  id={`tab-${slug}`}
                  className={`chart-tab ${chartSlug === slug ? "active" : ""}`}
                  onClick={() => setChartSlug(slug)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <input
            type="search"
            id="chart-search-input"
            className="search-input"
            placeholder="Filter artist or title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {numberOne && (
          <section className="number-one-feature" aria-label="Number One Spotlight">
            {numberOne.artwork_url ? (
              <img
                src={numberOne.artwork_url}
                alt={numberOne.display_title}
                className="feature-artwork"
              />
            ) : (
              <div className="feature-artwork artwork-monogram">
                {getInitials(numberOne.display_title)}
              </div>
            )}

            <div>
              <p className="feature-kicker">
                No. 1 in Tanzania This Week · {numberOne.dsp_count} Active DSP
                {numberOne.dsp_count === 1 ? "" : "s"}
              </p>
              <h2 className="feature-title">{numberOne.display_title}</h2>
              <p className="feature-artist">{numberOne.display_artist}</p>

              <div style={{ marginBottom: 14 }}>{renderDspBreakdownPills(numberOne)}</div>

              <div className="feature-stats-strip">
                <div className="stat-pair">
                  <span className="stat-label">Last Week</span>
                  <span className="stat-val">
                    {numberOne.last_week_rank ? `#${numberOne.last_week_rank}` : "—"}
                  </span>
                </div>
                <div className="stat-pair">
                  <span className="stat-label">Peak Pos</span>
                  <span className="stat-val">#{numberOne.peak_rank}</span>
                </div>
                <div className="stat-pair">
                  <span className="stat-label">Wks on Chart</span>
                  <span className="stat-val">{numberOne.weeks_on_chart}</span>
                </div>
                <div className="stat-pair">
                  <span className="stat-label">Chart Index</span>
                  <span className="stat-val">{Math.round(numberOne.total_points)} pts</span>
                </div>
              </div>
            </div>

            <div className="feature-rank-stamp">
              #1
              <span>THIS WEEK</span>
            </div>
          </section>
        )}

        {isLoading ? (
          <div className="empty-state">
            <h3>Loading chart ledger...</h3>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="panel empty-state">
            <h3>No chart entries yet for this view</h3>
            <p style={{ maxWidth: 520, margin: "0 auto 18px" }}>
              {chartSlug === "spotify_songs" && !data.integrations.spotifyApiConfigured
                ? "Connect SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET (or link Spotify tracks in Curator Studio) to populate the standalone Spotify catalog chart."
                : "Click 'Sync Live DSPs' in the top bar to scrape Kworb.net TZ + Apple Music TZ feeds and compute this week's rankings."}
            </p>
            <button
              type="button"
              id="btn-empty-sync"
              className="btn btn-ink"
              disabled={isSyncing}
              onClick={handleSync}
            >
              {isSyncing ? "Syncing Live DSPs..." : "Run Live Tanzania DSP Sync"}
            </button>
          </div>
        ) : (
          <div className="ledger-wrap">
            <table className="chart-ledger">
              <thead>
                <tr>
                  <th className="center-col">TW</th>
                  <th className="center-col">Move</th>
                  <th>
                    {filteredEntries[0]?.entity_type === "artist"
                      ? "Artist"
                      : filteredEntries[0]?.entity_type === "album"
                      ? "Album & Artist"
                      : "Song & Artist Credit"}
                  </th>
                  <th>DSP Breakdown</th>
                  <th className="center-col">LW</th>
                  <th className="center-col">Peak</th>
                  <th className="center-col">Wks</th>
                  <th className="num-col">Index</th>
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map((entry) => (
                  <tr key={`${entry.chart_slug}-${entry.rank}`}>
                    <td className="rank-cell">
                      <span className="rank-number">{entry.rank}</span>
                    </td>
                    <td className="move-cell">{renderMovementBadge(entry)}</td>
                    <td>
                      <div className="track-cell">
                        {entry.artwork_url ? (
                          <img
                            src={entry.artwork_url}
                            alt={entry.display_title}
                            className="row-artwork"
                            loading="lazy"
                          />
                        ) : (
                          <div className="row-artwork monogram-sm">
                            {getInitials(entry.display_title)}
                          </div>
                        )}
                        <div>
                          <div className="track-title">{entry.display_title}</div>
                          <div className="track-artist">
                            <span>{entry.display_artist}</span>
                            {entry.is_tanzanian === 1 && <span className="tz-tag">TZ</span>}
                            {entry.verified_match === 1 && (
                              <span className="verified-seal" title="Admin-approved DSP match">
                                ✓ Verified
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>{renderDspBreakdownPills(entry)}</td>
                    <td className="center-col mono-stat">
                      {entry.last_week_rank ? entry.last_week_rank : "—"}
                    </td>
                    <td className="center-col mono-stat">{entry.peak_rank}</td>
                    <td className="center-col mono-stat">{entry.weeks_on_chart}</td>
                    <td className="num-col points-val">{Math.round(entry.total_points)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <section className="methodology-box">
          <h2>Chart Methodology &amp; DSP Sync Cadence</h2>
          <p style={{ fontSize: "0.88rem", color: "var(--ink-secondary)" }}>
            Official charts follow a Friday–Thursday tracking week. Daily background scrapes
            record DSP positions and match them against canonical artist/track records locked in
            the{" "}
            <Link href="/admin" style={{ textDecoration: "underline", fontWeight: 600 }}>
              Curator &amp; Match Approval Queue
            </Link>
            .
          </p>
          <div className="methodology-grid">
            <div>
              <strong>Apple Music TZ (Max 500 pts)</strong>
              Combines Apple&apos;s official Tanzania Top 50 JSON feed with Kworb&apos;s Top 200
              rank table. Recommended sync: every 6 hours.
            </div>
            <div>
              <strong>YouTube TZ (Max 420 pts)</strong>
              Blends YouTube TZ Music Trending (updated every 3–6 hours) and YouTube Weekly Top
              100 (automatically dampened 0.6x if upstream week lags &gt;14 days).
            </div>
            <div>
              <strong>Shazam TZ (Max 280 pts)</strong>
              Measures local radio, club, and street discovery across Tanzania&apos;s Top 200
              Shazam chart. Recommended sync: once daily.
            </div>
            <div>
              <strong>Spotify Catalog (Max 300 pts)</strong>
              Seeds canonical ISRCs, release metadata, and track/artist popularity scores (0–100)
              for registered Tanzanian artists.
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
