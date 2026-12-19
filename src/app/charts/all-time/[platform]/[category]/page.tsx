import React from "react";
import { notFound } from "next/navigation";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { AdSlot } from "@/components/AdSlot";
import { getNavigationShellData } from "@/lib/queries";
import {
  getAllTimeChart,
  type AllTimeCategory,
  type AllTimePlatform,
} from "@/lib/all-time-streams";

export const dynamic = "force-dynamic";

const PLATFORM_META: Record<AllTimePlatform, { label: string; metricLabel: string }> = {
  all_dsp: { label: "Bongo Charts All-Time", metricLabel: "Total Verified Streams" },
  spotify: { label: "Spotify All-Time", metricLabel: "Total Spotify Streams" },
  audiomack: { label: "Audiomack All-Time", metricLabel: "Total Audiomack Plays" },
  youtube: { label: "YouTube All-Time", metricLabel: "Total YouTube Views" },
};

const CATEGORY_LABELS: Record<AllTimeCategory, string> = {
  songs: "Most Streamed Songs",
  albums: "Most Streamed Albums / EPs",
  artists: "Most Streamed Artists",
};

function formatCompact(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

function formatDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default async function AllTimeChartPage({
  params,
}: {
  params: Promise<{ platform: string; category: string }>;
}) {
  const { platform: rawPlatform, category: rawCategory } = await params;
  const platform = rawPlatform.replace(/-/g, "_") as AllTimePlatform;
  const category = rawCategory as AllTimeCategory;

  if (!PLATFORM_META[platform] || !CATEGORY_LABELS[category]) {
    notFound();
  }

  const nav = getNavigationShellData();
  const chart = getAllTimeChart(platform, category);
  const meta = PLATFORM_META[platform];
  const title = `${meta.label} · ${CATEGORY_LABELS[category]}`;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav enabledDsps={nav.enabledDsps} />

      <main className="page-shell" style={{ flex: 1 }}>
        <header className="chart-header" style={{ textAlign: "center" }}>
          <h1 className="chart-title" style={{ textAlign: "center" }}>
            {title}
          </h1>
          <p
            style={{
              margin: "6px 0 0",
              fontSize: "0.95rem",
              fontWeight: 600,
              color: "var(--ink-soft)",
              textAlign: "center",
            }}
          >
            Updated {formatDate(chart.snapshotDate)}
          </p>
        </header>

        {chart.entries.length === 0 ? (
          <div className="panel" style={{ padding: 32, textAlign: "center" }}>
            <p style={{ margin: 0, color: "var(--ink-soft)" }}>
              No verified all-time stream entries available yet for {title}. Run a sync in Curator
              Studio or wait for the next scheduled update.
            </p>
          </div>
        ) : (
          <div className="billboard-chart-list">
            {chart.entries.map((entry, idx) => {
              const isNo1 = entry.rank === 1;
              let moveClass = "same";
              let moveLabel = "→";
              if (chart.hasPriorSnapshot) {
                if (entry.previousRank == null) {
                  moveClass = "new";
                  moveLabel = "NEW";
                } else if (entry.rank < entry.previousRank) {
                  moveClass = "up";
                  moveLabel = `▲ ${entry.previousRank - entry.rank}`;
                } else if (entry.rank > entry.previousRank) {
                  moveClass = "down";
                  moveLabel = `▼ ${entry.rank - entry.previousRank}`;
                }
              }

              return (
                <React.Fragment key={entry.id}>
                  <article className={`billboard-card ${isNo1 ? "billboard-card-no1" : ""}`}>
                    <div className="billboard-row">
                      <div className="billboard-rank-col">
                        <span className="billboard-rank-num">{entry.rank}</span>
                        <span className={`billboard-move ${moveClass}`}>{moveLabel}</span>
                      </div>

                      {entry.artworkUrl ? (
                        <img
                          src={entry.artworkUrl}
                          alt={entry.title}
                          className="billboard-art"
                          loading="lazy"
                        />
                      ) : (
                        <div className="billboard-art billboard-art-fallback" />
                      )}

                      <div className="billboard-meta-col">
                        <div className="billboard-title">{entry.title}</div>
                        {category !== "artists" && (
                          <div className="billboard-artist">{entry.artist}</div>
                        )}
                      </div>

                      <div className="billboard-actions-col" style={{ gap: 16 }}>
                        <div style={{ textAlign: "right" }}>
                          <div
                            style={{
                              fontWeight: 800,
                              fontSize: isNo1 ? "1.2rem" : "1rem",
                              color: "#000",
                            }}
                          >
                            {formatCompact(entry.totalStreams)}
                          </div>
                          <div style={{ fontSize: "0.72rem", color: "var(--ink-soft)" }}>
                            {meta.metricLabel}
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>

                  {(idx + 1) % 5 === 0 && (
                    <AdSlot
                      slotId={`all-time-${platform}-${category}-${idx + 1}`}
                      variant="in-feed"
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
