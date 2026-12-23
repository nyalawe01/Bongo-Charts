import React from "react";

export default function HomeLoading() {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#000000" }}>
      <header className="site-header" aria-hidden="true">
        <div className="nav-bar">
          <div className="nav-left">
            <div className="sk-shimmer" style={{ width: 96, height: 42, borderRadius: 6 }} />
          </div>
          <div className="desktop-nav" style={{ gap: 12 }}>
            <div className="sk-shimmer" style={{ width: 76, height: 34, borderRadius: 999 }} />
            <div className="sk-shimmer" style={{ width: 84, height: 34, borderRadius: 999 }} />
          </div>
        </div>
      </header>

      {/* Hero skeleton */}
      <section
        style={{
          minHeight: "62vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          padding: "48px 20px",
          background: "#000000",
        }}
        aria-hidden="true"
      >
        <div className="sk-shimmer" style={{ width: 340, maxWidth: "85%", height: 52, borderRadius: 8 }} />
        <div className="sk-shimmer" style={{ width: 260, maxWidth: "70%", height: 52, borderRadius: 8 }} />
        <div className="sk-shimmer" style={{ width: 420, maxWidth: "88%", height: 16, borderRadius: 4, marginTop: 8 }} />
        <div className="sk-shimmer" style={{ width: 180, height: 46, borderRadius: 999, marginTop: 12 }} />
      </section>

      <main className="page-shell" style={{ flex: 1 }}>
        {/* Animated Banner skeleton */}
        <div
          className="sk-shimmer"
          style={{ width: "100%", height: 240, borderRadius: 18, marginBottom: 36 }}
        />

        {/* 3-Column Preview Grid skeleton */}
        <div className="featured-charts-grid" aria-hidden="true">
          {Array.from({ length: 3 }).map((_, col) => (
            <div key={col} style={{ padding: 16, background: "#0d0d0d", borderRadius: 12 }}>
              <div className="sk-shimmer" style={{ width: "60%", height: 18, borderRadius: 4, marginBottom: 18 }} />
              {Array.from({ length: 5 }).map((__, row) => (
                <div key={row} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
                  <div className="sk-shimmer" style={{ width: 44, height: 44, borderRadius: 8, flexShrink: 0 }} />
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
                    <div className="sk-shimmer" style={{ width: "70%", height: 14, borderRadius: 4 }} />
                    <div className="sk-shimmer" style={{ width: "45%", height: 11, borderRadius: 4 }} />
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
