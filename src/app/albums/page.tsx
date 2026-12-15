import React from "react";
import Link from "next/link";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import {
  ChartScope,
  getAlbumsDirectory,
  getNavigationShellData,
} from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function AlbumsDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; scope?: string }>;
}) {
  const sp = await searchParams;
  const scope: ChartScope = sp.scope === "all_tz" ? "all_tz" : "tanzanian";
  const q = sp.q?.trim() || "";

  const nav = getNavigationShellData();
  const data = getAlbumsDirectory({ q, scope });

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
          <div className="chart-header-top">
            <div>
              <div className="all-platforms-badge">ALBUMS &amp; EPS DIRECTORY</div>
              <h1 className="chart-title">
                {scope === "tanzanian" ? "Tanzania Albums & EPs" : "Charting Albums in Tanzania"}
              </h1>
              <p className="chart-subtitle">
                Distinct album and EP editions tracked across Bongo Charts. Standard, Deluxe, and
                re-release editions are preserved separately without improper merging.
              </p>
            </div>
            <div className="edition-meta-bar">
              <span>
                Edition: <strong>{data.edition.period_key}</strong>
              </span>
              <span>
                Showing: <strong>{data.albums.length}</strong> releases
              </span>
            </div>
          </div>

          <div className="chart-controls-bar" style={{ marginTop: 18 }}>
            <div className="control-group">
              <Link
                href={`/albums?scope=tanzanian${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                className={`pill-btn ${scope === "tanzanian" ? "active" : ""}`}
              >
                Tanzanian Releases
              </Link>
              <Link
                href={`/albums?scope=all_tz${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                className={`pill-btn ${scope === "all_tz" ? "active" : ""}`}
              >
                All Releases in TZ
              </Link>
            </div>

            <form action="/albums" method="get" className="control-group" style={{ gap: 8 }}>
              <input type="hidden" name="scope" value={scope} />
              <input
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Search albums or artists..."
                className="editorial-input"
                style={{ minWidth: 220 }}
              />
              <button type="submit" className="btn-primary" style={{ padding: "8px 16px" }}>
                Search
              </button>
              {q && (
                <Link href={`/albums?scope=${scope}`} className="pill-btn">
                  Clear
                </Link>
              )}
            </form>
          </div>
        </div>

        {data.albums.length === 0 ? (
          <div className="panel" style={{ padding: 36, textAlign: "center" }}>
            <h2 style={{ fontFamily: "var(--font-condensed)", fontSize: "1.5rem", marginBottom: 8 }}>
              No matching albums found
            </h2>
            <p style={{ color: "var(--ink-soft)" }}>
              Try another search query or switch the chart scope.
            </p>
          </div>
        ) : (
          <div className="directory-grid">
            {data.albums.map((album) => (
              <Link
                key={album.canonical_id}
                href={`/albums/${album.canonical_id}`}
                className="directory-card"
              >
                <div className="directory-card-media">
                  {album.artwork_url ? (
                    <img
                      src={album.artwork_url}
                      alt={album.display_title}
                      className="directory-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="directory-avatar-fallback">LP</div>
                  )}
                  <span className="directory-rank-badge">#{album.rank}</span>
                </div>
                <div className="directory-card-body">
                  <div className="directory-card-title">{album.display_title}</div>
                  <div className="directory-card-meta">
                    <span>{album.main_artist || album.display_artist}</span>
                    <span>•</span>
                    <span>Album / EP</span>
                  </div>
                  <div className="directory-card-pts">
                    {album.total_points.toFixed(1)} All-DSP pts · Peak #{album.peak_rank}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
