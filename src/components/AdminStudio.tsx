"use client";

import { useCallback, useEffect, useState } from "react";
import { Masthead } from "./Masthead";

interface MappingRow {
  id: string;
  dsp: string;
  entity_type: "song" | "album";
  external_key: string;
  external_id: string | null;
  external_title: string;
  external_artist: string;
  external_url: string | null;
  artwork_url: string | null;
  canonical_id: string | null;
  canonical_title: string | null;
  canonical_artist: string | null;
  canonical_is_tanzanian: number | null;
  confidence: number;
  match_reason: string;
  status: "pending" | "approved" | "rejected";
}

interface CanonicalOption {
  id: string;
  title: string;
  artist_credit: string;
  is_tanzanian: number;
}

interface ArtistRecord {
  id: string;
  name: string;
  is_tanzanian: number;
  country_code: string;
  spotify_id: string | null;
  apple_artist_id: string | null;
  youtube_channel_id: string | null;
  youtube_handle: string | null;
  image_url: string | null;
  spotify_followers: number | null;
  spotify_popularity: number | null;
  verified_by_admin: number;
  song_count: number;
  album_count: number;
}

export function AdminStudio({
  initialIntegrations,
  hideMasthead = false,
}: {
  initialIntegrations: {
    spotifyApiConfigured: boolean;
    youtubeApiConfigured: boolean;
  };
  hideMasthead?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<"matches" | "artists">("matches");
  const [statusFilter, setStatusFilter] = useState<string>("pending");
  const [dspFilter, setDspFilter] = useState<string>("all");
  const [matchQuery, setMatchQuery] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [totalMatches, setTotalMatches] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);

  const [mappings, setMappings] = useState<MappingRow[]>([]);
  const [canonicalSongs, setCanonicalSongs] = useState<CanonicalOption[]>([]);
  const [canonicalAlbums, setCanonicalAlbums] = useState<CanonicalOption[]>([]);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [remapTargets, setRemapTargets] = useState<Record<string, string>>({});
  const [loadingMatches, setLoadingMatches] = useState<boolean>(true);

  const [artistFilter, setArtistFilter] = useState<string>("tanzanian");
  const [artistQuery, setArtistQuery] = useState<string>("");
  const [artists, setArtists] = useState<ArtistRecord[]>([]);
  const [ytEdits, setYtEdits] = useState<Record<string, string>>({});
  const [spEdits, setSpEdits] = useState<Record<string, string>>({});

  // Add Artist form
  const [newName, setNewName] = useState<string>("");
  const [newSpotify, setNewSpotify] = useState<string>("");
  const [newYoutube, setNewYoutube] = useState<string>("");
  const [newIsTz, setNewIsTz] = useState<boolean>(true);

  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  const loadMappings = useCallback(async () => {
    setLoadingMatches(true);
    try {
      const params = new URLSearchParams({
        status: statusFilter,
        dsp: dspFilter,
        q: matchQuery,
        page: String(page),
        pageSize: "25",
      });
      const res = await fetch(`/api/admin/mappings?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as {
          mappings: MappingRow[];
          total: number;
          totalPages: number;
          canonicalSongs: CanonicalOption[];
          canonicalAlbums: CanonicalOption[];
        };
        setMappings(data.mappings);
        setTotalMatches(data.total);
        setTotalPages(data.totalPages);
        setCanonicalSongs(data.canonicalSongs);
        setCanonicalAlbums(data.canonicalAlbums);
      }
    } finally {
      setLoadingMatches(false);
    }
  }, [statusFilter, dspFilter, matchQuery, page]);

  const loadArtists = useCallback(async () => {
    const params = new URLSearchParams({
      filter: artistFilter,
      q: artistQuery,
    });
    const res = await fetch(`/api/admin/artists?${params.toString()}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as { artists: ArtistRecord[] };
      setArtists(data.artists.slice(0, 60));
    }
  }, [artistFilter, artistQuery]);

  useEffect(() => {
    void loadMappings();
  }, [loadMappings]);

  useEffect(() => {
    if (activeTab === "artists") {
      void loadArtists();
    }
  }, [activeTab, loadArtists]);

  const handleSingleDecision = async (
    row: MappingRow,
    status: "approved" | "rejected"
  ) => {
    const chosenCanonical = remapTargets[row.id] || row.canonical_id || undefined;
    const res = await fetch("/api/admin/mappings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: row.id,
        status,
        canonicalId: chosenCanonical !== row.canonical_id ? chosenCanonical : undefined,
      }),
    });
    if (res.ok) {
      setToast(
        `${status === "approved" ? "Approved" : "Rejected"} "${row.external_artist} — ${
          row.external_title
        }" (${row.dsp}) and updated official charts.`
      );
      setEditingRowId(null);
      setMappings((prev) => prev.filter((m) => m.id !== row.id));
      setTotalMatches((prev) => Math.max(0, prev - 1));
    }
  };

  const handleBulkApprove = async () => {
    const res = await fetch("/api/admin/mappings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "bulk_approve", minConfidence: 0.95 }),
    });
    if (res.ok) {
      const json = (await res.json()) as { approvedCount: number };
      setToast(
        `Bulk-approved ${json.approvedCount} high-confidence (>=95%) matches and recomputed weekly charts.`
      );
      setPage(1);
      await loadMappings();
    }
  };

  const handleAddArtist = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/artists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName,
        spotifyInput: newSpotify,
        youtubeInput: newYoutube,
        isTanzanian: newIsTz,
      }),
    });
    const json = (await res.json()) as { ok: boolean; error?: string };
    if (json.ok) {
      setToast(`Saved artist "${newName || newSpotify}" and refreshed chart eligibility.`);
      setNewName("");
      setNewSpotify("");
      setNewYoutube("");
      await loadArtists();
    } else {
      setToast(`Error: ${json.error || "Could not add artist"}`);
    }
  };

  const handleUpdateArtist = async (
    artistId: string,
    payload: { isTanzanian?: boolean; youtubeInput?: string; spotifyInput?: string }
  ) => {
    const res = await fetch("/api/admin/artists", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: artistId, ...payload }),
    });
    if (res.ok) {
      setToast("Updated artist metadata and recalculated charts.");
      await loadArtists();
    }
  };

  const handleSync = async () => {
    setIsSyncing(true);
    setToast("Running live Tanzania multi-DSP sync...");
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const json = (await res.json()) as {
        ok: boolean;
        summary?: { itemsIngested: number; newMatchesQueued: number };
      };
      if (json.ok && json.summary) {
        setToast(
          `Synced ${json.summary.itemsIngested} DSP entries (${json.summary.newMatchesQueued} new matches queued).`
        );
        await loadMappings();
        if (activeTab === "artists") await loadArtists();
      }
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <>
      {!hideMasthead && (
        <Masthead
          pendingMatches={statusFilter === "pending" ? totalMatches : 0}
          isSyncing={isSyncing}
          onSyncClick={handleSync}
        />
      )}

      <main className="page-shell">
        <section className="editorial-header">
          <div>
            <p className="issue-meta">Human-in-the-Loop Entity Resolution</p>
            <h1 className="chart-headline">Curator &amp; Match Approval Studio</h1>
            <p className="chart-subtitle">
              Seed canonical Spotify artist profiles, attach official YouTube channels manually,
              and approve or remap cross-DSP song and album matches.
            </p>
          </div>

          <div className="scope-toggle" role="tablist">
            <button
              type="button"
              id="admin-tab-matches"
              className={`scope-btn ${activeTab === "matches" ? "active" : ""}`}
              onClick={() => setActiveTab("matches")}
            >
              1. DSP Match Queue
            </button>
            <button
              type="button"
              id="admin-tab-artists"
              className={`scope-btn ${activeTab === "artists" ? "active" : ""}`}
              onClick={() => setActiveTab("artists")}
            >
              2. Artist Roster &amp; YouTube/Spotify Links
            </button>
          </div>
        </section>

        {toast && (
          <div className="notice-strip" role="status">
            <span>{toast}</span>
            <button
              type="button"
              className="btn btn-outline"
              style={{ padding: "4px 10px", fontSize: "0.78rem" }}
              onClick={() => setToast(null)}
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="notice-strip" style={{ backgroundColor: "#faf8f3" }}>
          <div>
            <strong>API Connectors:</strong>{" "}
            <span>
              Kworb TZ Scraper: <strong>Active</strong> · Apple Music TZ RSS/iTunes:{" "}
              <strong>Active</strong> · Spotify Web API:{" "}
              <strong>
                {initialIntegrations.spotifyApiConfigured
                  ? "Connected"
                  : "oEmbed Mode (Add SPOTIFY_CLIENT_ID for full ISRC catalog sync)"}
              </strong>{" "}
              · YouTube API v3:{" "}
              <strong>
                {initialIntegrations.youtubeApiConfigured
                  ? "Connected"
                  : "Kworb Trending Mode (Add YOUTUBE_API_KEY for channel view deltas)"}
              </strong>
            </span>
          </div>
        </div>

        {activeTab === "matches" ? (
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  Cross-DSP Match Verification Queue ({totalMatches})
                </h2>
                <p style={{ fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
                  Once approved, a DSP entry is permanently locked to its canonical track/album
                  for all future daily and weekly chart runs.
                </p>
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {statusFilter === "pending" && totalMatches > 0 && (
                  <button
                    type="button"
                    id="btn-bulk-approve"
                    className="btn btn-ink"
                    onClick={handleBulkApprove}
                  >
                    Bulk Approve ≥95% Confidence
                  </button>
                )}
              </div>
            </div>

            <div className="form-row" style={{ marginBottom: 18 }}>
              <div>
                <label className="field-label" htmlFor="filter-match-status">
                  Review Status
                </label>
                <select
                  id="filter-match-status"
                  className="select-input"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="pending">Pending Manual Review</option>
                  <option value="approved">Approved &amp; Locked</option>
                  <option value="rejected">Rejected / Excluded</option>
                  <option value="all">All Mappings</option>
                </select>
              </div>

              <div>
                <label className="field-label" htmlFor="filter-match-dsp">
                  DSP Source
                </label>
                <select
                  id="filter-match-dsp"
                  className="select-input"
                  value={dspFilter}
                  onChange={(e) => {
                    setDspFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">All DSPs</option>
                  <option value="apple_music">Apple Music TZ</option>
                  <option value="shazam">Shazam TZ</option>
                  <option value="youtube_trending">YouTube TZ Trending</option>
                  <option value="youtube_weekly">YouTube TZ Weekly</option>
                  <option value="spotify">Spotify</option>
                </select>
              </div>

              <div>
                <label className="field-label" htmlFor="filter-match-search">
                  Search Title or Artist
                </label>
                <input
                  id="filter-match-search"
                  type="search"
                  className="text-input"
                  placeholder="e.g. Zuchu, Wewe, D Voice..."
                  value={matchQuery}
                  onChange={(e) => {
                    setMatchQuery(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>

            {loadingMatches ? (
              <div className="empty-state">Loading DSP match candidates...</div>
            ) : mappings.length === 0 ? (
              <div className="empty-state">
                <h3>No mappings in this filter</h3>
                <p>All items in this view have been processed.</p>
              </div>
            ) : (
              <>
                <div className="ledger-wrap">
                  <table className="chart-ledger">
                    <thead>
                      <tr>
                        <th>DSP Source Entry</th>
                        <th>Confidence &amp; Rationale</th>
                        <th>Canonical Target (Approve or Remap)</th>
                        <th className="num-col">Decision</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mappings.map((row, idx) => {
                        const isRemapping = editingRowId === row.id;
                        const options =
                          row.entity_type === "album" ? canonicalAlbums : canonicalSongs;
                        const pct = Math.round(row.confidence * 100);
                        const selectedId = remapTargets[row.id] ?? row.canonical_id ?? "";
                        const remappedOption = remapTargets[row.id]
                          ? options.find((o) => o.id === remapTargets[row.id])
                          : null;

                        return (
                          <tr key={row.id}>
                            <td>
                              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                <span className="dsp-pill">
                                  {row.dsp.replace("_", " ").toUpperCase()} · {row.entity_type}
                                </span>
                              </div>
                              <div className="track-title" style={{ marginTop: 5 }}>
                                {row.external_title}
                              </div>
                              <div className="track-artist">
                                <span>{row.external_artist}</span>
                                {row.external_url && (
                                  <a
                                    href={row.external_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{
                                      textDecoration: "underline",
                                      fontSize: "0.75rem",
                                    }}
                                  >
                                    Inspect Source ↗
                                  </a>
                                )}
                              </div>
                            </td>

                            <td>
                              <span
                                className={`confidence-chip ${
                                  pct >= 93 ? "conf-high" : "conf-med"
                                }`}
                              >
                                {pct}% Match
                              </span>
                              <div
                                style={{
                                  fontSize: "0.79rem",
                                  color: "var(--ink-secondary)",
                                  marginTop: 5,
                                  maxWidth: 260,
                                }}
                              >
                                {row.match_reason}
                              </div>
                            </td>

                            <td style={{ minWidth: 260 }}>
                              {isRemapping ? (
                                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                                  <select
                                    aria-label={`Canonical match for ${row.external_title}`}
                                    className="select-input"
                                    value={selectedId}
                                    onChange={(e) =>
                                      setRemapTargets((prev) => ({
                                        ...prev,
                                        [row.id]: e.target.value,
                                      }))
                                    }
                                  >
                                    {options.map((opt) => (
                                      <option key={opt.id} value={opt.id}>
                                        {opt.is_tanzanian ? "[TZ] " : "[INTL] "}
                                        {opt.artist_credit} — {opt.title}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    className="btn btn-outline"
                                    style={{ padding: "5px 8px", fontSize: "0.75rem" }}
                                    onClick={() => setEditingRowId(null)}
                                  >
                                    Done
                                  </button>
                                </div>
                              ) : (
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: 10,
                                  }}
                                >
                                  <div>
                                    <div className="track-title" style={{ fontSize: "0.9rem" }}>
                                      {remappedOption
                                        ? remappedOption.title
                                        : row.canonical_title || row.external_title}
                                    </div>
                                    <div className="track-artist">
                                      <span>
                                        {remappedOption
                                          ? remappedOption.artist_credit
                                          : row.canonical_artist || row.external_artist}
                                      </span>
                                      {(remappedOption
                                        ? remappedOption.is_tanzanian === 1
                                        : row.canonical_is_tanzanian === 1) && (
                                        <span className="tz-tag">TZ</span>
                                      )}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    className="btn btn-outline"
                                    style={{ padding: "4px 9px", fontSize: "0.75rem" }}
                                    onClick={() => setEditingRowId(row.id)}
                                  >
                                    Remap
                                  </button>
                                </div>
                              )}
                            </td>

                            <td className="num-col" style={{ whiteSpace: "nowrap" }}>
                              <div
                                style={{
                                  display: "inline-flex",
                                  gap: 6,
                                  justifyContent: "flex-end",
                                }}
                              >
                                <button
                                  type="button"
                                  id={idx === 0 ? "btn-approve-first-match" : undefined}
                                  className="btn btn-approve"
                                  onClick={() => handleSingleDecision(row, "approved")}
                                >
                                  {remapTargets[row.id] &&
                                  remapTargets[row.id] !== row.canonical_id
                                    ? "Remap & Approve"
                                    : "Approve"}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-reject"
                                  onClick={() => handleSingleDecision(row, "rejected")}
                                >
                                  Reject
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginTop: 16,
                    }}
                  >
                    <span className="mono-stat">
                      Page {page} of {totalPages} ({totalMatches} total matches)
                    </span>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-outline"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                      >
                        ← Previous
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      >
                        Next →
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="admin-grid">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Add or Link Tanzanian Artist Profile</h2>
                  <p style={{ fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
                    Paste a Spotify Artist URL to seed canonical metadata and attach the
                    artist&apos;s official YouTube channel/handle for accurate video matching.
                  </p>
                </div>
              </div>

              <form onSubmit={handleAddArtist} className="form-row">
                <div>
                  <label className="field-label" htmlFor="new-artist-name">
                    Artist Name
                  </label>
                  <input
                    id="new-artist-name"
                    type="text"
                    className="text-input"
                    placeholder="e.g. Diamond Platnumz"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="new-artist-spotify">
                    Spotify Artist URL or ID
                  </label>
                  <input
                    id="new-artist-spotify"
                    type="text"
                    className="text-input"
                    placeholder="https://open.spotify.com/artist/..."
                    value={newSpotify}
                    onChange={(e) => setNewSpotify(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="new-artist-youtube">
                    Official YouTube Channel / @Handle
                  </label>
                  <input
                    id="new-artist-youtube"
                    type="text"
                    className="text-input"
                    placeholder="@DiamondPlatnumz or UC..."
                    value={newYoutube}
                    onChange={(e) => setNewYoutube(e.target.value)}
                  />
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: "0.85rem",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={newIsTz}
                      onChange={(e) => setNewIsTz(e.target.checked)}
                    />
                    Tanzanian (TZ)
                  </label>

                  <button type="submit" id="btn-save-artist" className="btn btn-ink">
                    Save Artist
                  </button>
                </div>
              </form>
            </section>

            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">Canonical Artist Directory</h2>

                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <select
                    id="filter-artist-roster"
                    className="select-input"
                    style={{ width: "auto" }}
                    value={artistFilter}
                    onChange={(e) => setArtistFilter(e.target.value)}
                  >
                    <option value="tanzanian">Tanzanian Roster (TZ)</option>
                    <option value="unverified">
                      Newly Discovered on Charts (Review Nationality)
                    </option>
                    <option value="non_tz">Non-Tanzanian Reference</option>
                    <option value="all">All Artists</option>
                  </select>

                  <input
                    id="search-artist-roster"
                    type="search"
                    className="text-input"
                    style={{ width: 220 }}
                    placeholder="Search artist..."
                    value={artistQuery}
                    onChange={(e) => setArtistQuery(e.target.value)}
                  />
                </div>
              </div>

              <div className="ledger-wrap">
                <table className="chart-ledger">
                  <thead>
                    <tr>
                      <th>Artist</th>
                      <th>Eligibility</th>
                      <th>Spotify ID / Link</th>
                      <th>Manual YouTube Channel / @Handle</th>
                      <th className="num-col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {artists.map((art) => (
                      <tr key={art.id}>
                        <td>
                          <div className="track-title">{art.name}</div>
                          <div className="track-artist">
                            {art.song_count} songs · {art.album_count} albums
                            {art.apple_artist_id && (
                              <span className="dsp-pill">Apple #{art.apple_artist_id}</span>
                            )}
                          </div>
                        </td>

                        <td>
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ padding: "4px 10px", fontSize: "0.76rem" }}
                            onClick={() =>
                              handleUpdateArtist(art.id, {
                                isTanzanian: art.is_tanzanian !== 1,
                              })
                            }
                          >
                            {art.is_tanzanian === 1
                              ? "✓ Tanzanian (TZ)"
                              : "International (Click to mark TZ)"}
                          </button>
                        </td>

                        <td>
                          <input
                            type="text"
                            className="text-input"
                            style={{ minWidth: 170 }}
                            placeholder="Paste Spotify URL/ID"
                            value={spEdits[art.id] ?? art.spotify_id ?? ""}
                            onChange={(e) =>
                              setSpEdits((prev) => ({
                                ...prev,
                                [art.id]: e.target.value,
                              }))
                            }
                          />
                        </td>

                        <td>
                          <input
                            type="text"
                            className="text-input"
                            style={{ minWidth: 180 }}
                            placeholder="@OfficialChannel or UC..."
                            value={
                              ytEdits[art.id] ??
                              art.youtube_handle ??
                              art.youtube_channel_id ??
                              ""
                            }
                            onChange={(e) =>
                              setYtEdits((prev) => ({
                                ...prev,
                                [art.id]: e.target.value,
                              }))
                            }
                          />
                        </td>

                        <td className="num-col">
                          <button
                            type="button"
                            className="btn btn-ink"
                            style={{ padding: "6px 12px", fontSize: "0.78rem" }}
                            onClick={() =>
                              handleUpdateArtist(art.id, {
                                youtubeInput:
                                  ytEdits[art.id] ??
                                  art.youtube_handle ??
                                  art.youtube_channel_id ??
                                  "",
                                spotifyInput: spEdits[art.id] ?? art.spotify_id ?? "",
                              })
                            }
                          >
                            Save Links
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </main>
    </>
  );
}
