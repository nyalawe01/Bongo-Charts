import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { getAlbumProfile, getNavigationShellData } from "@/lib/queries";

export const dynamic = "force-dynamic";

function formatDuration(ms: number | null | undefined): string {
  if (!ms || ms <= 0) return "—";
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default async function AlbumProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const nav = getNavigationShellData();
  const profile = await getAlbumProfile(id);

  if (!profile) {
    notFound();
  }

  const { album, edition, allDspRanking, individualDspRankings, history } = profile;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav
        enabledDsps={nav.enabledDsps}
        pendingMatches={nav.pendingMatches}
        latestPublicationDate={nav.latestPublicationDate}
        latestEditionStatus={nav.latestEditionStatus}
      />

      <main className="page-shell" style={{ flex: 1 }}>
        <div style={{ marginBottom: 18 }}>
          <Link href="/albums" className="editorial-link" style={{ fontSize: "0.85rem" }}>
            ← Back to Albums &amp; EPs Directory
          </Link>
        </div>

        {/* Album Hero */}
        <section className="profile-hero">
          <div className="profile-media">
            {album.artwork_url ? (
              <img
                src={album.artwork_url}
                alt={album.title}
                className="profile-photo"
                style={{ borderRadius: 10 }}
              />
            ) : (
              <div className="profile-photo-fallback" style={{ borderRadius: 10 }}>
                LP
              </div>
            )}
          </div>

          <div className="profile-info">
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <span className="all-platforms-badge">{album.album_type.toUpperCase()}</span>
              {album.edition_tag && (
                <span className="dsp-chip">{album.edition_tag}</span>
              )}
              {allDspRanking && (
                <span className="status-pill operational">
                  All-DSP #{allDspRanking.rank} · {allDspRanking.total_points.toFixed(1)} pts
                </span>
              )}
            </div>

            <h1 className="profile-title">{album.title}</h1>

            <div style={{ fontSize: "1.1rem", fontWeight: 600, marginBottom: 14 }}>
              By{" "}
              <Link href={`/artists/${album.primary_artist_id}`} className="editorial-link">
                {album.lead_artist_name}
              </Link>
              {album.featured_artists.length > 0 && (
                <span style={{ color: "var(--ink-soft)", fontWeight: 400 }}>
                  {" "}
                  feat. {album.featured_artists.join(", ")}
                </span>
              )}
            </div>

            <div className="profile-stat-strip">
              <div className="profile-stat-box">
                <div className="profile-stat-label">All-DSP Rank</div>
                <div className="profile-stat-val">
                  {allDspRanking ? `#${allDspRanking.rank}` : "Unranked"}
                </div>
              </div>
              <div className="profile-stat-box">
                <div className="profile-stat-label">Release Date</div>
                <div className="profile-stat-val">
                  {album.release_date ? album.release_date.slice(0, 10) : "Unavailable"}
                </div>
              </div>
              <div className="profile-stat-box">
                <div className="profile-stat-label">Tracks</div>
                <div className="profile-stat-val">
                  {album.track_count != null ? album.track_count : "Unavailable"}
                </div>
              </div>
              {allDspRanking && (
                <div className="profile-stat-box">
                  <div className="profile-stat-label">Peak / Weeks</div>
                  <div className="profile-stat-val">
                    #{allDspRanking.peak_rank} · {allDspRanking.weeks_on_chart}w
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Platform Performance Breakdown */}
        <section className="section-block">
          <div className="section-header-row">
            <div>
              <h2 className="section-heading">Platform Performance Breakdown</h2>
              <p className="section-sub">
                Edition {edition.period_key} · Verified album chart sources only
              </p>
            </div>
          </div>

          <div className="dsp-overview-grid">
            {allDspRanking && (
              <Link href="/charts/all-dsp/albums" className="dsp-card">
                <div className="dsp-card-top">
                  <span className="dsp-card-name">All-DSP Top 50 Albums / EPs</span>
                  <span className="status-pill operational">ALL PLATFORMS</span>
                </div>
                <div
                  style={{
                    fontFamily: "var(--font-condensed)",
                    fontSize: "2.2rem",
                    fontWeight: 800,
                    color: "var(--cobalt)",
                  }}
                >
                  #{allDspRanking.rank}
                </div>
                <div className="dsp-card-meta">
                  <span>{allDspRanking.total_points.toFixed(1)} aggregate pts</span>
                  <span>Peak #{allDspRanking.peak_rank}</span>
                </div>
              </Link>
            )}

            {individualDspRankings.map((item) => (
              <Link key={item.slug} href={item.route} className="dsp-card">
                <div className="dsp-card-top">
                  <span className="dsp-card-name">{item.label}</span>
                  <span className="status-pill operational">VERIFIED</span>
                </div>
                <div style={{ fontFamily: "var(--font-condensed)", fontSize: "2.2rem", fontWeight: 800 }}>
                  #{item.entry.rank}
                </div>
                <div className="dsp-card-meta">
                  <span>Apple Music TZ Chart Position</span>
                  <span>Peak #{item.entry.peak_rank}</span>
                </div>
              </Link>
            ))}

            {!allDspRanking && individualDspRankings.length === 0 && (
              <div className="panel" style={{ padding: 24, gridColumn: "1 / -1", color: "var(--ink-soft)" }}>
                Not currently ranked on the Top 50 Albums / EPs chart for {edition.period_key}.
              </div>
            )}
          </div>
        </section>

        {/* Tracklist */}
        <section className="section-block">
          <div className="section-header-row">
            <div>
              <h2 className="section-heading">Tracklist</h2>
              <p className="section-sub">
                Catalog metadata enriched from verified music catalog records
              </p>
            </div>
          </div>

          {album.tracks.length === 0 ? (
            <div className="panel" style={{ padding: 24, color: "var(--ink-soft)" }}>
              Tracklist metadata is not yet available for this release.
            </div>
          ) : (
            <div className="panel" style={{ overflowX: "auto" }}>
              <table className="chart-table">
                <thead>
                  <tr>
                    <th style={{ width: 56 }}>#</th>
                    <th>TRACK TITLE</th>
                    <th style={{ textAlign: "right", width: 100 }}>DURATION</th>
                  </tr>
                </thead>
                <tbody>
                  {album.tracks.map((track) => (
                    <tr key={`${track.position}-${track.title}`}>
                      <td style={{ fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>
                        {track.position}
                      </td>
                      <td style={{ fontWeight: 600 }}>{track.title}</td>
                      <td
                        style={{
                          textAlign: "right",
                          fontFamily: "var(--font-mono)",
                          color: "var(--ink-soft)",
                        }}
                      >
                        {formatDuration(track.durationMs)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Chart History */}
        {history.length > 0 && (
          <section className="section-block">
            <div className="section-header-row">
              <div>
                <h2 className="section-heading">Chart History</h2>
                <p className="section-sub">
                  Recorded All-DSP Top 50 Albums / EPs snapshots
                </p>
              </div>
            </div>

            <div className="panel" style={{ overflowX: "auto" }}>
              <table className="chart-table">
                <thead>
                  <tr>
                    <th>PERIOD</th>
                    <th>CADENCE</th>
                    <th style={{ textAlign: "right" }}>RANK</th>
                    <th style={{ textAlign: "right" }}>PEAK</th>
                    <th style={{ textAlign: "right" }}>WEEKS</th>
                    <th style={{ textAlign: "right" }}>POINTS</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h, i) => (
                    <tr key={`${h.period_type}-${h.tracking_week}-${i}`}>
                      <td style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>
                        {h.tracking_week}
                      </td>
                      <td style={{ textTransform: "capitalize", color: "var(--ink-soft)" }}>
                        {h.period_type}
                      </td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>#{h.rank}</td>
                      <td style={{ textAlign: "right", fontFamily: "var(--font-mono)" }}>
                        #{h.peak_rank}
                      </td>
                      <td style={{ textAlign: "right", fontFamily: "var(--font-mono)" }}>
                        {h.weeks_on_chart}
                      </td>
                      <td style={{ textAlign: "right", fontFamily: "var(--font-mono)" }}>
                        {h.total_points.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
