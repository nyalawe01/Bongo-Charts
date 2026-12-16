"use client";

import React, { useCallback, useEffect, useState } from "react";
import { DspLogo } from "./DspIcons";
import type { DspIntegrationRecord } from "@/lib/dsp-registry";

interface EditionRow {
  period_type: "weekly" | "monthly";
  period_key: string;
  publication_date: string;
  edition_status: "preliminary" | "finalized";
  last_updated_at: string;
}

export function DspRegistryAdminPanel() {
  const [integrations, setIntegrations] = useState<DspIntegrationRecord[]>([]);
  const [editions, setEditions] = useState<EditionRow[]>([]);
  const [weightEdits, setWeightEdits] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/admin/dsp-registry", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as {
      integrations?: DspIntegrationRecord[];
      editions?: EditionRow[];
      weeklyEditions?: EditionRow[];
      monthlyEditions?: EditionRow[];
    };
    const list = Array.isArray(data.integrations) ? data.integrations : [];
    const combinedEditions = Array.isArray(data.editions)
      ? data.editions
      : [
          ...(Array.isArray(data.weeklyEditions) ? data.weeklyEditions : []),
          ...(Array.isArray(data.monthlyEditions) ? data.monthlyEditions : []),
        ];
    setIntegrations(list);
    setEditions(combinedEditions);
    const weights: Record<string, string> = {};
    for (const d of list) {
      weights[d.dsp_slug] = String(d.platform_weight);
    }
    setWeightEdits(weights);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveDsp = async (dsp: DspIntegrationRecord, nextInclude?: boolean) => {
    setSaving(dsp.dsp_slug);
    setMessage(null);
    try {
      const weightNum = Number(weightEdits[dsp.dsp_slug] ?? dsp.platform_weight);
      const res = await fetch("/api/admin/dsp-registry", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: dsp.dsp_slug,
          weight: Number.isFinite(weightNum) ? weightNum : dsp.platform_weight,
          includeInAggregate:
            typeof nextInclude === "boolean" ? nextInclude : dsp.include_in_aggregate,
        }),
      });
      if (res.ok) {
        setMessage(`Updated ${dsp.name} and recomputed All-DSP charts.`);
        await loadData();
      } else {
        setMessage(`Failed to update ${dsp.name}.`);
      }
    } finally {
      setSaving(null);
    }
  };

  const handleToggleEdition = async (ed: EditionRow) => {
    const key = `${ed.period_type}:${ed.period_key}`;
    setSaving(key);
    setMessage(null);
    try {
      const nextStatus = ed.edition_status === "finalized" ? "preliminary" : "finalized";
      const res = await fetch("/api/admin/dsp-registry", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          editionPeriodType: ed.period_type,
          editionPeriodKey: ed.period_key,
          editionStatus: nextStatus,
        }),
      });
      if (res.ok) {
        setMessage(`Marked ${ed.period_type} edition ${ed.period_key} as ${nextStatus}.`);
        await loadData();
      }
    } finally {
      setSaving(null);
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
            <div className="all-platforms-badge" style={{ marginBottom: 6 }}>
              DSP REGISTRY &amp; SCORING WEIGHTS
            </div>
            <h2 className="section-heading" style={{ fontSize: "1.45rem" }}>
              Platform Integration Registry &amp; Aggregate Weights
            </h2>
          </div>
          {message && (
            <div className="status-pill operational" style={{ fontSize: "0.78rem" }}>
              {message}
            </div>
          )}
        </div>

        <div style={{ overflowX: "auto" }}>
          <table className="chart-table">
            <thead>
              <tr>
                <th>DSP</th>
                <th>STATUS</th>
                <th>ROLE</th>
                <th>CATEGORIES</th>
                <th>WEIGHT</th>
                <th>IN ALL-DSP</th>
                <th style={{ textAlign: "right" }}>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {integrations.map((dsp) => (
                <tr key={dsp.dsp_slug}>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <DspLogo slug={dsp.dsp_slug} size={20} />
                      <div>
                        <div style={{ fontWeight: 700 }}>{dsp.name}</div>
                        <div style={{ fontSize: "0.74rem", color: "var(--ink-soft)" }}>
                          {dsp.country_coverage}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`status-pill ${dsp.status}`}>{dsp.status.toUpperCase()}</span>
                  </td>
                  <td style={{ color: "var(--ink-soft)" }}>
                    {dsp.is_discovery_platform ? "Discovery" : "Streaming"}
                  </td>
                  <td style={{ fontSize: "0.82rem" }}>
                    {dsp.supported_categories.length > 0
                      ? dsp.supported_categories.join(", ")
                      : "None"}
                  </td>
                  <td>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      max="3"
                      value={weightEdits[dsp.dsp_slug] ?? String(dsp.platform_weight)}
                      onChange={(e) =>
                        setWeightEdits((prev) => ({ ...prev, [dsp.dsp_slug]: e.target.value }))
                      }
                      className="editorial-input"
                      style={{ width: 82, padding: "4px 8px" }}
                      disabled={dsp.status === "unsupported"}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`pill-btn ${dsp.include_in_aggregate ? "active" : ""}`}
                      disabled={dsp.status === "unsupported" || saving === dsp.dsp_slug}
                      onClick={() => handleSaveDsp(dsp, !dsp.include_in_aggregate)}
                    >
                      {dsp.include_in_aggregate ? "Included" : "Excluded"}
                    </button>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: "6px 12px", fontSize: "0.78rem" }}
                      disabled={dsp.status === "unsupported" || saving === dsp.dsp_slug}
                      onClick={() => handleSaveDsp(dsp)}
                    >
                      {saving === dsp.dsp_slug ? "Saving..." : "Save & Recompute"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {editions.length > 0 && (
          <div style={{ marginTop: 22, paddingTop: 18, borderTop: "1px solid var(--border)" }}>
            <h3 className="section-heading" style={{ fontSize: "1.1rem", marginBottom: 10 }}>
              Chart Editions (Preliminary / Finalized)
            </h3>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {editions.slice(0, 8).map((ed) => {
                const key = `${ed.period_type}:${ed.period_key}`;
                return (
                  <button
                    key={key}
                    type="button"
                    className="pill-btn"
                    disabled={saving === key}
                    onClick={() => handleToggleEdition(ed)}
                  >
                    <strong style={{ textTransform: "capitalize" }}>{ed.period_type}</strong>{" "}
                    {ed.period_key} ·{" "}
                    <span
                      style={{
                        color:
                          ed.edition_status === "finalized"
                            ? "var(--cobalt)"
                            : "var(--ink-soft)",
                        fontWeight: 700,
                      }}
                    >
                      {ed.edition_status.toUpperCase()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
