"use client";

import React, { useEffect, useState } from "react";
import { Check, Sparkles, Trash2 } from "lucide-react";
import { AdminDataTable } from "./AdminDataTable";
import type { ContentDiscovery } from "@/lib/intelligence";

interface ContentItemRow {
  id: string;
  discovery_key: string;
  content_type: string;
  platform_target: string;
  headline: string;
  supporting_stat: string;
  caption: string;
  hashtags: string;
  entity_title: string;
  entity_artist: string;
  dsp: string;
  chart_name: string;
  measurement_period: string;
  verification_status: string;
  graphic_url: string | null;
  target_url: string;
  status: "draft" | "pending_approval" | "approved" | "scheduled" | "published";
  approved_by: string | null;
  approved_at: string | null;
  updated_at: string;
}

export function ContentIntelligenceSection({
  mode,
}: {
  mode: "content-intelligence" | "content-library" | "publishing";
}) {
  const [discoveries, setDiscoveries] = useState<ContentDiscovery[]>([]);
  const [items, setItems] = useState<ContentItemRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [platformTarget, setPlatformTarget] = useState("instagram_feed");
  const [editCaption, setEditCaption] = useState("");
  const [editHashtags, setEditHashtags] = useState("");

  const loadAll = () => {
    setLoading(true);
    fetch("/api/admin/content")
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) {
          setDiscoveries(j.discoveries || []);
          setItems(j.items || []);
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll();
  }, [mode]);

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
        setNotice(`Draft created for "${d.entityTitle}" — ready in Content Library.`);
        loadAll();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleStatusUpdate = async (
    id: string,
    status: ContentItemRow["status"],
    extra?: { caption?: string; hashtags?: string }
  ) => {
    setBusyKey(id);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/content", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status, ...extra }),
      });
      const j = await res.json();
      if (!res.ok || !j.ok) {
        setNotice(j.error || "Update failed.");
      } else {
        setNotice(`Content status updated to ${status}.`);
        loadAll();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyKey(id);
    try {
      await fetch(`/api/admin/content?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      loadAll();
    } finally {
      setBusyKey(null);
    }
  };

  if (mode === "content-intelligence") {
    return (
      <div>
        <div className="adm-page-head">
          <div>
            <h1 className="adm-page-title">Content Intelligence</h1>
            <p className="adm-page-sub">
              Automated discovery of verified statistics, chart movers, and milestones ready for social publishing.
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
          <div className="adm-panel" style={{ padding: "10px 16px", background: "#EEF4FC", borderColor: "#C7DCF8", color: "#0756C9", fontSize: "13px" }}>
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
            { key: "cat", label: "Type", render: (r) => <span className="adm-badge adm-badge-cobalt">{r.category}</span> },
            {
              key: "headline",
              label: "Verified Discovery",
              render: (r) => (
                <div>
                  <div style={{ fontWeight: 600 }}>{r.headline}</div>
                  <div style={{ fontSize: "12px", color: "#4B5563", marginTop: "2px" }}>{r.supportingStat}</div>
                  <div style={{ fontSize: "11px", color: "#6B7280", marginTop: "2px" }}>{r.sourceLabel} · {r.measurementPeriod}</div>
                </div>
              ),
            },
            { key: "dsp", label: "Source", render: (r) => <span className="adm-badge">{r.dsp}</span> },
            { key: "verify", label: "Verification", render: (r) => <span className="adm-badge adm-badge-success">{r.verificationStatus}</span> },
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

  const visibleItems =
    mode === "publishing"
      ? items.filter((i) => i.status === "pending_approval" || i.status === "approved" || i.status === "scheduled" || i.status === "published")
      : items;

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-page-title">
            {mode === "publishing" ? "Publishing & Approvals" : "Content Library"}
          </h1>
          <p className="adm-page-sub">
            {mode === "publishing"
              ? "Mandatory administrator approval gate — unapproved drafts cannot be scheduled or published."
              : "Review generated graphics, edit captions and hashtags, and approve posts for publishing."}
          </p>
        </div>
      </div>

      {notice ? (
        <div className="adm-panel" style={{ padding: "10px 16px", background: "#EEF4FC", borderColor: "#C7DCF8", color: "#0756C9", fontSize: "13px" }}>
          {notice}
        </div>
      ) : null}

      <AdminDataTable
        loading={loading}
        rows={visibleItems}
        searchPlaceholder="Search content library..."
        searchFn={(r, q) =>
          r.headline.toLowerCase().includes(q) ||
          r.entity_title.toLowerCase().includes(q) ||
          r.status.toLowerCase().includes(q)
        }
        emptyMessage={
          mode === "publishing"
            ? "No items in approval or publishing queue yet."
            : "No generated drafts yet. Go to Content Intelligence to turn verified discoveries into posts."
        }
        onRowClick={(r) => {
          setEditCaption(r.caption);
          setEditHashtags(r.hashtags);
        }}
        drawerTitle={(r) => r.headline}
        renderDrawer={(r, close) => (
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {r.graphic_url ? (
              <div style={{ border: "1px solid #E5E7EB", borderRadius: "8px", overflow: "hidden", background: "#111827" }}>
                <img src={r.graphic_url} alt={r.headline} style={{ width: "100%", display: "block" }} />
              </div>
            ) : null}

            <div style={{ fontSize: "12px", color: "#6B7280" }}>
              Source: <strong>{r.dsp}</strong> · {r.measurement_period} · Status:{" "}
              <span className="adm-badge">{r.status}</span>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 500, marginBottom: "5px" }}>Caption</label>
              <textarea
                className="adm-textarea"
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 500, marginBottom: "5px" }}>Hashtags</label>
              <input
                type="text"
                className="adm-input"
                value={editHashtags}
                onChange={(e) => setEditHashtags(e.target.value)}
                style={{ width: "100%" }}
              />
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              <button
                type="button"
                className="adm-btn"
                onClick={() => handleStatusUpdate(r.id, r.status, { caption: editCaption, hashtags: editHashtags })}
              >
                Save Edits
              </button>
              {r.status !== "approved" && r.status !== "published" ? (
                <button
                  type="button"
                  className="adm-btn adm-btn-primary"
                  onClick={() => {
                    handleStatusUpdate(r.id, "approved", { caption: editCaption, hashtags: editHashtags });
                    close();
                  }}
                >
                  <Check size={13} />
                  Approve Content
                </button>
              ) : null}
              {r.status === "approved" ? (
                <button
                  type="button"
                  className="adm-btn adm-btn-primary"
                  onClick={() => {
                    handleStatusUpdate(r.id, "published");
                    close();
                  }}
                >
                  Mark Published
                </button>
              ) : null}
              <button
                type="button"
                className="adm-btn adm-btn-danger"
                onClick={() => {
                  handleDelete(r.id);
                  close();
                }}
              >
                <Trash2 size={13} />
                Delete
              </button>
            </div>
          </div>
        )}
        columns={[
          { key: "headline", label: "Headline", render: (r) => <div><div style={{ fontWeight: 500 }}>{r.headline}</div><div style={{ fontSize: "11.5px", color: "#6B7280" }}>{r.supporting_stat}</div></div> },
          { key: "target", label: "Format", render: (r) => <span className="adm-badge">{r.platform_target}</span> },
          {
            key: "status",
            label: "Status",
            render: (r) => (
              <span
                className={`adm-badge ${
                  r.status === "approved" || r.status === "published"
                    ? "adm-badge-success"
                    : r.status === "draft"
                    ? "adm-badge-warn"
                    : "adm-badge-cobalt"
                }`}
              >
                {r.status}
              </span>
            ),
          },
          { key: "approved", label: "Approved By", render: (r) => <span style={{ color: "#6B7280" }}>{r.approved_by || "—"}</span> },
        ]}
      />
    </div>
  );
}
