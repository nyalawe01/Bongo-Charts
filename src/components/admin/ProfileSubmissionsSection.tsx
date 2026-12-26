"use client";

import React, { useEffect, useState } from "react";
import { Check, ExternalLink, Flag, Mail, RefreshCw, X } from "lucide-react";
import { AdminDataTable } from "./AdminDataTable";
import {
  DSP_KEYS,
  PLATFORM_LABELS,
  SOCIAL_KEYS,
  type LinkValidationResult,
  type PlatformKey,
} from "@/lib/submission-validator";

interface SubmissionItem {
  id: number;
  role: "artist" | "creator";
  fullName: string;
  email: string;
  phone: string;
  stageName: string;
  socialLinks: Record<string, string | undefined>;
  dspLinks: Record<string, string | undefined>;
  notes: string | null;
  status: "pending" | "flagged" | "approved" | "rejected";
  validation: Record<string, LinkValidationResult | undefined>;
  flaggedCount: number;
  adminNotes: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  connectedEntityId: string | null;
  createdAt: string;
}

interface Counts {
  all: number;
  pending: number;
  flagged: number;
  approved: number;
  rejected: number;
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function buildFollowUpMailto(sub: SubmissionItem): string {
  const flagged = Object.values(sub.validation).filter((v) => v?.status === "invalid") as LinkValidationResult[];
  const subject = encodeURIComponent(`Bongo Charts Profile Submission — ${sub.stageName}`);
  const issueLines =
    flagged.length > 0
      ? flagged.map((f) => `- ${PLATFORM_LABELS[f.key] || f.key}: ${f.raw} (${f.reason})`).join("\n")
      : "- Please confirm your official profile links.";
  const body = encodeURIComponent(
    `Hello ${sub.fullName},\n\nThank you for submitting ${sub.stageName} to Bongo Charts.\n\nWe noticed the following link(s) need attention before we can connect your profile for tracking:\n${issueLines}\n\nPlease reply with the correct link(s) so we can approve and track your profile.\n\nBest regards,\nBongo Charts Editorial Team`
  );
  return `mailto:${sub.email}?subject=${subject}&body=${body}`;
}

function linkStatusBadge(res: LinkValidationResult | undefined) {
  if (!res) return null;
  if (res.status === "valid") return <span className="adm-badge adm-badge-success">Verified</span>;
  if (res.status === "invalid") return <span className="adm-badge adm-badge-danger">Flagged</span>;
  return <span className="adm-badge adm-badge-warn">Check manually</span>;
}

function SubmissionDrawer({
  item,
  onUpdated,
}: {
  item: SubmissionItem;
  onUpdated: (next: SubmissionItem, msg: string) => void;
}) {
  const [stageName, setStageName] = useState(item.stageName);
  const [socialLinks, setSocialLinks] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const k of SOCIAL_KEYS) out[k] = item.socialLinks[k] || "";
    return out;
  });
  const [dspLinks, setDspLinks] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const k of DSP_KEYS) out[k] = item.dspLinks[k] || "";
    return out;
  });
  const [adminNotes, setAdminNotes] = useState(item.adminNotes || "");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setStageName(item.stageName);
    const sOut: Record<string, string> = {};
    for (const k of SOCIAL_KEYS) sOut[k] = item.socialLinks[k] || "";
    setSocialLinks(sOut);
    const dOut: Record<string, string> = {};
    for (const k of DSP_KEYS) dOut[k] = item.dspLinks[k] || "";
    setDspLinks(dOut);
    setAdminNotes(item.adminNotes || "");
    setErr(null);
  }, [item]);

  const runAction = async (
    action: "recheck" | "flag" | "reject" | "approve_and_connect",
    successMsg: string
  ) => {
    setBusy(action);
    setErr(null);
    try {
      const res = await fetch("/api/admin/submissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          action,
          stageName,
          socialLinks,
          dspLinks: item.role === "artist" ? dspLinks : {},
          adminNotes,
        }),
      });
      const j = (await res.json()) as {
        ok?: boolean;
        error?: string;
        submission?: SubmissionItem;
      };
      if (!res.ok || !j.ok || !j.submission) {
        setErr(j.error || "Action failed.");
        return;
      }
      onUpdated(j.submission, successMsg);
    } catch {
      setErr("Network error. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px", fontSize: "13px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          <span className="adm-badge adm-badge-cobalt">
            {item.role === "artist" ? "Artist" : "Content Creator"}
          </span>
          <span
            className={`adm-badge ${
              item.status === "approved"
                ? "adm-badge-success"
                : item.status === "flagged" || item.status === "rejected"
                ? "adm-badge-danger"
                : "adm-badge-warn"
            }`}
          >
            {item.status}
          </span>
          {item.connectedEntityId ? (
            <span className="adm-badge adm-badge-success">Linked: {item.connectedEntityId}</span>
          ) : null}
        </div>
        <a
          href={buildFollowUpMailto(item)}
          className="adm-btn"
          style={{ textDecoration: "none" }}
        >
          <Mail size={13} />
          Contact User
        </a>
      </div>

      {/* Submitter contact info */}
      <div style={{ padding: "12px", background: "#F9FAFB", borderRadius: "6px", display: "grid", gap: "6px" }}>
        <div><strong>Full Name:</strong> {item.fullName}</div>
        <div><strong>Email:</strong> {item.email}</div>
        <div><strong>Phone:</strong> {item.phone}</div>
        <div><strong>Submitted:</strong> {fmtDate(item.createdAt)}</div>
        {item.notes ? (
          <div style={{ marginTop: "4px", color: "#4B5563" }}>
            <strong>Notes:</strong> {item.notes}
          </div>
        ) : null}
      </div>

      {/* Editable Stage / Creator Name */}
      <div>
        <label style={{ display: "block", fontSize: "11.5px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>
          {item.role === "artist" ? "Artist / Stage Name" : "Creator Name"}
        </label>
        <input
          type="text"
          className="adm-input"
          value={stageName}
          onChange={(e) => setStageName(e.target.value)}
          style={{ width: "100%" }}
        />
      </div>

      {/* Social Media Links (both roles) */}
      <div style={{ borderTop: "1px solid #E5E7EB", paddingTop: "12px" }}>
        <div style={{ fontSize: "12px", fontWeight: 600, color: "#111827", marginBottom: "8px" }}>
          Social Media Links
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {SOCIAL_KEYS.map((key) => {
            const vr = item.validation[key];
            const val = socialLinks[key] || "";
            const openHref = vr?.normalizedUrl || (val.startsWith("http") ? val : "");
            return (
              <div key={key}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "4px" }}>
                  <span style={{ fontSize: "11.5px", fontWeight: 500, color: "#374151" }}>
                    {PLATFORM_LABELS[key as PlatformKey]}
                  </span>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    {val ? linkStatusBadge(vr) : null}
                    {openHref && val ? (
                      <a
                        href={openHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open link"
                        style={{ color: "#6B7280", display: "inline-flex" }}
                      >
                        <ExternalLink size={12} />
                      </a>
                    ) : null}
                  </div>
                </div>
                <input
                  type="text"
                  className="adm-input"
                  value={val}
                  onChange={(e) => setSocialLinks((p) => ({ ...p, [key]: e.target.value }))}
                  placeholder={`No ${PLATFORM_LABELS[key as PlatformKey]} link submitted`}
                  style={{ width: "100%" }}
                />
                {val && vr?.status === "invalid" ? (
                  <div style={{ fontSize: "11px", color: "#B91C1C", marginTop: "3px" }}>
                    {vr.reason}
                  </div>
                ) : null}
                {val && vr?.status === "check_manually" ? (
                  <div style={{ fontSize: "11px", color: "#92400E", marginTop: "3px" }}>
                    {vr.reason}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* DSP Links (Artists ONLY) */}
      {item.role === "artist" ? (
        <div style={{ borderTop: "1px solid #E5E7EB", paddingTop: "12px" }}>
          <div style={{ fontSize: "12px", fontWeight: 600, color: "#111827", marginBottom: "8px" }}>
            DSP &amp; Streaming Links
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {DSP_KEYS.map((key) => {
              const vr = item.validation[key];
              const val = dspLinks[key] || "";
              const openHref = vr?.normalizedUrl || (val.startsWith("http") ? val : "");
              return (
                <div key={key}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "4px" }}>
                    <span style={{ fontSize: "11.5px", fontWeight: 500, color: "#374151" }}>
                      {PLATFORM_LABELS[key as PlatformKey]}
                    </span>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      {val ? linkStatusBadge(vr) : null}
                      {openHref && val ? (
                        <a
                          href={openHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Open link"
                          style={{ color: "#6B7280", display: "inline-flex" }}
                        >
                          <ExternalLink size={12} />
                        </a>
                      ) : null}
                    </div>
                  </div>
                  <input
                    type="text"
                    className="adm-input"
                    value={val}
                    onChange={(e) => setDspLinks((p) => ({ ...p, [key]: e.target.value }))}
                    placeholder={`No ${PLATFORM_LABELS[key as PlatformKey]} link submitted`}
                    style={{ width: "100%" }}
                  />
                  {val && vr?.status === "invalid" ? (
                    <div style={{ fontSize: "11px", color: "#B91C1C", marginTop: "3px" }}>
                      {vr.reason}
                    </div>
                  ) : null}
                  {val && vr?.status === "check_manually" ? (
                    <div style={{ fontSize: "11px", color: "#92400E", marginTop: "3px" }}>
                      {vr.reason}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Admin Notes */}
      <div style={{ borderTop: "1px solid #E5E7EB", paddingTop: "12px" }}>
        <label style={{ display: "block", fontSize: "11.5px", fontWeight: 600, color: "#374151", marginBottom: "4px" }}>
          Internal Review Notes
        </label>
        <textarea
          rows={3}
          className="adm-input"
          value={adminNotes}
          onChange={(e) => setAdminNotes(e.target.value)}
          placeholder="Add notes (e.g., contacted user for valid Spotify link)..."
          style={{ width: "100%", height: "auto", padding: "8px 10px" }}
        />
      </div>

      {err ? (
        <div style={{ fontSize: "12px", color: "#B91C1C" }}>{err}</div>
      ) : null}

      {/* Actions */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", borderTop: "1px solid #E5E7EB", paddingTop: "14px" }}>
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          disabled={busy !== null}
          onClick={() =>
            runAction(
              "approve_and_connect",
              `${stageName} approved and connected for tracking starting on the next automated sync.`
            )
          }
        >
          <Check size={13} />
          {busy === "approve_and_connect" ? "Connecting..." : "Approve & Connect"}
        </button>

        <button
          type="button"
          className="adm-btn"
          disabled={busy !== null}
          onClick={() => runAction("recheck", `Links re-verified for ${stageName}.`)}
        >
          <RefreshCw size={13} />
          {busy === "recheck" ? "Checking..." : "Save & Re-check"}
        </button>

        <button
          type="button"
          className="adm-btn"
          disabled={busy !== null}
          onClick={() => runAction("flag", `${stageName} flagged for manual follow-up.`)}
        >
          <Flag size={13} />
          Flag
        </button>

        <button
          type="button"
          className="adm-btn adm-btn-danger"
          disabled={busy !== null}
          onClick={() => runAction("reject", `${stageName} marked as rejected.`)}
        >
          <X size={13} />
          Reject
        </button>
      </div>
    </div>
  );
}

export function ProfileSubmissionsSection() {
  const [tab, setTab] = useState<"all" | "pending" | "flagged" | "approved" | "rejected">("all");
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [counts, setCounts] = useState<Counts>({ all: 0, pending: 0, flagged: 0, approved: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const load = (statusFilter = tab) => {
    setLoading(true);
    fetch(`/api/admin/submissions?status=${statusFilter}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) {
          setSubmissions(j.submissions || []);
          if (j.counts) setCounts(j.counts);
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-page-title">Profile Submissions</h1>
          <p className="adm-page-sub">
            Review artist and content creator tracking requests, fix flagged links, and approve profiles to connect them for the next automated sync.
          </p>
        </div>
      </div>

      {notice ? (
        <div
          className="adm-panel"
          style={{
            padding: "10px 16px",
            marginBottom: "14px",
            background: "#EEF4FC",
            color: "#0756C9",
            fontSize: "13px",
          }}
        >
          {notice}
        </div>
      ) : null}

      <div className="adm-tabs">
        {([
          { id: "all", label: `All (${counts.all})` },
          { id: "flagged", label: `Flagged (${counts.flagged})` },
          { id: "pending", label: `Pending (${counts.pending})` },
          { id: "approved", label: `Approved (${counts.approved})` },
          { id: "rejected", label: `Rejected (${counts.rejected})` },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            className={`adm-tab ${tab === t.id ? "active" : ""}`}
            onClick={() => {
              setTab(t.id);
              setNotice(null);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <AdminDataTable
        loading={loading}
        rows={submissions}
        searchPlaceholder="Search name, stage name, or email..."
        searchFn={(r, q) =>
          r.stageName.toLowerCase().includes(q) ||
          r.fullName.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q)
        }
        emptyMessage="No profile submissions in this view yet."
        drawerTitle={(r) => `${r.stageName} — Review`}
        renderDrawer={(r, close) => (
          <SubmissionDrawer
            item={r}
            onUpdated={(_, msg) => {
              setNotice(msg);
              close();
              load(tab);
            }}
          />
        )}
        columns={[
          {
            key: "name",
            label: "Profile",
            render: (r) => (
              <div>
                <div style={{ fontWeight: 500 }}>{r.stageName}</div>
                <div style={{ fontSize: "11.5px", color: "#6B7280" }}>{r.fullName}</div>
              </div>
            ),
          },
          {
            key: "role",
            label: "Type",
            render: (r) => (
              <span className="adm-badge adm-badge-cobalt">
                {r.role === "artist" ? "Artist" : "Creator"}
              </span>
            ),
          },
          {
            key: "email",
            label: "Contact",
            render: (r) => <span style={{ color: "#4B5563" }}>{r.email}</span>,
          },
          {
            key: "links",
            label: "Link Check",
            render: (r) => {
              const vals = Object.values(r.validation);
              const total = vals.length;
              if (r.flaggedCount > 0) {
                return <span className="adm-badge adm-badge-danger">{r.flaggedCount} flagged</span>;
              }
              if (total === 0) return <span style={{ color: "#9CA3AF" }}>—</span>;
              return <span className="adm-badge adm-badge-success">{total} checked</span>;
            },
          },
          {
            key: "status",
            label: "Status",
            render: (r) => (
              <span
                className={`adm-badge ${
                  r.status === "approved"
                    ? "adm-badge-success"
                    : r.status === "flagged" || r.status === "rejected"
                    ? "adm-badge-danger"
                    : "adm-badge-warn"
                }`}
              >
                {r.status}
              </span>
            ),
          },
          {
            key: "created",
            label: "Submitted",
            render: (r) => <span style={{ color: "#6B7280" }}>{fmtDate(r.createdAt)}</span>,
          },
        ]}
      />
    </div>
  );
}
