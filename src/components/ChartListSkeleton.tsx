import React from "react";

export function ChartListSkeleton() {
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

      <main className="page-shell" style={{ flex: 1 }}>
        <div className="oc-two-col">
          <div className="oc-main-col">
            <section className="oc-chart-section tt-single-chart-page oc-list-mode" aria-hidden="true">
              {/* Centered Two-Line Header + Date Pill */}
              <div className="tt-page-header">
                <div className="tt-back-row">
                  <div className="sk-shimmer" style={{ width: 86, height: 34, borderRadius: 999 }} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, width: "100%" }}>
                  <div className="sk-shimmer" style={{ width: 260, maxWidth: "72%", height: 38, borderRadius: 6 }} />
                  <div className="sk-shimmer" style={{ width: 190, maxWidth: "56%", height: 38, borderRadius: 6 }} />
                </div>
                <div className="tt-date-wrapper">
                  <div className="sk-shimmer" style={{ width: 38, height: 38, borderRadius: 999 }} />
                  <div className="sk-shimmer" style={{ width: 190, height: 36, borderRadius: 999 }} />
                  <div className="sk-shimmer" style={{ width: 38, height: 38, borderRadius: 999 }} />
                </div>
                <div className="sk-shimmer" style={{ width: 420, maxWidth: "85%", height: 14, borderRadius: 4 }} />
                <div className="sk-shimmer" style={{ width: 132, height: 36, borderRadius: 999 }} />
              </div>

              {/* Clean Dark Table Skeleton */}
              <div
                className="oc-chart-items tt-chart-table"
                style={{ background: "#121212", border: "1px solid rgba(255, 255, 255, 0.08)", borderRadius: 16, overflow: "hidden" }}
              >
                <div className="tt-table-head">
                  <div className="sk-shimmer" style={{ width: 32, height: 12, borderRadius: 4 }} />
                  <div className="sk-shimmer" style={{ width: 48, height: 12, borderRadius: 4 }} />
                  <div className="sk-shimmer" style={{ width: 36, height: 12, borderRadius: 4, margin: "0 auto" }} />
                  <div className="sk-shimmer" style={{ width: 28, height: 12, borderRadius: 4, margin: "0 auto" }} />
                  <div className="sk-shimmer" style={{ width: 30, height: 12, borderRadius: 4, margin: "0 auto" }} />
                </div>

                {Array.from({ length: 10 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="oc-chart-item"
                    style={{
                      background: "#121212",
                      borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
                      borderLeft: "none",
                    }}
                  >
                    <div className="oc-item-content">
                      <div className="oc-position">
                        <div className="oc-rank-col">
                          <div className="sk-shimmer" style={{ width: 22, height: 18, borderRadius: 4 }} />
                          <div className="sk-shimmer" style={{ width: 12, height: 10, borderRadius: 2 }} />
                        </div>
                        <div className="oc-artwork-wrap">
                          <div className="sk-shimmer" style={{ width: "100%", height: "100%", borderRadius: 8 }} />
                        </div>
                      </div>

                      <div className="oc-description" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        <div className="sk-shimmer" style={{ width: "62%", height: 15, borderRadius: 4 }} />
                        <div className="sk-shimmer" style={{ width: "40%", height: 12, borderRadius: 4 }} />
                      </div>

                      <div className="tt-metric-col">
                        <div className="sk-shimmer" style={{ width: 22, height: 14, borderRadius: 4 }} />
                      </div>
                      <div className="tt-metric-col">
                        <div className="sk-shimmer" style={{ width: 22, height: 14, borderRadius: 4 }} />
                      </div>
                      <div className="tt-metric-col">
                        <div className="sk-shimmer" style={{ width: 22, height: 14, borderRadius: 4 }} />
                      </div>
                      <div className="oc-row-actions">
                        <div className="sk-shimmer" style={{ width: 24, height: 24, borderRadius: 999 }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Neutral Dark Grey Sidebar Skeleton */}
          <aside className="oc-sidebar" aria-hidden="true" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ background: "#121212", border: "1px solid rgba(255,255,255,0.08)", padding: 20 }}>
              <div className="sk-shimmer" style={{ width: "60%", height: 18, borderRadius: 4, marginBottom: 14 }} />
              <div className="sk-shimmer" style={{ width: "100%", height: 40, borderRadius: 8, marginBottom: 10 }} />
              <div className="sk-shimmer" style={{ width: "100%", height: 40, borderRadius: 8 }} />
            </div>
            <div style={{ background: "#121212", border: "1px solid rgba(255,255,255,0.08)", padding: 20 }}>
              <div className="sk-shimmer" style={{ width: "55%", height: 18, borderRadius: 4, marginBottom: 14 }} />
              <div className="sk-shimmer" style={{ width: "100%", height: 56, borderRadius: 8 }} />
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
