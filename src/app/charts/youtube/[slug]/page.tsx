import React from "react";
import { notFound } from "next/navigation";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { AdSlot } from "@/components/AdSlot";
import { getNavigationShellData } from "@/lib/queries";
import { getPublishedYouTubeChart } from "@/lib/youtube-ingestion";
import type { YouTubeSourceKey } from "@/lib/connectors/serpapi-youtube";

export const dynamic = "force-dynamic";

const SLUG_TO_SOURCE: Record<string, YouTubeSourceKey> = {
  songs: "youtube_songs_weekly_tz",
  artists: "youtube_artists_weekly_tz",
  "videos-daily": "youtube_videos_daily_tz",
  "videos-weekly": "youtube_videos_weekly_tz",
};

function formatViews(n: number | null): string | null {
  if (n == null || !Number.isFinite(n)) return null;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M views`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K views`;
  return `${n.toLocaleString()} views`;
}

export default async function YouTubeOfficialChartPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const sourceKey = SLUG_TO_SOURCE[slug];
  if (!sourceKey) notFound();

  const nav = getNavigationShellData();
  const chart = getPublishedYouTubeChart(sourceKey);

  if (!chart) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <GlobalNav enabledDsps={nav.enabledDsps} />
        <main className="page-shell" style={{ flex: 1, textAlign: "center", paddingTop: 48 }}>
          <h1 className="chart-title">YouTube Tanzania Chart</h1>
          <p style={{ color: "var(--ink-soft)" }}>
            No published snapshot yet. Trigger a sync in Curator Studio (`/admin`) or GitHub Actions.
          </p>
        </main>
        <Footer enabledDsps={nav.enabledDsps} />
      </div>
    );
  }

  const isArtists = chart.source.chartType === "artists";
  const periodUnit = chart.source.period === "daily" ? "DAYS" : "WEEKS";

  // Filter strictly to Tanzanian artists
  const { getDb } = await import("@/lib/db");
  const { normalizeArtistName } = await import("@/lib/normalize");
  const db = getDb();
  const tzRows = db
    .prepare("SELECT normalized_name FROM artists WHERE is_tanzanian = 1")
    .all() as Array<{ normalized_name: string }>;
  const tzSet = new Set(tzRows.map((r) => r.normalized_name));

  const tzEntries = chart.entries
    .filter((entry) => {
      const candidates = [entry.artist, ...entry.featuredArtists].map((a) =>
        normalizeArtistName(a)
      );
      return candidates.some(
        (c) => tzSet.has(c) || /\btz$/i.test(c) || c.includes("tanzania")
      );
    })
    .map((entry, i) => ({
      ...entry,
      rank: i + 1,
    }));

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav enabledDsps={nav.enabledDsps} />

      <main className="page-shell" style={{ flex: 1 }}>
        <section className="chart-header" style={{ textAlign: "center" }}>
          <h1 className="chart-title" style={{ marginBottom: 6 }}>
            {chart.source.displayName}
          </h1>
          <div
            style={{
              fontSize: "0.95rem",
              fontWeight: 600,
              color: "var(--ink-soft)",
              letterSpacing: "0.02em",
            }}
          >
            {chart.snapshot.reportingDate}
          </div>
        </section>

        <div className="billboard-chart-list">
          {tzEntries.map((entry, idx) => {
            const delta =
              entry.previousRank != null ? entry.previousRank - entry.rank : null;
            const viewsLabel = formatViews(entry.views);
            const showAdAfter = (idx + 1) % 5 === 0 && idx + 1 < tzEntries.length;

            let moveEl: React.ReactNode;
            if (entry.previousRank == null) {
              moveEl = <span className="billboard-move new">NEW</span>;
            } else if (delta != null && delta > 0) {
              moveEl = <span className="billboard-move up">↑ {delta}</span>;
            } else if (delta != null && delta < 0) {
              moveEl = <span className="billboard-move down">↓ {Math.abs(delta)}</span>;
            } else {
              moveEl = <span className="billboard-move same">→</span>;
            }

            return (
              <React.Fragment key={`${chart.snapshot.id}-${entry.rank}`}>
                <article
                  className={`billboard-card ${entry.rank === 1 ? "billboard-card-no1" : ""}`}
                >
                  <div className="billboard-row">
                    <div className="billboard-rank-col">
                      <span className="billboard-rank-num">{entry.rank}</span>
                      {moveEl}
                    </div>

                    {entry.thumbnailUrl ? (
                      <img
                        src={entry.thumbnailUrl}
                        alt={entry.title}
                        className="billboard-art"
                        style={isArtists ? { borderRadius: "50%" } : undefined}
                        loading="lazy"
                      />
                    ) : (
                      <div
                        className="billboard-art-fallback"
                        style={isArtists ? { borderRadius: "50%" } : undefined}
                      >
                        {entry.title.slice(0, 2).toUpperCase()}
                      </div>
                    )}

                    <div className="billboard-info">
                      <div className="billboard-title">
                        {entry.videoUrl ? (
                          <a
                            href={entry.videoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="editorial-link"
                            style={{ color: "var(--ink)" }}
                          >
                            {entry.title}
                          </a>
                        ) : (
                          entry.title
                        )}
                      </div>

                      {!isArtists && (
                        <div className="billboard-artist">
                          {entry.artist}
                          {entry.featuredArtists.length > 0
                            ? ` feat. ${entry.featuredArtists.join(", ")}`
                            : ""}
                        </div>
                      )}

                      <div className="billboard-stats-inline">
                        <span className="billboard-stat-item">
                          <span>PREV</span>
                          <strong>{entry.previousRank ?? "—"}</strong>
                        </span>
                        <span className="billboard-stat-item">
                          <span>PEAK</span>
                          <strong>{entry.peakRank}</strong>
                        </span>
                        <span className="billboard-stat-item">
                          <span>{periodUnit}</span>
                          <strong>{entry.periodsOnChart ?? 1}</strong>
                        </span>
                      </div>
                    </div>

                    {viewsLabel && (
                      <div className="billboard-actions-col">
                        <span className="billboard-pts-badge">{viewsLabel}</span>
                      </div>
                    )}
                  </div>
                </article>
                {showAdAfter && (
                  <AdSlot
                    slotId={`yt-infeed-${idx + 1}`}
                    label="Advertisement"
                    variant="in-feed"
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        <AdSlot slotId="chart-footer-banner" label="Advertisement" format="horizontal" />
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
