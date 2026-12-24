"use client";

import React, { useEffect, useState } from "react";
import { AdminDataTable } from "./AdminDataTable";

interface InfraPayload {
  sources: Array<{
    dspSlug: string;
    name: string;
    status: string;
    updateFrequency: string;
    platformWeight: number;
    includeInAggregate: boolean;
    availableMetrics: string[];
    unavailableNote: string;
    lastAttemptedAt: string | null;
    lastSucceededAt: string | null;
    freshness: string;
    errorStatus: string | null;
  }>;
  youtubeSources: Array<{
    sourceKey: string;
    displayName: string;
    period: string;
    lastSuccessAt: string | null;
    lastFailureAt: string | null;
    lastError: string | null;
  }>;
  ingestionLogs: Array<{
    id: string;
    sourceKey: string;
    dsp: string;
    triggerType: string;
    status: string;
    itemsCollected: number;
    anomaliesDetected: number;
    retryCount: number;
    lastAttemptedAt: string;
    lastSucceededAt: string | null;
    errorMessage: string | null;
    durationMs: number | null;
  }>;
  dataQuality: {
    missingArtworkSongs: number;
    missingArtworkAllTime: number;
    pendingMappings: number;
    unverifiedArtists: number;
    historicalSnapshotsStored: number;
  };
  cronSchedule: string;
}

function fmtDate(iso: string | null): string {
  if (!iso) return "Unavailable";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function DataInfrastructureSection({
  mode,
}: {
  mode: "data-sources" | "automated-ingestion" | "ingestion-logs" | "data-quality";
}) {
  const [data, setData] = useState<InfraPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch("/api/admin/infrastructure")
      .then((r) => r.json())
      .then((j) => setData(j.data || null))
      .finally(() => setLoading(false));
  }, [mode]);

  if (mode === "data-quality") {
    const q = data?.dataQuality;
    return (
      <div>
        <div className="adm-page-head">
          <div>
            <h1 className="adm-page-title">Data Quality</h1>
            <p className="adm-page-sub">Automated audit of missing metadata, pending canonical matches, and historical snapshot integrity.</p>
          </div>
        </div>
        <div className="adm-kpi-strip">
          <div className="adm-kpi-cell">
            <div className="adm-kpi-label">Historical Snapshots</div>
            <div className="adm-kpi-value">{loading ? "—" : q?.historicalSnapshotsStored ?? 0}</div>
            <div className="adm-kpi-note">Immutable time-series rows</div>
          </div>
          <div className="adm-kpi-cell">
            <div className="adm-kpi-label">Pending DSP Mappings</div>
            <div className="adm-kpi-value">{loading ? "—" : q?.pendingMappings ?? 0}</div>
            <div className="adm-kpi-note">Awaiting canonical review</div>
          </div>
          <div className="adm-kpi-cell">
            <div className="adm-kpi-label">Unverified TZ Artists</div>
            <div className="adm-kpi-value">{loading ? "—" : q?.unverifiedArtists ?? 0}</div>
            <div className="adm-kpi-note">Flagged for editorial check</div>
          </div>
          <div className="adm-kpi-cell">
            <div className="adm-kpi-label">Missing Cover Art</div>
            <div className="adm-kpi-value">{loading ? "—" : (q?.missingArtworkSongs ?? 0) + (q?.missingArtworkAllTime ?? 0)}</div>
            <div className="adm-kpi-note">{q ? `${q.missingArtworkSongs} songs · ${q.missingArtworkAllTime} all-time` : "—"}</div>
          </div>
        </div>
      </div>
    );
  }

  if (mode === "ingestion-logs") {
    return (
      <div>
        <div className="adm-page-head">
          <div>
            <h1 className="adm-page-title">Ingestion Logs</h1>
            <p className="adm-page-sub">Detailed execution history for scheduled collection jobs, retries, and anomaly counts.</p>
          </div>
        </div>
        <AdminDataTable
          loading={loading}
          rows={data?.ingestionLogs || []}
          searchPlaceholder="Search source or status..."
          searchFn={(r, q) =>
            r.sourceKey.toLowerCase().includes(q) ||
            r.dsp.toLowerCase().includes(q) ||
            r.status.toLowerCase().includes(q)
          }
          exportFilename="bongo-ingestion-logs.csv"
          columns={[
            { key: "source", label: "Source", render: (r) => <strong>{r.sourceKey}</strong>, csvValue: (r) => r.sourceKey },
            { key: "dsp", label: "DSP", render: (r) => <span className="adm-badge">{r.dsp}</span>, csvValue: (r) => r.dsp },
            {
              key: "status",
              label: "Status",
              render: (r) => (
                <span className={`adm-badge ${r.status === "success" ? "adm-badge-success" : r.status === "failed" ? "adm-badge-danger" : "adm-badge-warn"}`}>
                  {r.status}
                </span>
              ),
              csvValue: (r) => r.status,
            },
            { key: "items", label: "Collected", align: "right", render: (r) => <span className="adm-mono">{r.itemsCollected}</span>, sortValue: (r) => r.itemsCollected },
            { key: "retries", label: "Retries", align: "center", render: (r) => r.retryCount },
            { key: "attempted", label: "Last Attempted", render: (r) => fmtDate(r.lastAttemptedAt) },
            { key: "succeeded", label: "Last Succeeded", render: (r) => fmtDate(r.lastSucceededAt) },
          ]}
        />
      </div>
    );
  }

  if (mode === "automated-ingestion") {
    return (
      <div>
        <div className="adm-page-head">
          <div>
            <h1 className="adm-page-title">Automated Ingestion</h1>
            <p className="adm-page-sub">
              Fully automated scheduled collection pipeline. Manual sync controls are disabled to preserve data integrity.
            </p>
          </div>
          <span className="adm-badge adm-badge-success">Schedule: {data?.cronSchedule || "0 21 * * *"}</span>
        </div>

        <AdminDataTable
          loading={loading}
          rows={(data?.sources || []).map((s) => ({ ...s, id: s.dspSlug }))}
          searchPlaceholder="Search pipelines..."
          searchFn={(r, q) => r.name.toLowerCase().includes(q) || r.status.toLowerCase().includes(q)}
          columns={[
            { key: "name", label: "Pipeline", render: (r) => <strong>{r.name}</strong> },
            { key: "freq", label: "Cadence", render: (r) => r.updateFrequency || "Daily" },
            { key: "fresh", label: "Freshness", render: (r) => <span className={`adm-badge ${r.freshness.startsWith("Fresh") ? "adm-badge-success" : r.freshness.startsWith("Stale") ? "adm-badge-danger" : "adm-badge-warn"}`}>{r.freshness}</span> },
            { key: "attempted", label: "Last Attempted", render: (r) => fmtDate(r.lastAttemptedAt) },
            { key: "succeeded", label: "Last Succeeded", render: (r) => fmtDate(r.lastSucceededAt) },
            { key: "status", label: "State", render: (r) => <span className={`adm-badge ${r.status === "operational" ? "adm-badge-success" : "adm-badge-warn"}`}>{r.status}</span> },
          ]}
        />
      </div>
    );
  }

  // Default: Data Sources
  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-page-title">Data Sources</h1>
          <p className="adm-page-sub">Connected DSP connectors, native metric coverage, and aggregate weighting status.</p>
        </div>
      </div>
      <AdminDataTable
        loading={loading}
        rows={(data?.sources || []).map((s) => ({ ...s, id: s.dspSlug }))}
        searchPlaceholder="Search DSP sources..."
        searchFn={(r, q) => r.name.toLowerCase().includes(q)}
        columns={[
          { key: "name", label: "Platform", render: (r) => <strong>{r.name}</strong> },
          { key: "status", label: "Status", render: (r) => <span className={`adm-badge ${r.status === "operational" ? "adm-badge-success" : r.status === "unsupported" ? "adm-badge-danger" : "adm-badge-warn"}`}>{r.status}</span> },
          { key: "agg", label: "In Flagship", render: (r) => r.includeInAggregate ? <span className="adm-badge adm-badge-cobalt">Yes ({r.platformWeight}x)</span> : <span style={{ color: "#6B7280" }}>Excluded</span> },
          { key: "fresh", label: "Data Freshness", render: (r) => r.freshness },
          { key: "metrics", label: "Supported Metrics", render: (r) => r.availableMetrics.join(", ") || "Unavailable" },
        ]}
      />
    </div>
  );
}
