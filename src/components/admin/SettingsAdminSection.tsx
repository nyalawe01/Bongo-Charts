"use client";

import React from "react";
import { DspRegistryAdminPanel } from "@/components/DspRegistryAdminPanel";
import { NewsletterAdminPanel } from "@/components/NewsletterAdminPanel";

export function SettingsAdminSection({
  mode,
  userEmail,
  userRole,
}: {
  mode: "users" | "settings";
  userEmail: string;
  userRole: string;
}) {
  if (mode === "users") {
    return (
      <div>
        <div className="adm-page-head">
          <div>
            <h1 className="adm-page-title">Users &amp; Permissions</h1>
            <p className="adm-page-sub">Role-based access control protecting private streaming metrics, ingestion logs, and content approvals.</p>
          </div>
        </div>
        <div className="adm-panel">
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr><th>Administrator</th><th>Role</th><th>Public Metric Access</th><th>Content Approval</th><th>Status</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>{userEmail}</strong></td>
                  <td><span className="adm-badge adm-badge-cobalt">{userRole}</span></td>
                  <td>Authorized (Server-Side)</td>
                  <td>Authorized</td>
                  <td><span className="adm-badge adm-badge-success">Active Session</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div className="adm-panel">
          <div className="adm-panel-head"><h2 className="adm-panel-title">Security Enforcement Summary</h2></div>
          <div className="adm-panel-body" style={{ fontSize: "13px", color: "#4B5563", display: "flex", flexDirection: "column", gap: "8px" }}>
            <div>Public routes &amp; APIs (`/api/charts`) strictly omit all numerical stream, view, listener, and point counts.</div>
            <div>Supabase RLS policies revoke direct anonymous access to `dsp_observations`, `performance_snapshots`, `ingestion_runs`, and `content_items`.</div>
            <div>Private intelligence endpoints (`/api/admin/intelligence`, `/api/admin/infrastructure`, `/api/admin/content`) enforce HMAC-signed `HttpOnly` session cookies or Supabase RBAC JWTs.</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-page-title">General Settings</h1>
          <p className="adm-page-sub">Configure DSP flagship weights, platform inclusion policies, and newsletter delivery.</p>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        <DspRegistryAdminPanel />
        <NewsletterAdminPanel />
      </div>
    </div>
  );
}
