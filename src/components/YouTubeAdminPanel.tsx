"use client";

import React, { useCallback, useEffect, useState } from "react";
import type { YouTubeSourceKey } from "@/lib/connectors/serpapi-youtube";

interface SourceRow {
  source_key: YouTubeSourceKey;
  display_name: string;
  chart_type: string;
  period: string;
  source_url: string;
  last_success_at: string | null;
  last_failure_at: string | null;
  last_error: string | null;
  latest_reporting_date: string | null;
  latest_entry_count: number | null;
}

interface LogRow {
  id: number;
  source_key: string;
  trigger_type: string;
  status: string;
  reporting_date: string | null;
  entries_imported: number;
  warnings: string[];
  error_message: string | null;
  duration_ms: number | null;
  created_at: string;
}

export function YouTubeAdminPanel() {
  const [provider, setProvider] = useState("SerpApi (youtube_charts)");
  const [serpApiConfigured, setSerpApiConfigured] = useState(false);
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [sources, setSources] = useState<SourceRow[]>([]);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [uploadSource, setUploadSource] = useState<YouTubeSourceKey>("youtube_songs_weekly_tz");
  const [uploadJson, setUploadJson] = useState("");

  const loadStatus = useCallback(async () => {
    const res = await fetch("/api/ingest/youtube", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as {
      provider: string;
      serpApiConfigured: boolean;
      supabaseConfigured: boolean;
      sources: SourceRow[];
      logs: LogRow[];
    };
    setProvider(data.provider);
    setSerpApiConfigured(data.serpApiConfigured);
    setSupabaseConfigured(data.supabaseConfigured);
    setSources(data.sources);
    setLogs(data.logs);
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const triggerSync = async (sourceKeys?: YouTubeSourceKey[], force = false) => {
    const key = sourceKeys ? sourceKeys.join(",") : "all";
    setBusyKey(key);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/ingest/youtube", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-trigger": "1",
        },
        body: JSON.stringify({
          sources: sourceKeys,
          triggerType: "manual_admin",
          force,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        outcomes?: Array<{ sourceKey: string; status: string; entriesImported: number }>;
      };
      if (res.ok && data.outcomes) {
        const summary = data.outcomes
          .map((o) => `${o.sourceKey}: ${o.status} (${o.entriesImported})`)
          .join(" · ");
        setStatusMsg(summary);
      } else {
        setStatusMsg(data.error || "Sync failed — check import logs below.");
      }
      await loadStatus();
    } finally {
      setBusyKey(null);
    }
  };

  const handleManualUpload = async () => {
    if (!uploadJson.trim()) return;
    setBusyKey("upload");
    setStatusMsg(null);
    try {
      const parsed = JSON.parse(uploadJson) as Array<Record<string, unknown>>;
      if (!Array.isArray(parsed)) {
        setStatusMsg("Manual fallback JSON must be an array of chart entries.");
        return;
      }
      const res = await fetch("/api/ingest/youtube", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-trigger": "1",
        },
        body: JSON.stringify({
          force: true,
          manualUpload: {
            sourceKey: uploadSource,
            entries: parsed,
          },
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      setStatusMsg(
        data.ok
          ? `Imported ${parsed.length} entries into ${uploadSource}.`
          : data.error || "Manual upload failed."
      );
      if (data.ok) setUploadJson("");
      await loadStatus();
    } catch {
      setStatusMsg("Invalid JSON format. Provide an array of { rank, title, artist, views }.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section className="page-shell" style={{ paddingBottom: 0 }}>
      <div className="panel" style={{ padding: 24, marginBottom: 24 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 16,
          }}
        >
          <div>
            <h2 className="section-heading" style={{ fontSize: "1.45rem" }}>
              YouTube Charts Data Management (Tanzania)
            </h2>
            <p className="section-sub">
              Provider: <strong>{provider}</strong> · SerpApi:{" "}
              <strong>{serpApiConfigured ? "Connected" : "Set SERPAPI_KEY"}</strong> · Supabase:{" "}
              <strong>{supabaseConfigured ? "Connected" : "SQLite Fallback Active"}</strong>
            </p>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn-primary"
              style={{ padding: "8px 16px", fontSize: "0.84rem" }}
              disabled={busyKey !== null}
              onClick={() => triggerSync(undefined, true)}
            >
              {busyKey === "all" ? "Syncing All 4 Charts..." : "Sync All 4 YouTube TZ Charts"}
            </button>
          </div>
        </div>

        {statusMsg && (
          <div
            className="status-pill operational"
            style={{ marginBottom: 14, display: "inline-block", fontSize: "0.78rem" }}
          >
            {statusMsg}
          </div>
        )}

        <div style={{ overflowX: "auto" }}>
          <table className="chart-table">
            <thead>
              <tr>
                <th>YOUTUBE TZ CHART SOURCE</th>
                <th>PERIOD</th>
                <th>LATEST SNAPSHOT</th>
                <th>ENTRIES</th>
                <th>LAST SYNC</th>
                <th style={{ textAlign: "right" }}>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.source_key}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{s.display_name}</div>
                    {s.last_error && (
                      <div style={{ fontSize: "0.74rem", color: "#dc2626" }}>{s.last_error}</div>
                    )}
                  </td>
                  <td style={{ textTransform: "capitalize" }}>{s.period}</td>
                  <td style={{ fontFamily: "var(--font-code)", fontSize: "0.82rem" }}>
                    {s.latest_reporting_date || "—"}
                  </td>
                  <td style={{ fontFamily: "var(--font-code)", fontWeight: 700 }}>
                    {s.latest_entry_count ?? 0}
                  </td>
                  <td style={{ fontSize: "0.8rem", color: "var(--ink-soft)" }}>
                    {s.last_success_at ? s.last_success_at.slice(0, 16).replace("T", " ") : "Never"}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <button
                      type="button"
                      className="pill-btn"
                      disabled={busyKey !== null}
                      onClick={() => triggerSync([s.source_key], true)}
                    >
                      {busyKey === s.source_key ? "Syncing..." : "Sync Now"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Manual JSON Fallback Import */}
        <div style={{ marginTop: 22, paddingTop: 18, borderTop: "1px solid var(--border)" }}>
          <h3 className="section-heading" style={{ fontSize: "1.05rem", marginBottom: 8 }}>
            Manual JSON Fallback Import
          </h3>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
            <select
              className="editorial-input"
              value={uploadSource}
              onChange={(e) => setUploadSource(e.target.value as YouTubeSourceKey)}
            >
              {sources.map((s) => (
                <option key={s.source_key} value={s.source_key}>
                  {s.display_name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: "8px 14px", fontSize: "0.82rem" }}
              disabled={busyKey !== null || !uploadJson.trim()}
              onClick={handleManualUpload}
            >
              Import JSON Snapshot
            </button>
          </div>
          <textarea
            rows={3}
            value={uploadJson}
            onChange={(e) => setUploadJson(e.target.value)}
            placeholder='[{"rank":1,"title":"Song Title","artist":"Artist Name","views":450000}]'
            className="editorial-input"
            style={{ width: "100%", fontFamily: "var(--font-code)", fontSize: "0.78rem" }}
          />
        </div>

        {/* Recent Import Logs */}
        {logs.length > 0 && (
          <div style={{ marginTop: 22, paddingTop: 18, borderTop: "1px solid var(--border)" }}>
            <h3 className="section-heading" style={{ fontSize: "1.05rem", marginBottom: 8 }}>
              Recent Import Logs
            </h3>
            <div style={{ overflowX: "auto" }}>
              <table className="chart-table">
                <thead>
                  <tr>
                    <th>TIME</th>
                    <th>SOURCE</th>
                    <th>TRIGGER</th>
                    <th>STATUS</th>
                    <th>ENTRIES</th>
                    <th>NOTES</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.slice(0, 10).map((log) => (
                    <tr key={log.id}>
                      <td style={{ fontFamily: "var(--font-code)", fontSize: "0.76rem" }}>
                        {log.created_at.slice(0, 19).replace("T", " ")}
                      </td>
                      <td style={{ fontSize: "0.8rem" }}>{log.source_key}</td>
                      <td style={{ fontSize: "0.78rem", color: "var(--ink-soft)" }}>
                        {log.trigger_type}
                      </td>
                      <td>
                        <span
                          className={`status-pill ${
                            log.status === "success" ? "operational" : "partial"
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td style={{ fontFamily: "var(--font-code)" }}>{log.entries_imported}</td>
                      <td style={{ fontSize: "0.76rem", color: "var(--ink-soft)" }}>
                        {log.error_message || log.warnings.join("; ") || "OK"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
