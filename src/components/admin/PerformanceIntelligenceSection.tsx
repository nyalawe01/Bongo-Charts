"use client";

import React, { useEffect, useState } from "react";
import { AdminDataTable } from "./AdminDataTable";
import { PeriodCalendarPicker } from "./PeriodCalendarPicker";
import type { PerformanceRow } from "@/lib/intelligence";
import type { YouTubeArtistChannelMetric } from "@/lib/youtube-artist-views-queries";

function fmt(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "Unavailable";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString("en-US");
}

export function PerformanceIntelligenceSection({
  mode,
}: {
  mode: "performance" | "dsp-analytics" | "flagship-analytics" | "chart-records";
}) {
  // Performance Intelligence state
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly" | "lifetime">("lifetime");
  const [entityType, setEntityType] = useState<"song" | "artist" | "album">("song");
  const [dsp, setDsp] = useState("all");
  const [selectedDate, setSelectedDate] = useState("");
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [perfRows, setPerfRows] = useState<PerformanceRow[]>([]);
  const [flaggedRows, setFlaggedRows] = useState<PerformanceRow[]>([]);
  const [showFlagged, setShowFlagged] = useState(false);
  const [loading, setLoading] = useState(false);

  // DSP Analytics state
  const [activeDsp, setActiveDsp] = useState("spotify");
  const [dspDate, setDspDate] = useState("");
  const [dspData, setDspData] = useState<{
    integration: { name: string; status: string; updateFrequency: string; availableMetrics: string[]; unavailableNote: string; lastSyncAt: string | null } | null;
    availableDates?: { songs: string[]; artists: string[]; albums: string[]; lifetime: string[] };
    songs: PerformanceRow[];
    artists: PerformanceRow[];
    albums: PerformanceRow[];
    lifetimeSongs: PerformanceRow[];
    lifetimeArtists: PerformanceRow[];
  } | null>(null);
  const [dspTab, setDspTab] = useState<"songs" | "artists" | "albums" | "lifetime" | "yt-albums" | "yt-artist-views">("songs");
  const [ytArtistDate, setYtArtistDate] = useState("");
  const [ytArtistViewsData, setYtArtistViewsData] = useState<{
    snapshotDate: string | null;
    availableDates: string[];
    rows: YouTubeArtistChannelMetric[];
  } | null>(null);
  const [ytAlbums, setYtAlbums] = useState<Array<{
    id: string;
    rank: number;
    title: string;
    artist: string;
    totalViews: number;
    videoCount: number;
    trackCount: number;
    officialVideoViews: number;
    officialAudioViews: number;
    lyricVideoViews: number;
    visualizerViews: number;
    snapshotDate: string;
  }>>([]);
  const [compareQuery, setCompareQuery] = useState("");
  const [compareResults, setCompareResults] = useState<Array<{ dsp: string; chart: string; entity: string; artist: string; rank: number | null; metricValue: number | null; metricUnit: string; period: string }>>([]);

  // Flagship Analytics state
  const [flagshipCat, setFlagshipCat] = useState<"songs" | "artists" | "albums">("songs");
  const [flagshipWeek, setFlagshipWeek] = useState("");
  const [flagshipData, setFlagshipData] = useState<{
    trackingWeek: string | null;
    availableWeeks?: string[];
    entries: Array<{ id: number; rank: number; previousRank: number | null; peakRank: number; weeksOnChart: number; movementType: string; movementDelta: number | null; title: string; artist: string; dspCount: number; totalPoints: number; breakdown: Record<string, unknown> }>;
    climbers: Array<{ rank: number; title: string; artist: string; movementDelta: number | null; previousRank: number | null }>;
    fallers: Array<{ rank: number; title: string; artist: string; movementDelta: number | null; previousRank: number | null }>;
    newEntries: Array<{ rank: number; title: string; artist: string }>;
  } | null>(null);

  // Records state
  const [records, setRecords] = useState<{
    longestChartingSongs: Array<{ title: string; artist: string; value: number; peak_rank: number; chart_slug: string }>;
    mostNumberOnes: Array<{ title: string; artist: string; value: number; chart_slug: string }>;
    allTimeTopSongs: Array<{ title: string; artist: string; platform: string; total_streams: number; snapshot_date: string }>;
  } | null>(null);
  const [recordTab, setRecordTab] = useState<"longest" | "no1" | "alltime">("longest");

  useEffect(() => {
    if (mode !== "performance") return;
    setLoading(true);
    const params = new URLSearchParams({
      section: "performance",
      period,
      entity: entityType,
      dsp,
    });
    if (selectedDate) params.set("date", selectedDate);
    fetch(`/api/admin/intelligence?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => {
        setPerfRows(j.rows || []);
        setFlaggedRows(j.flaggedRows || []);
        setAvailableDates(j.availableDates || []);
      })
      .finally(() => setLoading(false));
  }, [mode, period, entityType, dsp, selectedDate]);

  useEffect(() => {
    if (mode !== "dsp-analytics") return;
    setLoading(true);
    const params = new URLSearchParams({ section: "dsp", dsp: activeDsp });
    if (dspDate) params.set("date", dspDate);
    fetch(`/api/admin/intelligence?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => setDspData(j.data || null))
      .finally(() => setLoading(false));
    if (activeDsp === "youtube") {
      fetch("/api/admin/intelligence?section=youtube_albums")
        .then((r) => r.json())
        .then((j) => setYtAlbums(j.rows || []))
        .catch(() => {});
    }
  }, [mode, activeDsp, dspDate]);

  useEffect(() => {
    if (mode !== "dsp-analytics" || activeDsp !== "youtube") return;
    const params = new URLSearchParams({ section: "youtube_artist_views" });
    if (ytArtistDate) params.set("date", ytArtistDate);
    fetch(`/api/admin/intelligence?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => setYtArtistViewsData(j.data || null))
      .catch(() => {});
  }, [mode, activeDsp, ytArtistDate]);

  useEffect(() => {
    if (mode !== "flagship-analytics") return;
    setLoading(true);
    const params = new URLSearchParams({ section: "flagship", category: flagshipCat });
    if (flagshipWeek) params.set("date", flagshipWeek);
    fetch(`/api/admin/intelligence?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => setFlagshipData(j.data || null))
      .finally(() => setLoading(false));
  }, [mode, flagshipCat, flagshipWeek]);

  useEffect(() => {
    if (mode !== "chart-records") return;
    setLoading(true);
    fetch(`/api/admin/intelligence?section=records`)
      .then((r) => r.json())
      .then((j) => setRecords(j.data || null))
      .finally(() => setLoading(false));
  }, [mode]);

  const handleCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compareQuery.trim()) return;
    const res = await fetch(`/api/admin/intelligence?section=compare&q=${encodeURIComponent(compareQuery)}`);
    const j = await res.json();
    setCompareResults(j.matches || []);
  };

  if (mode === "chart-records") {
    const activeRows: Array<{ id: string; title: string; artist: string; chart_slug: string; metricLabel: string; value: number }> =
      recordTab === "longest"
        ? (records?.longestChartingSongs || []).map((r, i) => ({
            id: `lc-${i}`,
            title: r.title,
            artist: r.artist,
            chart_slug: r.chart_slug,
            value: r.value,
            metricLabel: `${r.value} weeks (Peak #${r.peak_rank})`,
          }))
        : recordTab === "no1"
        ? (records?.mostNumberOnes || []).map((r, i) => ({
            id: `no1-${i}`,
            title: r.title,
            artist: r.artist,
            chart_slug: r.chart_slug,
            value: r.value,
            metricLabel: `${r.value} editions at #1`,
          }))
        : (records?.allTimeTopSongs || []).map((r, i) => ({
            id: `at-${i}`,
            title: r.title,
            artist: r.artist,
            chart_slug: r.platform,
            value: r.total_streams,
            metricLabel: `${fmt(r.total_streams)} ${r.platform === "spotify" ? "streams" : "views"}`,
          }));

    return (
      <div>
        <div className="adm-page-head">
          <div>
            <h1 className="adm-page-title">Chart Records</h1>
            <p className="adm-page-sub">Verified historical milestones, longest-charting runs, and #1 streaks from stored snapshots.</p>
          </div>
        </div>
        <div className="adm-tabs">
          <button type="button" className={`adm-tab ${recordTab === "longest" ? "active" : ""}`} onClick={() => setRecordTab("longest")}>Longest Charting</button>
          <button type="button" className={`adm-tab ${recordTab === "no1" ? "active" : ""}`} onClick={() => setRecordTab("no1")}>Most #1 Appearances</button>
          <button type="button" className={`adm-tab ${recordTab === "alltime" ? "active" : ""}`} onClick={() => setRecordTab("alltime")}>All-Time Top Songs</button>
        </div>
        <AdminDataTable
          loading={loading}
          rows={activeRows}
          searchPlaceholder="Search records..."
          searchFn={(r, q) => r.title.toLowerCase().includes(q) || r.artist.toLowerCase().includes(q)}
          exportFilename={`bongo-charts-records-${recordTab}.csv`}
          columns={[
            { key: "title", label: "Title", render: (r) => <strong>{r.title}</strong>, csvValue: (r) => r.title },
            { key: "artist", label: "Artist", render: (r) => <span style={{ color: "#6B7280" }}>{r.artist}</span>, csvValue: (r) => r.artist },
            { key: "chart", label: "Chart / Platform", render: (r) => <span className="adm-badge">{r.chart_slug}</span>, csvValue: (r) => r.chart_slug },
            { key: "metric", label: "Verified Record", align: "right", render: (r) => <span className="adm-mono" style={{ fontWeight: 600 }}>{r.metricLabel}</span>, csvValue: (r) => r.metricLabel },
          ]}
        />
      </div>
    );
  }

  if (mode === "flagship-analytics") {
    return (
      <div>
        <div className="adm-page-head">
          <div>
            <h1 className="adm-page-title">Flagship Analytics</h1>
            <p className="adm-page-sub">
              Underlying cross-platform index scores, DSP ranks, and movements for Official Bongo Flagship charts
              {flagshipData?.trackingWeek ? ` (Week ending ${flagshipData.trackingWeek})` : ""}.
            </p>
          </div>
        </div>
        <div className="adm-tabs">
          {(["songs", "artists", "albums"] as const).map((c) => (
            <button
              key={c}
              type="button"
              className={`adm-tab ${flagshipCat === c ? "active" : ""}`}
              onClick={() => {
                setFlagshipCat(c);
                setFlagshipWeek("");
              }}
            >
              Flagship {c.charAt(0).toUpperCase() + c.slice(1)}
            </button>
          ))}
        </div>
        <div className="adm-kpi-strip">
          <div className="adm-kpi-cell">
            <div className="adm-kpi-label">Entries Tracked</div>
            <div className="adm-kpi-value">{flagshipData?.entries.length ?? 0}</div>
          </div>
          <div className="adm-kpi-cell">
            <div className="adm-kpi-label">New Entries</div>
            <div className="adm-kpi-value">{flagshipData?.newEntries.length ?? 0}</div>
          </div>
          <div className="adm-kpi-cell">
            <div className="adm-kpi-label">Biggest Climber</div>
            <div className="adm-kpi-value" style={{ fontSize: "15px" }}>
              {flagshipData?.climbers[0] ? `${flagshipData.climbers[0].title} (+${flagshipData.climbers[0].movementDelta})` : "—"}
            </div>
          </div>
          <div className="adm-kpi-cell">
            <div className="adm-kpi-label">Biggest Faller</div>
            <div className="adm-kpi-value" style={{ fontSize: "15px" }}>
              {flagshipData?.fallers[0] ? `${flagshipData.fallers[0].title} (-${flagshipData.fallers[0].movementDelta})` : "—"}
            </div>
          </div>
        </div>
        <AdminDataTable
          loading={loading}
          rows={flagshipData?.entries || []}
          searchPlaceholder="Search flagship entries..."
          searchFn={(r, q) => r.title.toLowerCase().includes(q) || r.artist.toLowerCase().includes(q)}
          exportFilename={`bongo-flagship-${flagshipCat}-${flagshipData?.trackingWeek || "latest"}.csv`}
          toolbarExtra={
            <PeriodCalendarPicker
              period="weekly"
              availableDates={flagshipData?.availableWeeks || []}
              value={flagshipWeek}
              onChange={setFlagshipWeek}
            />
          }
          drawerTitle={(r) => `#${r.rank} ${r.title}`}
          renderDrawer={(r) => (
            <div style={{ display: "flex", flexDirection: "column", gap: "14px", fontSize: "13px" }}>
              <div><strong>Artist:</strong> {r.artist}</div>
              <div><strong>Current / Last / Peak:</strong> #{r.rank} / {r.previousRank ? `#${r.previousRank}` : "NEW"} / #{r.peakRank}</div>
              <div><strong>Weeks on Chart:</strong> {r.weeksOnChart}</div>
              <div><strong>Aggregate Index Points:</strong> {r.totalPoints} pts across {r.dspCount} DSPs</div>
              <div style={{ borderTop: "1px solid #E5E7EB", paddingTop: "12px" }}>
                <div style={{ fontWeight: 600, marginBottom: "8px" }}>Raw Platform Breakdown</div>
                <pre style={{ background: "#F7F8FA", padding: "12px", borderRadius: "6px", fontSize: "11px", overflowX: "auto", border: "1px solid #E5E7EB" }}>
                  {JSON.stringify(r.breakdown, null, 2)}
                </pre>
              </div>
            </div>
          )}
          columns={[
            { key: "rank", label: "Rank", render: (r) => <strong className="adm-mono">#{r.rank}</strong>, sortValue: (r) => r.rank, csvValue: (r) => r.rank },
            { key: "title", label: "Entry", render: (r) => <div><div style={{ fontWeight: 500 }}>{r.title}</div><div style={{ fontSize: "11.5px", color: "#6B7280" }}>{r.artist}</div></div>, csvValue: (r) => `${r.title} — ${r.artist}` },
            { key: "lw", label: "Prev", align: "center", render: (r) => r.previousRank ? `#${r.previousRank}` : <span className="adm-badge adm-badge-cobalt">NEW</span>, sortValue: (r) => r.previousRank ?? 999 },
            { key: "peak", label: "Peak", align: "center", render: (r) => `#${r.peakRank}`, sortValue: (r) => r.peakRank },
            { key: "woc", label: "WoC", align: "center", render: (r) => r.weeksOnChart, sortValue: (r) => r.weeksOnChart },
            { key: "dsps", label: "DSPs", align: "center", render: (r) => r.dspCount, sortValue: (r) => r.dspCount },
            { key: "pts", label: "Index Score", align: "right", render: (r) => <strong className="adm-mono">{r.totalPoints} pts</strong>, sortValue: (r) => r.totalPoints, csvValue: (r) => r.totalPoints },
          ]}
        />
      </div>
    );
  }

  if (mode === "dsp-analytics") {
    const activeRows =
      dspTab === "songs"
        ? dspData?.songs || []
        : dspTab === "artists"
        ? dspData?.artists || []
        : dspTab === "albums"
        ? dspData?.albums || []
        : dspData?.lifetimeSongs || [];

    return (
      <div>
        <div className="adm-page-head">
          <div>
            <h1 className="adm-page-title">DSP Analytics</h1>
            <p className="adm-page-sub">Platform-native metrics preserving each DSP&apos;s original units without conflating streams and views.</p>
          </div>
        </div>
        <div className="adm-tabs">
          {[
            { id: "spotify", label: "Spotify Intelligence" },
            { id: "youtube", label: "YouTube Intelligence" },
            { id: "boomplay", label: "Boomplay Intelligence" },
            { id: "apple_music", label: "Apple Music Intelligence" },
            { id: "audiomack", label: "Audiomack Intelligence" },
            { id: "shazam", label: "Shazam Discovery" },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              className={`adm-tab ${activeDsp === p.id ? "active" : ""}`}
              onClick={() => {
                setActiveDsp(p.id);
                setDspDate("");
                if (p.id !== "youtube" && (dspTab === "yt-albums" || dspTab === "yt-artist-views")) {
                  setDspTab("songs");
                }
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        {dspData?.integration ? (
          <div className="adm-kpi-strip">
            <div className="adm-kpi-cell">
              <div className="adm-kpi-label">Platform Status</div>
              <div className="adm-kpi-value" style={{ fontSize: "16px", textTransform: "capitalize" }}>{dspData.integration.status}</div>
              <div className="adm-kpi-note">{dspData.integration.updateFrequency}</div>
            </div>
            <div className="adm-kpi-cell">
              <div className="adm-kpi-label">Available Units</div>
              <div style={{ marginTop: "6px", display: "flex", flexWrap: "wrap", gap: "4px" }}>
                {dspData.integration.availableMetrics.slice(0, 3).map((m) => (
                  <span key={m} className="adm-badge">{m}</span>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        <div className="adm-panel" style={{ marginBottom: "16px" }}>
          <div className="adm-panel-head">
            <h2 className="adm-panel-title">Cross-DSP Entity Comparison</h2>
          </div>
          <div className="adm-panel-body">
            <form onSubmit={handleCompare} style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <input
                type="text"
                className="adm-input"
                value={compareQuery}
                onChange={(e) => setCompareQuery(e.target.value)}
                placeholder="Compare song, artist, or album across DSPs..."
                style={{ minWidth: "0", flex: "1 1 180px", width: "100%" }}
              />
              <button type="submit" className="adm-btn adm-btn-primary">Compare</button>
            </form>
            {compareResults.length > 0 ? (
              <div className="adm-table-wrap" style={{ marginTop: "12px" }}>
                <table className="adm-table">
                  <thead>
                    <tr><th>DSP</th><th>Entity</th><th>Chart</th><th>Rank</th><th>Native Metric</th><th>Period</th></tr>
                  </thead>
                  <tbody>
                    {compareResults.map((m, i) => (
                      <tr key={i}>
                        <td><span className="adm-badge">{m.dsp}</span></td>
                        <td><strong>{m.entity}</strong> <span style={{ color: "#6B7280" }}>— {m.artist}</span></td>
                        <td>{m.chart}</td>
                        <td className="adm-mono">{m.rank ? `#${m.rank}` : "—"}</td>
                        <td className="adm-mono">{m.metricValue !== null ? `${fmt(m.metricValue)} ${m.metricUnit}` : "Rank only"}</td>
                        <td style={{ color: "#6B7280" }}>{m.period}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        </div>

        <div className="adm-tabs">
          {(["songs", "artists", "albums", "lifetime"] as const).map((t) => (
            <button
              key={t}
              type="button"
              className={`adm-tab ${dspTab === t ? "active" : ""}`}
              onClick={() => {
                setDspTab(t);
                setDspDate("");
              }}
            >
              {t === "lifetime" ? "All-Time Songs" : `Weekly ${t.charAt(0).toUpperCase() + t.slice(1)}`}
            </button>
          ))}
          {activeDsp === "youtube" ? (
            <>
              <button
                type="button"
                className={`adm-tab ${dspTab === "yt-artist-views" ? "active" : ""}`}
                onClick={() => {
                  setDspTab("yt-artist-views");
                  setYtArtistDate("");
                }}
              >
                Artist Views (Weekly / Daily)
              </button>
              <button
                type="button"
                className={`adm-tab ${dspTab === "yt-albums" ? "active" : ""}`}
                onClick={() => {
                  setDspTab("yt-albums");
                  setDspDate("");
                }}
              >
                Albums (Audio / Lyric / Visualizer / Video)
              </button>
            </>
          ) : null}
        </div>

        {activeDsp === "youtube" && dspTab === "yt-artist-views" ? (
          <div>
            <p style={{ fontSize: "12px", color: "#6B7280", margin: "0 0 12px" }}>
              Official YouTube Channel Views (Global) tracked daily across verified Tanzanian artists. Weekly and daily gains are computed strictly from stored historical snapshots.
            </p>
            <AdminDataTable
              loading={loading}
              rows={ytArtistViewsData?.rows || []}
              searchPlaceholder="Search Tanzanian artists..."
              searchFn={(r, q) =>
                r.artistName.toLowerCase().includes(q) ||
                (r.channelTitle || "").toLowerCase().includes(q)
              }
              exportFilename={`bongo-youtube-artist-views-${ytArtistViewsData?.snapshotDate || "latest"}.csv`}
              emptyMessage="No YouTube artist channel view snapshots captured yet."
              toolbarExtra={
                <PeriodCalendarPicker
                  period="daily"
                  availableDates={ytArtistViewsData?.availableDates || []}
                  value={ytArtistDate}
                  onChange={setYtArtistDate}
                />
              }
              columns={[
                {
                  key: "rank",
                  label: "Rank",
                  render: (r) => <strong className="adm-mono">#{r.rank}</strong>,
                  sortValue: (r) => r.rank,
                  csvValue: (r) => r.rank,
                },
                {
                  key: "artist",
                  label: "Artist",
                  render: (r) => (
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <a
                          href={r.channelUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ fontWeight: 600, color: "#111827", textDecoration: "none" }}
                        >
                          {r.artistName}
                        </a>
                        {r.tzChartRank != null ? (
                          <span className="adm-badge adm-badge-cobalt">TZ Chart #{r.tzChartRank}</span>
                        ) : null}
                      </div>
                      <span style={{ fontSize: "11.5px", color: "#6B7280" }}>
                        {r.channelTitle || r.channelId}
                      </span>
                    </div>
                  ),
                  csvValue: (r) => r.artistName,
                },
                {
                  key: "weeklyViews",
                  label: "Weekly Increase",
                  align: "right",
                  sortValue: (r) => r.weeklyViews ?? -1,
                  render: (r) =>
                    r.weeklyViews !== null ? (
                      <div style={{ textAlign: "right" }}>
                        <div className="adm-mono" style={{ fontWeight: 700, color: "#15803D" }}>
                          +{fmt(r.weeklyViews)}
                        </div>
                        <div style={{ fontSize: "10.5px", color: "#6B7280" }}>
                          {r.weeklyWindowDays === 7 ? "7d rolling" : `${r.weeklyWindowDays}d window`}
                          {r.wowChangePct !== null
                            ? ` · ${r.wowChangePct >= 0 ? "+" : ""}${r.wowChangePct}% WoW`
                            : ""}
                        </div>
                      </div>
                    ) : (
                      <span style={{ fontSize: "11.5px", color: "#9CA3AF" }}>Building baseline</span>
                    ),
                  csvValue: (r) => r.weeklyViews ?? "",
                },
                {
                  key: "dailyViews",
                  label: "Daily Views",
                  align: "right",
                  sortValue: (r) => r.dailyViews ?? -1,
                  render: (r) =>
                    r.dailyViews !== null ? (
                      <div style={{ textAlign: "right" }}>
                        <div className="adm-mono" style={{ fontWeight: 600, color: "#374151" }}>
                          +{fmt(r.dailyViews)}
                        </div>
                        <div style={{ fontSize: "10.5px", color: "#6B7280" }}>
                          {r.dailyWindowDays === 1 ? "24h" : `${r.dailyWindowDays}d avg`}
                        </div>
                      </div>
                    ) : (
                      <span style={{ color: "#9CA3AF" }}>—</span>
                    ),
                  csvValue: (r) => r.dailyViews ?? "",
                },
                {
                  key: "totalViews",
                  label: "Total Views",
                  align: "right",
                  sortValue: (r) => r.totalViews,
                  render: (r) => <strong className="adm-mono">{fmt(r.totalViews)}</strong>,
                  csvValue: (r) => r.totalViews,
                },
                {
                  key: "subscribers",
                  label: "Subscribers",
                  align: "right",
                  sortValue: (r) => r.subscribers ?? -1,
                  render: (r) => (
                    <span className="adm-mono">{r.subscribers !== null ? fmt(r.subscribers) : "—"}</span>
                  ),
                  csvValue: (r) => r.subscribers ?? "",
                },
                {
                  key: "videos",
                  label: "Videos",
                  align: "right",
                  sortValue: (r) => r.videoCount ?? -1,
                  render: (r) => (
                    <span className="adm-mono">{r.videoCount !== null ? r.videoCount.toLocaleString("en-US") : "—"}</span>
                  ),
                  csvValue: (r) => r.videoCount ?? "",
                },
              ]}
            />
          </div>
        ) : activeDsp === "youtube" && dspTab === "yt-albums" ? (
          <AdminDataTable
            loading={loading}
            rows={ytAlbums}
            searchPlaceholder="Search YouTube albums..."
            searchFn={(r, q) => r.title.toLowerCase().includes(q) || r.artist.toLowerCase().includes(q)}
            exportFilename="bongo-youtube-albums-breakdown.csv"
            emptyMessage="No YouTube album videos mapped yet."
            columns={[
              { key: "rank", label: "Rank", render: (r) => <strong className="adm-mono">#{r.rank}</strong>, sortValue: (r) => r.rank, csvValue: (r) => r.rank },
              { key: "title", label: "Album", render: (r) => <div><div style={{ fontWeight: 500 }}>{r.title}</div><div style={{ fontSize: "11.5px", color: "#6B7280" }}>{r.artist} · {r.videoCount} videos / {r.trackCount} tracks</div></div>, csvValue: (r) => `${r.title} — ${r.artist}` },
              { key: "ov", label: "Official Video", align: "right", sortValue: (r) => r.officialVideoViews, render: (r) => <span className="adm-mono">{fmt(r.officialVideoViews)}</span>, csvValue: (r) => r.officialVideoViews },
              { key: "oa", label: "Official Audio", align: "right", sortValue: (r) => r.officialAudioViews, render: (r) => <span className="adm-mono">{fmt(r.officialAudioViews)}</span>, csvValue: (r) => r.officialAudioViews },
              { key: "lv", label: "Lyric Video", align: "right", sortValue: (r) => r.lyricVideoViews, render: (r) => <span className="adm-mono">{fmt(r.lyricVideoViews)}</span>, csvValue: (r) => r.lyricVideoViews },
              { key: "vz", label: "Visualizer", align: "right", sortValue: (r) => r.visualizerViews, render: (r) => <span className="adm-mono">{fmt(r.visualizerViews)}</span>, csvValue: (r) => r.visualizerViews },
              { key: "total", label: "Total Views", align: "right", sortValue: (r) => r.totalViews, render: (r) => <strong className="adm-mono">{fmt(r.totalViews)} views</strong>, csvValue: (r) => r.totalViews },
            ]}
          />
        ) : (
          <AdminDataTable
            loading={loading}
            rows={activeRows}
            searchPlaceholder="Filter platform entries..."
            searchFn={(r, q) => r.title.toLowerCase().includes(q) || r.artist.toLowerCase().includes(q)}
            exportFilename={`bongo-${activeDsp}-${dspTab}-${dspDate || "latest"}.csv`}
            toolbarExtra={
              <PeriodCalendarPicker
                period={dspTab === "lifetime" ? "lifetime" : "weekly"}
                availableDates={
                  dspTab === "yt-albums" || dspTab === "yt-artist-views"
                    ? []
                    : dspData?.availableDates?.[dspTab] || []
                }
                value={dspDate}
                onChange={setDspDate}
              />
            }
            columns={[
              { key: "rank", label: "Rank", render: (r) => <strong className="adm-mono">#{r.rank}</strong>, sortValue: (r) => r.rank, csvValue: (r) => r.rank },
              { key: "title", label: "Title", render: (r) => <div><div style={{ fontWeight: 500 }}>{r.title}</div><div style={{ fontSize: "11.5px", color: "#6B7280" }}>{r.artist}</div></div>, csvValue: (r) => `${r.title} — ${r.artist}` },
              { key: "metric", label: "Platform Metric", align: "right", sortValue: (r) => r.metricValue, render: (r) => <span className="adm-mono" style={{ fontWeight: 600 }}>{r.metricValue !== null ? `${fmt(r.metricValue)} ${r.metricUnit}` : "Rank only"}</span>, csvValue: (r) => (r.metricValue !== null ? `${r.metricValue} ${r.metricUnit}` : "unavailable") },
              { key: "status", label: "Status", render: (r) => <span className={`adm-badge ${r.verificationStatus === "verified" ? "adm-badge-success" : "adm-badge-warn"}`}>{r.verificationStatus}</span> },
            ]}
          />
        )}
      </div>
    );
  }

  // Default: Performance Intelligence
  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-page-title">Performance Intelligence</h1>
          <p className="adm-page-sub">
            Verified private analytics across Daily, Weekly, Monthly, and All-Time Tanzanian music performance.
          </p>
        </div>
      </div>

      <div className="adm-tabs">
        {([
          { id: "daily", label: "Daily" },
          { id: "weekly", label: "Weekly" },
          { id: "monthly", label: "Monthly" },
          { id: "lifetime", label: "All-Time" },
        ] as const).map((p) => (
          <button
            key={p.id}
            type="button"
            className={`adm-tab ${period === p.id ? "active" : ""}`}
            onClick={() => {
              setPeriod(p.id);
              setSelectedDate("");
              setShowFlagged(false);
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      <AdminDataTable
        loading={loading}
        rows={perfRows}
        searchPlaceholder="Search songs, artists, albums..."
        searchFn={(r, q) => r.title.toLowerCase().includes(q) || r.artist.toLowerCase().includes(q)}
        exportFilename={`bongo-performance-${period}-${entityType}-${dsp}-${selectedDate || "latest"}.csv`}
        emptyMessage={
          flaggedRows.length > 0
            ? "No verified items available for this filter. Review the flagged items below."
            : "No matching records found."
        }
        toolbarExtra={
          <>
            <select
              className="adm-select"
              aria-label="Entity type"
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value as "song" | "artist" | "album");
                setSelectedDate("");
                setShowFlagged(false);
              }}
            >
              <option value="song">Songs</option>
              <option value="artist">Artists</option>
              <option value="album">Albums</option>
            </select>
            <select
              className="adm-select"
              aria-label="Platform filter"
              value={dsp}
              onChange={(e) => {
                setDsp(e.target.value);
                setSelectedDate("");
                setShowFlagged(false);
              }}
            >
              <option value="all">All DSPs</option>
              <option value="spotify">Spotify</option>
              <option value="youtube">YouTube</option>
              <option value="boomplay">Boomplay</option>
              <option value="apple_music">Apple Music</option>
              <option value="audiomack">Audiomack</option>
              <option value="shazam">Shazam</option>
            </select>
            <PeriodCalendarPicker
              period={period}
              availableDates={availableDates}
              value={selectedDate}
              onChange={(next) => {
                setSelectedDate(next);
                setShowFlagged(false);
              }}
              allowLatestOption={period === "lifetime" && dsp === "all"}
            />
          </>
        }
        drawerTitle={(r) => r.title}
        renderDrawer={(r) => (
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "13px" }}>
            <div><strong>Artist:</strong> {r.artist}</div>
            <div><strong>Platform:</strong> <span className="adm-badge">{r.dsp}</span></div>
            <div><strong>Period:</strong> {r.periodType} ({r.snapshotDate})</div>
            <div><strong>Metric:</strong> {r.metricValue !== null ? `${r.metricValue.toLocaleString("en-US")} ${r.metricUnit}` : "Unavailable (rank only)"}</div>
            <div><strong>Rank / Peak:</strong> #{r.rank} / {r.peakRank ? `#${r.peakRank}` : "—"}</div>
          </div>
        )}
        columns={[
          { key: "rank", label: "Rank", render: (r) => <strong className="adm-mono">#{r.rank}</strong>, sortValue: (r) => r.rank, csvValue: (r) => r.rank },
          { key: "title", label: "Entity", render: (r) => <div><div style={{ fontWeight: 500 }}>{r.title}</div><div style={{ fontSize: "11.5px", color: "#6B7280" }}>{r.artist}</div></div>, csvValue: (r) => `${r.title} — ${r.artist}` },
          {
            key: "metric",
            label: "Performance",
            align: "right",
            sortValue: (r) => r.metricValue,
            csvValue: (r) => (r.metricValue !== null ? `${r.metricValue} ${r.metricUnit}` : "unavailable"),
            render: (r) => (
              <span className="adm-mono" style={{ fontWeight: 600 }}>
                {r.metricValue !== null ? `${fmt(r.metricValue)} ${r.metricUnit}` : "Unavailable"}
              </span>
            ),
          },
        ]}
      />

      {!loading && flaggedRows.length > 0 ? (
        <div className="adm-panel" style={{ marginTop: "14px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              padding: "12px 16px",
              background: "#FFFBEB",
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "13px", color: "#92400E" }}>
              <span className="adm-badge adm-badge-warn">Needs Fix</span>
              <span>
                <strong>{flaggedRows.length}</strong> unverified {flaggedRows.length === 1 ? "item" : "items"} hidden from this table and flagged for review.
              </span>
            </div>
            <button
              type="button"
              className="adm-btn"
              onClick={() => setShowFlagged((prev) => !prev)}
            >
              {showFlagged ? "Hide Flagged Items" : "View Flagged Items"}
            </button>
          </div>
          {showFlagged ? (
            <div className="adm-table-wrap" style={{ borderTop: "1px solid #E5E7EB" }}>
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Entity</th>
                    <th>Issue</th>
                    <th>Snapshot</th>
                  </tr>
                </thead>
                <tbody>
                  {flaggedRows.map((item) => (
                    <tr key={item.id}>
                      <td className="adm-mono" style={{ color: "#6B7280" }}>#{item.rank}</td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{item.title}</div>
                        <div style={{ fontSize: "11.5px", color: "#6B7280" }}>{item.artist}</div>
                      </td>
                      <td>
                        <span className="adm-badge adm-badge-warn">
                          {item.metricUnit === "rank only"
                            ? "Missing verified metric (rank only)"
                            : `Unverified (${item.verificationStatus})`}
                        </span>
                      </td>
                      <td style={{ color: "#6B7280" }}>{item.snapshotDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
