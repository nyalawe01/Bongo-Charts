import React from "react";

export default function ChartsLoading() {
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

      <main className="page-shell" style={{ flex: 1 }}>
        <div className="oc-two-col">
          {/* Left main column: Editorial intro + Official Chart List */}
          <div className="oc-main-col">
            <section className="oc-chart-section oc-list-mode">
              {/* Chart Editorial Intro skeleton */}
              <div className="oc-chart-intro">
                <div
                  className="sk-shimmer"
                  style={{ width: "62%", height: 34, marginBottom: 10, borderRadius: 4 }}
                />
                <div
                  className="sk-shimmer"
                  style={{ width: 190, height: 16, marginBottom: 12, borderRadius: 4 }}
                />
                <div
                  className="sk-shimmer"
                  style={{ width: "92%", height: 14, marginBottom: 6, borderRadius: 4 }}
                />
                <div
                  className="sk-shimmer"
                  style={{ width: "74%", height: 14, borderRadius: 4 }}
                />
              </div>

              {/* Sticky cobalt title banner */}
              <div className="oc-sticky-header">
                <div className="oc-title-bar">
                  <div
                    className="sk-shimmer"
                    style={{
                      width: 220,
                      height: 22,
                      borderRadius: 4,
                      opacity: 0.35,
                    }}
                  />
                </div>
              </div>

              {/* Chart rows */}
              <div className="oc-chart-items">
                {Array.from({ length: 10 }).map((_, idx) => {
                  const isNo1 = idx === 0;
                  return (
                    <div
                      key={idx}
                      className={`oc-chart-item ${isNo1 ? "oc-chart-item-no1" : ""}`}
                    >
                      <div className="oc-item-content">
                        <div className="oc-position">
                          <div className="oc-rank-col">
                            <div
                              className="sk-shimmer"
                              style={{ width: 26, height: isNo1 ? 30 : 24, borderRadius: 4 }}
                            />
                            <div
                              className="sk-shimmer"
                              style={{ width: 18, height: 10, borderRadius: 2 }}
                            />
                          </div>
                          <div
                            className="sk-shimmer oc-artwork-small"
                            style={{ borderRadius: 4, flexShrink: 0 }}
                          />
                        </div>

                        <div className="oc-desc" style={{ width: "100%" }}>
                          <div
                            className="sk-shimmer"
                            style={{
                              width: isNo1 ? "58%" : `${42 + ((idx * 9) % 28)}%`,
                              height: 18,
                              marginBottom: 8,
                              borderRadius: 4,
                            }}
                          />
                          <div
                            className="sk-shimmer"
                            style={{
                              width: `${28 + ((idx * 7) % 20)}%`,
                              height: 14,
                              marginBottom: 10,
                              borderRadius: 4,
                            }}
                          />
                          <div style={{ display: "flex", gap: 14 }}>
                            <div className="sk-shimmer" style={{ width: 46, height: 12, borderRadius: 3 }} />
                            <div className="sk-shimmer" style={{ width: 52, height: 12, borderRadius: 3 }} />
                            <div className="sk-shimmer" style={{ width: 58, height: 12, borderRadius: 3 }} />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right sidebar column: Archive + Ad + Follow */}
          <aside className="oc-sidebar-col" aria-hidden="true">
            <div className="oc-sidebar-archive">
              <div
                className="sk-shimmer"
                style={{ width: "70%", height: 22, margin: "0 auto 16px", opacity: 0.3, borderRadius: 4 }}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="sk-shimmer" style={{ width: "100%", height: 40, borderRadius: 6, opacity: 0.85 }} />
                <div className="sk-shimmer" style={{ width: "100%", height: 40, borderRadius: 6, opacity: 0.85 }} />
                <div
                  className="sk-shimmer"
                  style={{ width: 120, height: 36, margin: "4px auto 0", borderRadius: 999, opacity: 0.5 }}
                />
              </div>
            </div>

            <div className="oc-sidebar-ad" />

            <div className="oc-sidebar-follow">
              <div
                className="sk-shimmer"
                style={{ width: "50%", height: 22, margin: "0 auto 16px", opacity: 0.3, borderRadius: 4 }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", padding: "0 8px" }}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="sk-shimmer"
                    style={{ width: 26, height: 26, borderRadius: 999, opacity: 0.3 }}
                  />
                ))}
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
