import React from "react";

export default function ChartsDirectoryLoading() {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Exact top navbar shell */}
      <header className="site-header" aria-hidden="true">
        <div className="nav-bar">
          <div className="nav-left">
            <div className="sk-shimmer" style={{ width: 150, height: 42, borderRadius: 4 }} />
          </div>
          <div className="desktop-nav" style={{ gap: 20 }}>
            <div className="sk-shimmer" style={{ width: 52, height: 16, borderRadius: 4 }} />
            <div className="sk-shimmer" style={{ width: 64, height: 16, borderRadius: 4 }} />
          </div>
        </div>
      </header>

      <main className="page-shell oc-dir-page" style={{ flex: 1 }}>
        {/* Intro Prose skeleton */}
        <section className="oc-dir-intro">
          <div
            className="sk-shimmer"
            style={{ width: "48%", minWidth: 220, height: 42, marginBottom: 14, borderRadius: 4 }}
          />
          <div
            className="sk-shimmer"
            style={{ width: "86%", height: 16, marginBottom: 8, borderRadius: 4 }}
          />
          <div
            className="sk-shimmer"
            style={{ width: "64%", height: 16, borderRadius: 4 }}
          />
        </section>

        {/* Two Prominent Cobalt Feature Tiles skeleton */}
        <section className="oc-dir-hero-grid" aria-hidden="true">
          <div className="oc-dir-hero-tile" style={{ minHeight: 84 }}>
            <div className="sk-shimmer" style={{ width: "65%", height: 22, opacity: 0.35, borderRadius: 4 }} />
          </div>
          <div className="oc-dir-hero-tile" style={{ minHeight: 84 }}>
            <div className="sk-shimmer" style={{ width: "65%", height: 22, opacity: 0.35, borderRadius: 4 }} />
          </div>
        </section>

        {/* Directory Sections with 2x2 Collage Cards */}
        {Array.from({ length: 3 }).map((_, secIdx) => (
          <section key={secIdx} className="oc-dir-section" aria-hidden="true">
            <div
              className="sk-shimmer"
              style={{ width: 220, height: 26, marginBottom: 18, borderRadius: 4 }}
            />
            <div className="oc-dir-grid">
              {Array.from({ length: 4 }).map((__, tileIdx) => (
                <div key={tileIdx} className="oc-dir-card">
                  <div className="oc-dir-collage">
                    {Array.from({ length: 4 }).map((___, imgIdx) => (
                      <div
                        key={imgIdx}
                        className="sk-shimmer"
                        style={{ width: "100%", height: "100%", aspectRatio: "1 / 1" }}
                      />
                    ))}
                  </div>
                  <div className="oc-dir-card-meta">
                    <div
                      className="sk-shimmer"
                      style={{ width: "72%", height: 16, marginBottom: 6, borderRadius: 4 }}
                    />
                    <div
                      className="sk-shimmer"
                      style={{ width: "42%", height: 12, borderRadius: 4 }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
