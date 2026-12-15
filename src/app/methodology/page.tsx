import React from "react";
import Link from "next/link";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { DspLogo } from "@/components/DspIcons";
import { getMethodologyData, getNavigationShellData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default function MethodologyPage() {
  const nav = getNavigationShellData();
  const data = getMethodologyData();

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav
        enabledDsps={nav.enabledDsps}
        pendingMatches={nav.pendingMatches}
        latestPublicationDate={nav.latestPublicationDate}
        latestEditionStatus={nav.latestEditionStatus}
      />

      <main className="page-shell" style={{ flex: 1 }}>
        <div className="chart-header">
          <div className="all-platforms-badge">PUBLIC CHART METHODOLOGY</div>
          <h1 className="chart-title">How Bongo Charts Are Calculated</h1>
          <p className="chart-subtitle">
            Bongo Charts operates two independent ranking systems — flagship All-DSP Charts and
            Individual DSP Charts — built on normalized ranking performance, verified Tanzania
            platform data, and strict non-fabrication standards.
          </p>
        </div>

        {/* 1. Normalized Aggregate Scoring Formula */}
        <section className="section-block">
          <div className="panel" style={{ padding: 28 }}>
            <h2 className="section-heading" style={{ marginBottom: 12 }}>
              1. Normalized Platform Ranking Score
            </h2>
            <p style={{ color: "var(--ink-soft)", lineHeight: 1.7, marginBottom: 18 }}>
              Raw streams, YouTube video views, and Shazam discoveries are not interchangeable
              metrics and are never added together directly. Instead, each eligible platform chart
              of length <strong>N</strong> is converted into a standardized 0–100 scale based on
              rank position, then multiplied by its configured platform weight:
            </p>

            <div className="formula-block">
              <div>Normalized Ranking Points = 100 × ((N + 1 − Rank) / N)</div>
              <div>Platform Score = Platform Weight × Normalized Ranking Points</div>
              <div>All-DSP Aggregate Score = Σ (Eligible Platform Scores)</div>
            </div>

            <div className="methodology-rules-grid" style={{ marginTop: 20 }}>
              <div className="rule-card">
                <h3>Missing Data ≠ Zero</h3>
                <p>
                  If a platform does not report data for a period or does not support a category
                  (e.g., albums on YouTube or Shazam), it is excluded rather than treated as zero
                  performance.
                </p>
              </div>
              <div className="rule-card">
                <h3>Deduplication</h3>
                <p>
                  Multiple observations from the same DSP within a single tracking period are
                  deduplicated to the highest-performing verified record so no platform is double
                  counted.
                </p>
              </div>
              <div className="rule-card">
                <h3>Verified Sources Only</h3>
                <p>
                  Only platforms with verified Tanzania chart feeds contribute to All-DSP scores.
                  Unsupported or unverified DSPs are transparently marked and excluded.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Platform Weights & Verification Registry */}
        <section className="section-block" id="dsp-registry-table">
          <div className="section-header-row">
            <div>
              <h2 className="section-heading">2. DSP Integration Registry &amp; Weights</h2>
              <p className="section-sub">
                Live status, country coverage, supported categories, and current scoring weights
              </p>
            </div>
            <Link href="/admin" className="editorial-link">
              Configure Weights in Studio →
            </Link>
          </div>

          <div className="panel" style={{ overflowX: "auto" }}>
            <table className="chart-table">
              <thead>
                <tr>
                  <th>PLATFORM</th>
                  <th>STATUS</th>
                  <th>ROLE</th>
                  <th>CATEGORIES</th>
                  <th>COUNTRY</th>
                  <th style={{ textAlign: "right" }}>WEIGHT</th>
                  <th>IN ALL-DSP</th>
                </tr>
              </thead>
              <tbody>
                {data.integrations.map((dsp) => (
                  <tr key={dsp.dsp_slug}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <DspLogo slug={dsp.dsp_slug} size={22} />
                        <div>
                          <div style={{ fontWeight: 700 }}>{dsp.name}</div>
                          <div style={{ fontSize: "0.75rem", color: "var(--ink-soft)" }}>
                            {dsp.api_source_type}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`status-pill ${dsp.status}`}>
                        {dsp.status.toUpperCase()}
                      </span>
                    </td>
                    <td style={{ color: "var(--ink-soft)" }}>
                      {dsp.is_discovery_platform ? "Discovery" : "Streaming"}
                    </td>
                    <td style={{ fontSize: "0.85rem" }}>
                      {dsp.supported_categories.length > 0
                        ? dsp.supported_categories.join(", ")
                        : "None"}
                    </td>
                    <td style={{ fontFamily: "var(--font-mono)", fontSize: "0.82rem" }}>
                      {dsp.country_coverage}
                    </td>
                    <td style={{ textAlign: "right", fontFamily: "var(--font-mono)", fontWeight: 700 }}>
                      {dsp.platform_weight.toFixed(2)}×
                    </td>
                    <td>
                      {dsp.include_in_aggregate && dsp.status === "operational" ? (
                        <span className="status-pill operational">ACTIVE</span>
                      ) : (
                        <span className="status-pill unsupported">EXCLUDED</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 3. Platform-Specific Policies & Entity Rules */}
        <section className="section-block">
          <div className="methodology-rules-grid">
            <div className="panel" style={{ padding: 24 }}>
              <h3 className="section-heading" style={{ fontSize: "1.25rem", marginBottom: 10 }}>
                YouTube Contribution Policy
              </h3>
              <p style={{ color: "var(--ink-soft)", lineHeight: 1.65, fontSize: "0.92rem" }}>
                YouTube Tanzania rankings combine weekly official music chart standings and
                trending music video charts. Video views are displayed strictly as YouTube-native
                metrics and are converted to normalized rank points (0.85× default weight) rather
                than merged with audio streams.
              </p>
            </div>

            <div className="panel" style={{ padding: 24 }}>
              <h3 className="section-heading" style={{ fontSize: "1.25rem", marginBottom: 10 }}>
                Shazam Discovery Policy
              </h3>
              <p style={{ color: "var(--ink-soft)", lineHeight: 1.65, fontSize: "0.92rem" }}>
                Shazam is classified as a <strong>discovery indicator</strong> rather than a
                streaming consumption platform. Administrators can toggle whether Shazam contributes
                to the All-DSP aggregate (default 0.55× weight) or serves strictly as a standalone
                discovery chart.
              </p>
            </div>

            <div className="panel" style={{ padding: 24 }}>
              <h3 className="section-heading" style={{ fontSize: "1.25rem", marginBottom: 10 }}>
                Albums, Editions &amp; Artists
              </h3>
              <p style={{ color: "var(--ink-soft)", lineHeight: 1.65, fontSize: "0.92rem" }}>
                Standard, Deluxe, Acoustic, and Expanded editions are keyed separately so distinct
                releases are never improperly merged. Artist scores aggregate lead song scores
                (100%), featured artist song credits (35%), and album/EP scores (60%).
              </p>
            </div>
          </div>
        </section>

        {/* 4. Chart Periods, History & Data Freshness */}
        <section className="section-block">
          <div className="panel" style={{ padding: 28 }}>
            <h2 className="section-heading" style={{ marginBottom: 12 }}>
              3. Chart Periods, Editions &amp; Historical Snapshots
            </h2>
            <p style={{ color: "var(--ink-soft)", lineHeight: 1.7, marginBottom: 14 }}>
              Weekly charts follow a Friday–Thursday tracking window, while Monthly charts aggregate
              all verified snapshots within a calendar month. Every edition is labeled either{" "}
              <strong>Preliminary</strong> (open to updates during the tracking cycle) or{" "}
              <strong>Finalized</strong> (locked historical edition). Movement indicators (↑ / ↓ /
              NEW) are only displayed when a prior historical edition exists; inaugural editions
              display no artificial movement.
            </p>
            {data.latestSync && (
              <div style={{ fontSize: "0.85rem", fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>
                Latest verification sync: {data.latestSync.finished_at || data.latestSync.started_at} ·{" "}
                {data.latestSync.items_ingested} observations ingested ({data.latestSync.status})
              </div>
            )}
          </div>
        </section>
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
