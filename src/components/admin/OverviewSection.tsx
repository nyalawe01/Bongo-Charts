"use client";

import React, { useEffect, useState } from "react";
import { AdminDataTable } from "./AdminDataTable";
import type { OverviewMetrics } from "@/lib/intelligence";

function fmt(n: number | null | undefined, suffix = ""): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "Unavailable";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B${suffix}`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M${suffix}`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K${suffix}`;
  return `${n.toLocaleString("en-US")}${suffix}`;
}

function fmtDate(iso: string | null): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function OverviewSection({
  mode,
  onNavigate,
}: {
  mode: "overview" | "activity";
  onNavigate: (id: string) => void;
}) {
  const [data, setData] = useState<OverviewMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    fetch("/api/admin/intelligence?section=overview")
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) throw new Error(j.error || "Failed to load overview");
        setData(j.data);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load overview"))
      .finally(() => setLoading(false));
  }, []);

  if (mode === "activity") {
    return (
      <div>
        <div className="adm-page-head">
          <div>
            <h1 className="adm-page-title">Activity</h1>
            <p className="adm-page-sub">
              Chronological audit trail of automated ingestion runs, chart snapshots, and editorial actions.
            </p>
          </div>
        </div>
        <AdminDataTable
          loading={loading}
          rows={data?.recentActivity || []}
          searchPlaceholder="Search activity..."
          searchFn={(r, q) =>
            r.title.toLowerCase().includes(q) ||
            r.detail.toLowerCase().includes(q) ||
            r.type.toLowerCase().includes(q)
          }
          emptyMessage={error || "No recent activity recorded yet."}
          columns={[
            { key: "time", label: "Timestamp", render: (r) => <span className="adm-mono">{fmtDate(r.timestamp)}</span>, sortValue: (r) => r.timestamp },
            { key: "type", label: "Category", render: (r) => <span className="adm-badge">{r.type}</span>, sortValue: (r) => r.type },
            { key: "title", label: "Event", render: (r) => <span style={{ fontWeight: 500 }}>{r.title}</span> },
            { key: "detail", label: "Details", render: (r) => <span style={{ color: "#6B7280" }}>{r.detail}</span> },
            {
              key: "status",
              label: "Status",
              render: (r) => (
                <span
                  className={`adm-badge ${
                    r.status === "success" || r.status === "approved" || r.status === "published"
                      ? "adm-badge-success"
                      : r.status === "failed"
                      ? "adm-badge-danger"
                      : "adm-badge-warn"
                  }`}
                >
                  {r.status}
                </span>
              ),
            },
          ]}
        />
      </div>
    );
  }

  const maxTrend = Math.max(1, ...(data?.trendPoints.map((t) => t.value) || [1]));

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-page-title">Overview</h1>
          <p className="adm-page-sub">
            Private executive summary of verified Tanzanian music performance and automated ingestion health.
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <button type="button" className="adm-btn" onClick={() => onNavigate("performance")}>
            Performance Intelligence
          </button>
          <button type="button" className="adm-btn adm-btn-primary" onClick={() => onNavigate("content-intelligence")}>
            Content Intelligence
          </button>
        </div>
      </div>

      {error ? (
        <div className="adm-panel">
          <div className="adm-empty" style={{ color: "#B91C1C" }}>{error}</div>
        </div>
      ) : null}

      <div className="adm-kpi-strip">
        <div className="adm-kpi-cell">
          <div className="adm-kpi-label">Tracked Lifetime Streams</div>
          <div className="adm-kpi-value">{loading ? "—" : fmt(data?.trackedLifetimeSpotifyStreams)}</div>
          <div className="adm-kpi-note">Spotify catalog (verified)</div>
        </div>
        <div className="adm-kpi-cell">
          <div className="adm-kpi-label">Tracked Lifetime Views</div>
          <div className="adm-kpi-value">{loading ? "—" : fmt(data?.trackedLifetimeYoutubeViews)}</div>
          <div className="adm-kpi-note">YouTube official (verified)</div>
        </div>
        <div className="adm-kpi-cell">
          <div className="adm-kpi-label">Tracked Entities</div>
          <div className="adm-kpi-value">
            {loading ? "—" : `${(data?.trackedSongs || 0) + (data?.trackedArtists || 0) + (data?.trackedAlbums || 0)}`}
          </div>
          <div className="adm-kpi-note">
            {data ? `${data.trackedSongs} songs · ${data.trackedArtists} artists · ${data.trackedAlbums} albums` : "—"}
          </div>
        </div>
        <div className="adm-kpi-cell">
          <div className="adm-kpi-label">Monitored DSPs</div>
          <div className="adm-kpi-value">{loading ? "—" : data?.monitoredDsps ?? 0}</div>
          <div className="adm-kpi-note">
            Last sync: {loading ? "—" : fmtDate(data?.latestSyncAt ?? null)}
          </div>
        </div>
      </div>

      <div className="adm-two-col">
        <div className="adm-panel">
          <div className="adm-panel-head">
            <h2 className="adm-panel-title">Recent Daily YouTube Views Trend</h2>
            <span className="adm-badge">Verified Snapshots</span>
          </div>
          <div className="adm-panel-body">
            {loading ? (
              <div className="adm-empty">Loading trend...</div>
            ) : !data?.trendPoints.length ? (
              <div className="adm-empty">No historical daily snapshots recorded yet.</div>
            ) : (
              data.trendPoints.map((pt) => (
                <div key={pt.label} className="adm-bar-row">
                  <span style={{ color: "#6B7280" }}>{pt.label}</span>
                  <div className="adm-bar-track">
                    <div
                      className="adm-bar-fill"
                      style={{ width: `${Math.max(4, (pt.value / maxTrend) * 100)}%` }}
                    />
                  </div>
                  <span className="adm-mono" style={{ textAlign: "right", fontWeight: 500 }}>
                    {fmt(pt.value)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="adm-panel">
          <div className="adm-panel-head">
            <h2 className="adm-panel-title">Daily &amp; Weekly Activity Snapshot</h2>
            <span className="adm-badge adm-badge-cobalt">Private</span>
          </div>
          <div className="adm-panel-body" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", borderBottom: "1px solid #E5E7EB", paddingBottom: "10px" }}>
              <span style={{ color: "#4B5563" }}>YouTube Daily Views (Top Chart)</span>
              <strong className="adm-mono">{loading ? "—" : fmt(data?.latestYoutubeDailyViews)}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", borderBottom: "1px solid #E5E7EB", paddingBottom: "10px" }}>
              <span style={{ color: "#4B5563" }}>YouTube Weekly Song Views</span>
              <strong className="adm-mono">{loading ? "—" : fmt(data?.latestYoutubeWeeklyViews)}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", borderBottom: "1px solid #E5E7EB", paddingBottom: "10px" }}>
              <span style={{ color: "#4B5563" }}>Spotify Daily Tracked Streams</span>
              <strong className="adm-mono">{loading ? "—" : fmt(data?.latestSpotifyDailyStreams)}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", borderBottom: "1px solid #E5E7EB", paddingBottom: "10px" }}>
              <span style={{ color: "#4B5563" }}>Pending DSP Mappings</span>
              <strong className="adm-mono">{loading ? "—" : data?.pendingMappings ?? 0}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
              <span style={{ color: "#4B5563" }}>Unverified TZ Artists</span>
              <strong className="adm-mono">{loading ? "—" : data?.unverifiedArtists ?? 0}</strong>
            </div>
          </div>
        </div>
      </div>

      <AdminDataTable
        loading={loading}
        rows={(data?.topDailyMovers || []).map((m, i) => ({ ...m, id: `${m.dsp}-${m.rank}-${i}` }))}
        searchPlaceholder="Search daily leaders..."
        searchFn={(r, q) =>
          r.title.toLowerCase().includes(q) ||
          r.artist.toLowerCase().includes(q) ||
          r.dsp.toLowerCase().includes(q)
        }
        pageSize={10}
        columns={[
          { key: "dsp", label: "Platform", render: (r) => <span className="adm-badge">{r.dsp}</span> },
          { key: "rank", label: "Rank", render: (r) => <strong className="adm-mono">#{r.rank}</strong>, sortValue: (r) => r.rank },
          { key: "title", label: "Title", render: (r) => <span style={{ fontWeight: 500 }}>{r.title}</span> },
          { key: "artist", label: "Artist", render: (r) => <span style={{ color: "#6B7280" }}>{r.artist}</span> },
          {
            key: "metric",
            label: "Performance",
            align: "right",
            sortValue: (r) => r.metricValue,
            render: (r) => (
              <span className="adm-mono" style={{ fontWeight: 600 }}>
                {r.metricValue !== null ? `${fmt(r.metricValue)} ${r.metricUnit}` : "Unavailable"}
              </span>
            ),
          },
        ]}
      />
    </div>
  );
}
