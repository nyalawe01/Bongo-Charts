import React from "react";

export default function GlobalLoading() {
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

      {/* Homepage Hero Carousel skeleton */}
      <section
        aria-hidden="true"
        style={{
          marginTop: 84,
          background: "#0b1437",
          padding: "44px 20px",
        }}
      >
        <div
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            display: "grid",
            gridTemplateColumns: "minmax(0, 1.3fr) minmax(220px, 0.7fr)",
            gap: 32,
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="sk-shimmer" style={{ width: 160, height: 22, opacity: 0.25, borderRadius: 4 }} />
            <div className="sk-shimmer" style={{ width: "80%", height: 42, opacity: 0.25, borderRadius: 4 }} />
            <div className="sk-shimmer" style={{ width: "55%", height: 20, opacity: 0.2, borderRadius: 4 }} />
          </div>
          <div
            className="sk-shimmer"
            style={{
              width: "100%",
              maxWidth: 260,
              aspectRatio: "1 / 1",
              marginLeft: "auto",
              opacity: 0.22,
              borderRadius: 4,
            }}
          />
        </div>
      </section>

      {/* Homepage Featured Chart Summary Cards */}
      <main className="page-shell" style={{ flex: 1, paddingTop: 28 }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: 24,
          }}
        >
          {Array.from({ length: 3 }).map((_, cardIdx) => (
            <div key={cardIdx} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {/* Cobalt section title banner */}
              <div
                style={{
                  background: "var(--cobalt)",
                  height: 46,
                  padding: "0 16px",
                  display: "flex",
                  alignItems: "center",
                }}
              >
                <div className="sk-shimmer" style={{ width: 160, height: 18, opacity: 0.35, borderRadius: 4 }} />
              </div>

              {/* 5 ranked preview rows */}
              {Array.from({ length: 5 }).map((_, rowIdx) => (
                <div
                  key={rowIdx}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: "10px 6px",
                    borderBottom: "1px solid rgba(0, 0, 0, 0.08)",
                  }}
                >
                  <div className="sk-shimmer" style={{ width: 22, height: 22, borderRadius: 4 }} />
                  <div className="sk-shimmer" style={{ width: 48, height: 48, borderRadius: 4, flexShrink: 0 }} />
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
                    <div className="sk-shimmer" style={{ width: "70%", height: 15, borderRadius: 4 }} />
                    <div className="sk-shimmer" style={{ width: "45%", height: 12, borderRadius: 4 }} />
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
