"use client";

import React, { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { AdminDataTable } from "./AdminDataTable";
import type { ContentDiscovery } from "@/lib/intelligence";

export function ContentIntelligenceSection() {
  const [discoveries, setDiscoveries] = useState<ContentDiscovery[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [platformTarget, setPlatformTarget] = useState("instagram_feed");

  const loadAll = () => {
    setLoading(true);
    fetch("/api/admin/content")
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) {
          setDiscoveries(j.discoveries || []);
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleGenerateDraft = async (d: ContentDiscovery) => {
    setBusyKey(d.discoveryKey);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ discoveryKey: d.discoveryKey, platformTarget }),
      });
      const j = await res.json();
      if (!res.ok || !j.ok) {
        setNotice(j.error || "Could not create draft.");
      } else {
        setNotice(`Draft saved for "${d.entityTitle}".`);
        loadAll();
      }
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-page-title">Content Intelligence</h1>
          <p className="adm-page-sub">
            Automated discovery of verified statistics, chart movers, and milestones.
          </p>
        </div>
        <select
          className="adm-select"
          value={platformTarget}
          onChange={(e) => setPlatformTarget(e.target.value)}
        >
          <option value="instagram_feed">Instagram Feed (4:5)</option>
          <option value="instagram_story">Instagram Story (9:16)</option>
          <option value="x_post">X Post (16:9)</option>
          <option value="facebook_post">Facebook Post (4:5)</option>
        </select>
      </div>

      {notice ? (
        <div
          className="adm-panel"
          style={{
            padding: "10px 16px",
            background: "#EEF4FC",
            borderColor: "#C7DCF8",
            color: "#0756C9",
            fontSize: "13px",
          }}
        >
          {notice}
        </div>
      ) : null}

      <AdminDataTable
        loading={loading}
        rows={discoveries.map((d) => ({ ...d, id: d.discoveryKey }))}
        searchPlaceholder="Search verified discoveries..."
        searchFn={(r, q) =>
          r.headline.toLowerCase().includes(q) ||
          r.supportingStat.toLowerCase().includes(q) ||
          r.dsp.toLowerCase().includes(q)
        }
        columns={[
          {
            key: "cat",
            label: "Type",
            render: (r) => <span className="adm-badge adm-badge-cobalt">{r.category}</span>,
          },
          {
            key: "headline",
            label: "Verified Discovery",
            render: (r) => (
              <div>
                <div style={{ fontWeight: 600 }}>{r.headline}</div>
                <div style={{ fontSize: "12px", color: "#4B5563", marginTop: "2px" }}>
                  {r.supportingStat}
                </div>
                <div style={{ fontSize: "11px", color: "#6B7280", marginTop: "2px" }}>
                  {r.sourceLabel} · {r.measurementPeriod}
                </div>
              </div>
            ),
          },
          { key: "dsp", label: "Source", render: (r) => <span className="adm-badge">{r.dsp}</span> },
          {
            key: "verify",
            label: "Verification",
            render: (r) => <span className="adm-badge adm-badge-success">{r.verificationStatus}</span>,
          },
          {
            key: "action",
            label: "Action",
            align: "right",
            render: (r) => (
              <button
                type="button"
                className="adm-btn adm-btn-primary"
                disabled={busyKey === r.discoveryKey}
                onClick={(e) => {
                  e.stopPropagation();
                  handleGenerateDraft(r);
                }}
              >
                <Sparkles size={13} />
                {busyKey === r.discoveryKey ? "Creating..." : "Create Draft"}
              </button>
            ),
          },
        ]}
      />
    </div>
  );
}
