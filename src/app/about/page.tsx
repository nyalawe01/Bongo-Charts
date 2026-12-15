import React from "react";
import Link from "next/link";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { getNavigationShellData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default function AboutPage() {
  const nav = getNavigationShellData();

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
          <div className="all-platforms-badge">ABOUT BONGO CHARTS</div>
          <h1 className="chart-title">Tanzania&apos;s Independent Music Chart Publication</h1>
          <p className="chart-subtitle">
            Bongo Charts documents the songs, albums, EPs, and recording artists shaping
            Tanzania&apos;s music industry with transparent, multi-platform chart journalism.
          </p>
        </div>

        <div className="methodology-rules-grid" style={{ marginBottom: 32 }}>
          <div className="panel" style={{ padding: 28 }}>
            <h2 className="section-heading" style={{ fontSize: "1.35rem", marginBottom: 10 }}>
              Two Independent Chart Systems
            </h2>
            <p style={{ color: "var(--ink-soft)", lineHeight: 1.7 }}>
              Every edition publishes both <strong>All-DSP Charts</strong> — our flagship aggregate
              rankings across verified platforms — and <strong>Individual DSP Charts</strong> that
              preserve each platform&apos;s native metrics without conflating streams, views, or
              discovery rankings.
            </p>
          </div>

          <div className="panel" style={{ padding: 28 }}>
            <h2 className="section-heading" style={{ fontSize: "1.35rem", marginBottom: 10 }}>
              Three Focused Categories
            </h2>
            <p style={{ color: "var(--ink-soft)", lineHeight: 1.7 }}>
              We focus strictly on the industry&apos;s three foundational rankings:{" "}
              <strong>Top 100 Songs</strong>, <strong>Top 50 Albums / EPs</strong>, and{" "}
              <strong>Top 50 Artists</strong> — tracked on weekly and monthly cadences with
              preserved historical snapshots.
            </p>
          </div>

          <div className="panel" style={{ padding: 28 }}>
            <h2 className="section-heading" style={{ fontSize: "1.35rem", marginBottom: 10 }}>
              Editorial Integrity
            </h2>
            <p style={{ color: "var(--ink-soft)", lineHeight: 1.7 }}>
              Bongo Charts never fabricates stream counts, never invents chart movement without
              prior historical editions, and transparently discloses which DSPs have verified
              Tanzania data coverage.
            </p>
          </div>
        </div>

        <div className="panel" style={{ padding: 28, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
          <div>
            <h2 className="section-heading" style={{ fontSize: "1.35rem", marginBottom: 6 }}>
              Explore the Latest Rankings
            </h2>
            <p style={{ color: "var(--ink-soft)" }}>
              Read our full scoring formula or jump directly into this week&apos;s All-DSP Top 100 Songs.
            </p>
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Link href="/charts/all-dsp/songs" className="btn-primary">
              All-DSP Top 100 Songs
            </Link>
            <Link href="/methodology" className="btn-secondary">
              Read Methodology
            </Link>
          </div>
        </div>
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
