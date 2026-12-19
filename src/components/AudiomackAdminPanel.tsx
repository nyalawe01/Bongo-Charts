"use client";

import React, { useEffect, useState } from "react";

interface TrackedArtist {
  slug: string;
  name: string;
  profileUrl: string;
  songsFound: number;
  albumsFound: number;
  addedAt: string;
}

export function AudiomackAdminPanel() {
  const [artists, setArtists] = useState<TrackedArtist[]>([]);
  const [profileUrl, setProfileUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function loadArtists() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/audiomack");
      const data = await res.json();
      if (data.ok) {
        setArtists(Array.isArray(data.artists) ? data.artists : []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadArtists();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!profileUrl.trim()) return;
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/admin/audiomack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileUrl: profileUrl.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setStatusMsg(data.message || "Artist added.");
        setProfileUrl("");
        await loadArtists();
      } else {
        setStatusMsg(`Error: ${data.error || "Could not add artist."}`);
      }
    } catch {
      setStatusMsg("Network error while adding artist.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(slug: string) {
    await fetch(`/api/admin/audiomack?slug=${encodeURIComponent(slug)}`, {
      method: "DELETE",
    });
    await loadArtists();
  }

  return (
    <section className="panel" style={{ padding: 24, marginTop: 28 }}>
      <div className="section-header-row" style={{ marginBottom: 14 }}>
        <div>
          <h2 className="section-heading" style={{ fontSize: "1.4rem" }}>
            Audiomack Artist Profile Tracker ($0 Direct)
          </h2>
          <p className="section-sub">
            Paste any Tanzanian artist&apos;s Audiomack profile URL to automatically fetch their
            songs, albums, and track daily stream growth.
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={loadArtists} disabled={loading}>
          {loading ? "Loading..." : `Tracked Artists (${artists.length})`}
        </button>
      </div>

      <form
        onSubmit={handleAdd}
        style={{ display: "flex", gap: 10, flexWrap: "wrap", maxWidth: 680, marginBottom: 14 }}
      >
        <input
          type="text"
          className="editorial-input"
          style={{ flex: "1 1 320px" }}
          placeholder="https://audiomack.com/diamondplatnumz"
          value={profileUrl}
          onChange={(e) => setProfileUrl(e.target.value)}
          disabled={submitting}
        />
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? "Fetching Profile..." : "Add Artist Profile"}
        </button>
      </form>

      {statusMsg && (
        <p style={{ margin: "0 0 14px", fontSize: "0.86rem", fontWeight: 600, color: "#0756c9" }}>
          {statusMsg}
        </p>
      )}

      {artists.length > 0 && (
        <div style={{ display: "grid", gap: 8 }}>
          {artists.map((a) => (
            <div
              key={a.slug}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                padding: "10px 14px",
                background: "#f5f8fc",
                border: "1px solid rgba(7,21,45,0.09)",
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: "0.94rem" }}>{a.name}</div>
                <div style={{ fontSize: "0.78rem", color: "#4a5568" }}>
                  {a.profileUrl} · {a.songsFound} songs · {a.albumsFound} albums
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: "6px 12px", fontSize: "0.78rem" }}
                onClick={() => handleRemove(a.slug)}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
