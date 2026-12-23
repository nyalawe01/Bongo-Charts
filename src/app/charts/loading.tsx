import React from "react";

export default function ChartsDirectoryLoading() {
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

      <main className="page-shell tt-charts-hub" style={{ flex: 1 }}>
        <div className="tt-charts-container">
          {/* Official Charts Heading */}
          <div
            className="sk-shimmer"
            style={{ width: 280, maxWidth: "70%", height: 46, borderRadius: 8, marginBottom: 24 }}
          />

          {/* Interactive Tabs Shell */}
          <div className="chart_tabs" aria-hidden="true">
            {[96, 92, 114, 88, 106, 92].map((w, i) => (
              <div
                key={i}
                className="sk-shimmer"
                style={{ width: w, height: 38, borderRadius: 999 }}
              />
            ))}
          </div>

          {/* Full-width First Card + 2-Column Grid */}
          <div className="tt-chart-categories" aria-hidden="true">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="tt-chart-card"
                style={{
                  background: "#121212",
                  border: "1px solid rgba(255, 255, 255, 0.08)",
                }}
              >
                <div className="tt-chart-card-link" style={{ pointerEvents: "none" }}>
                  {/* Top-right topper */}
                  <div className="tt-chart-topper">
                    <div
                      className="sk-shimmer tt-chart-topper-img"
                      style={{ border: "none" }}
                    />
                    <div className="tt-chart-topper-details" style={{ alignItems: "flex-end", gap: 6 }}>
                      <div className="sk-shimmer" style={{ width: 110, height: 14, borderRadius: 4 }} />
                      <div className="sk-shimmer" style={{ width: 80, height: 11, borderRadius: 4 }} />
                    </div>
                  </div>

                  {/* Bottom-left title + short description */}
                  <div className="tt-chart-meta">
                    <div className="tt-chart-meta-text" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      <div className="sk-shimmer" style={{ width: "68%", height: 28, borderRadius: 6 }} />
                      <div className="sk-shimmer" style={{ width: "86%", height: 12, borderRadius: 4 }} />
                      <div className="sk-shimmer" style={{ width: "60%", height: 12, borderRadius: 4 }} />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
