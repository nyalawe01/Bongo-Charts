import React from "react";
import Link from "next/link";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import {
  ChartScope,
  getArtistsDirectory,
  getNavigationShellData,
} from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function ArtistsDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; scope?: string }>;
}) {
  const sp = await searchParams;
  const scope: ChartScope = sp.scope === "all_tz" ? "all_tz" : "tanzanian";
  const q = sp.q?.trim() || "";

  const nav = getNavigationShellData();
  const data = getArtistsDirectory({ q, scope });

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
              <div className="all-platforms-badge">CANONICAL ARTIST DIRECTORY</div>
              <h1 className="chart-title">
                {scope === "tanzanian" ? "Tanzania Artists" : "Charting Artists in Tanzania"}
              </h1>
              <p className="chart-subtitle">
                Verified canonical artist profiles tracked across Bongo Charts. Select any artist
                to inspect their All-DSP ranking, individual platform positions, charting songs,
                albums, and historical chart trajectory.
              </p>
            </div>
            <div className="edition-meta-bar">
              <span>
                Edition: <strong>{data.edition.period_key}</strong>
              </span>
              <span>
                Showing: <strong>{data.artists.length}</strong> artists
              </span>
            </div>
          </div>

          <div className="chart-controls-bar" style={{ marginTop: 18 }}>
            <div className="control-group">
              <Link
                href={`/artists?scope=tanzanian${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                className={`pill-btn ${scope === "tanzanian" ? "active" : ""}`}
              >
                Tanzanian Artists
              </Link>
              <Link
                href={`/artists?scope=all_tz${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                className={`pill-btn ${scope === "all_tz" ? "active" : ""}`}
              >
                All Artists in TZ
              </Link>
            </div>

            <form action="/artists" method="get" className="control-group" style={{ gap: 8 }}>
              <input type="hidden" name="scope" value={scope} />
              <input
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Search artists..."
                className="editorial-input"
                style={{ minWidth: 220 }}
              />
              <button type="submit" className="btn-primary" style={{ padding: "8px 16px" }}>
                Search
              </button>
              {q && (
                <Link href={`/artists?scope=${scope}`} className="pill-btn">
                  Clear
                </Link>
              )}
            </form>
          </div>
        </div>

        {data.artists.length === 0 ? (
          <div className="panel" style={{ padding: 36, textAlign: "center" }}>
            <h2 style={{ fontFamily: "var(--font-condensed)", fontSize: "1.5rem", marginBottom: 8 }}>
              No matching artists found
            </h2>
            <p style={{ color: "var(--ink-soft)" }}>
              Try a different search term or switch between Tanzanian Artists and All Artists in TZ.
            </p>
          </div>
        ) : (
          <div className="directory-grid">
            {data.artists.map((artist) => (
              <Link key={artist.id} href={`/artists/${artist.id}`} className="directory-card">
                <div className="directory-card-media">
                  {artist.image_url ? (
                    <img
                      src={artist.image_url}
                      alt={artist.name}
                      className="directory-avatar"
                      loading="lazy"
                    />
                  ) : (
                    <div className="directory-avatar-fallback">
                      {artist.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  {artist.current_rank && (
                    <span className="directory-rank-badge">#{artist.current_rank}</span>
                  )}
                </div>
                <div className="directory-card-body">
                  <div className="directory-card-title">{artist.name}</div>
                  <div className="directory-card-meta">
                    <span>{artist.is_tanzanian ? "Tanzania" : artist.country_code}</span>
                    <span>•</span>
                    <span>
                      {artist.charting_songs > 0
                        ? `${artist.charting_songs} charting song${artist.charting_songs === 1 ? "" : "s"}`
                        : `${artist.catalog_songs} tracked song${artist.catalog_songs === 1 ? "" : "s"}`}
                    </span>
                  </div>
                  {artist.total_points != null && (
                    <div className="directory-card-pts">
                      {artist.total_points.toFixed(1)} All-DSP pts
                    </div>
                  )}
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
