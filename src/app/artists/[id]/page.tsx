import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { getArtistProfile, getNavigationShellData } from "@/lib/queries";

export const dynamic = "force-dynamic";

function formatNumber(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

export default async function ArtistProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const nav = getNavigationShellData();
  const profile = await getArtistProfile(id);

  if (!profile) {
    notFound();
  }

  const {
    artist,
    edition,
    allDspRanking,
    individualDspRankings,
    chartingSongs,
    chartingAlbums,
    catalogAlbums,
    history,
    platformStats,
  } = profile;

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
          <Link href="/artists" className="editorial-link" style={{ fontSize: "0.85rem" }}>
            ← Back to Artists Directory
          </Link>
        </div>

        {/* Profile Hero */}
        <section className="profile-hero">
          <div className="profile-media">
            {artist.image_url ? (
              <img src={artist.image_url} alt={artist.name} className="profile-photo" />
            ) : (
              <div className="profile-photo-fallback">
                {artist.name.slice(0, 2).toUpperCase()}
              </div>
            )}
          </div>

          <div className="profile-info">
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <span className="all-platforms-badge">
                {artist.is_tanzanian ? "TANZANIA ARTIST" : `INTERNATIONAL (${artist.country_code})`}
              </span>
              {allDspRanking && (
                <span className="status-pill operational">
                  All-DSP #{allDspRanking.rank} · {allDspRanking.total_points.toFixed(1)} pts
                </span>
              )}
            </div>

            <h1 className="profile-title">{artist.name}</h1>

            {artist.genres.length > 0 && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
                {artist.genres.map((g) => (
                  <span key={g} className="dsp-chip">
                    {g}
                  </span>
                ))}
              </div>
            )}

            <p className="profile-bio">{artist.bio}</p>

            {/* Available Platform-Specific Statistics */}
            <div className="profile-stat-strip">
              <div className="profile-stat-box">
                <div className="profile-stat-label">All-DSP Rank</div>
                <div className="profile-stat-val">
                  {allDspRanking ? `#${allDspRanking.rank}` : "Unranked"}
                </div>
              </div>
              <div className="profile-stat-box">
                <div className="profile-stat-label">Charting Songs</div>
                <div className="profile-stat-val">{chartingSongs.length}</div>
              </div>
              <div className="profile-stat-box">
                <div className="profile-stat-label">Charting Albums/EPs</div>
                <div className="profile-stat-val">{chartingAlbums.length}</div>
              </div>
              {platformStats.bestAppleSongRank && (
                <div className="profile-stat-box">
                  <div className="profile-stat-label">Best Apple Music Song</div>
                  <div className="profile-stat-val">#{platformStats.bestAppleSongRank}</div>
                </div>
              )}
              {platformStats.youtubeWeeklyViewsTotal && (
                <div className="profile-stat-box">
                  <div className="profile-stat-label">YouTube TZ Weekly Views</div>
                  <div className="profile-stat-val">
                    {formatNumber(platformStats.youtubeWeeklyViewsTotal)}
                  </div>
                </div>
              )}
              {platformStats.bestShazamDiscoveryRank && (
                <div className="profile-stat-box">
                  <div className="profile-stat-label">Best Shazam Discovery</div>
                  <div className="profile-stat-val">#{platformStats.bestShazamDiscoveryRank}</div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Individual DSP Rankings */}
        <section className="section-block">
          <div className="section-header-row">
            <div>
              <h2 className="section-heading">Current Platform Rankings</h2>
              <p className="section-sub">
                Edition {edition.period_key} · Verified DSPs only
              </p>
            </div>
          </div>

          <div className="dsp-overview-grid">
            {allDspRanking && (
              <Link href="/charts/all-dsp/artists" className="dsp-card">
                <div className="dsp-card-top">
                  <span className="dsp-card-name">All-DSP Top 50 Artists</span>
                  <span className="status-pill operational">ALL PLATFORMS</span>
                </div>
                <div style={{ fontFamily: "var(--font-condensed)", fontSize: "2.2rem", fontWeight: 800, color: "var(--cobalt)" }}>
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
                  <span>{item.entry.total_points.toFixed(1)} platform pts</span>
                  <span>Peak #{item.entry.peak_rank}</span>
                </div>
              </Link>
            ))}

            {!allDspRanking && individualDspRankings.length === 0 && (
              <div className="panel" style={{ padding: 24, gridColumn: "1 / -1", color: "var(--ink-soft)" }}>
                Not currently ranked in the Top 50 Artists for the {edition.period_key} edition.
              </div>
            )}
          </div>
        </section>

        {/* Charting Songs */}
        <section className="section-block">
          <div className="section-header-row">
            <div>
              <h2 className="section-heading">Charting Songs</h2>
              <p className="section-sub">
                Lead and featured credits on All-DSP Top 100 Songs ({edition.period_key})
              </p>
            </div>
            <Link href="/charts/all-dsp/songs" className="editorial-link">
              Full Top 100 Songs →
            </Link>
          </div>

          {chartingSongs.length === 0 ? (
            <div className="panel" style={{ padding: 24, color: "var(--ink-soft)" }}>
              No charting songs in the current edition.
            </div>
          ) : (
            <div className="panel" style={{ overflowX: "auto" }}>
              <table className="chart-table">
                <thead>
                  <tr>
                    <th style={{ width: 64 }}>POS</th>
                    <th>SONG</th>
                    <th>CREDITS</th>
                    <th style={{ textAlign: "right" }}>PEAK</th>
                    <th style={{ textAlign: "right" }}>WKS</th>
                    <th style={{ textAlign: "right" }}>ALL-DSP PTS</th>
                  </tr>
                </thead>
                <tbody>
                  {chartingSongs.map((song) => (
                    <tr key={song.id}>
                      <td>
                        <span className="rank-num" style={{ fontSize: "1.45rem" }}>
                          {song.rank}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          {song.artwork_url ? (
                            <img
                              src={song.artwork_url}
                              alt={song.display_title}
                              className="entry-artwork"
                              style={{ width: 42, height: 42 }}
                            />
                          ) : (
                            <div
                              className="entry-artwork-fallback"
                              style={{ width: 42, height: 42 }}
                            >
                              ♪
                            </div>
                          )}
                          <span style={{ fontWeight: 700 }}>{song.display_title}</span>
                        </div>
                      </td>
                      <td style={{ color: "var(--ink-soft)" }}>{song.display_artist}</td>
                      <td style={{ textAlign: "right", fontFamily: "var(--font-mono)" }}>
                        #{song.peak_rank}
                      </td>
                      <td style={{ textAlign: "right", fontFamily: "var(--font-mono)" }}>
                        {song.weeks_on_chart}
                      </td>
                      <td style={{ textAlign: "right", fontFamily: "var(--font-mono)", fontWeight: 700 }}>
                        {song.total_points.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Charting Albums & Catalog */}
        <section className="section-block">
          <div className="section-header-row">
            <div>
              <h2 className="section-heading">Albums &amp; EPs</h2>
              <p className="section-sub">
                Charting and tracked releases linked to {artist.name}
              </p>
            </div>
            <Link href="/charts/all-dsp/albums" className="editorial-link">
              Full Top 50 Albums →
            </Link>
          </div>

          {chartingAlbums.length > 0 || catalogAlbums.length > 0 ? (
            <div className="directory-grid">
              {chartingAlbums.map((al) => (
                <Link
                  key={`chart-${al.canonical_id}`}
                  href={`/albums/${al.canonical_id}`}
                  className="directory-card"
                >
                  <div className="directory-card-media">
                    {al.artwork_url ? (
                      <img src={al.artwork_url} alt={al.display_title} className="directory-cover" />
                    ) : (
                      <div className="directory-avatar-fallback">LP</div>
                    )}
                    <span className="directory-rank-badge">#{al.rank}</span>
                  </div>
                  <div className="directory-card-body">
                    <div className="directory-card-title">{al.display_title}</div>
                    <div className="directory-card-meta">
                      <span>Album / EP</span>
                      <span>•</span>
                      <span>Peak #{al.peak_rank}</span>
                    </div>
                    <div className="directory-card-pts">
                      {al.total_points.toFixed(1)} All-DSP pts
                    </div>
                  </div>
                </Link>
              ))}

              {catalogAlbums
                .filter((ca) => !chartingAlbums.some((ch) => ch.canonical_id === ca.id))
                .map((ca) => (
                  <Link key={`cat-${ca.id}`} href={`/albums/${ca.id}`} className="directory-card">
                    <div className="directory-card-media">
                      {ca.artwork_url ? (
                        <img src={ca.artwork_url} alt={ca.title} className="directory-cover" />
                      ) : (
                        <div className="directory-avatar-fallback">LP</div>
                      )}
                    </div>
                    <div className="directory-card-body">
                      <div className="directory-card-title">{ca.title}</div>
                      <div className="directory-card-meta">
                        <span>{ca.album_type}</span>
                        {ca.release_date && (
                          <>
                            <span>•</span>
                            <span>{ca.release_date.slice(0, 10)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </Link>
                ))}
            </div>
          ) : (
            <div className="panel" style={{ padding: 24, color: "var(--ink-soft)" }}>
              No albums or EPs currently tracked for this artist.
            </div>
          )}
        </section>

        {/* Historical Chart Performance */}
        {history.length > 0 && (
          <section className="section-block">
            <div className="section-header-row">
              <div>
                <h2 className="section-heading">Chart History</h2>
                <p className="section-sub">
                  Recorded All-DSP Top 50 Artists snapshots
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
