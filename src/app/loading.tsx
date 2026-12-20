import React from "react";

export default function GlobalLoading() {
  return (
    <div className="sk-page">
      <div className="sk-header-bar sk-shimmer" />
      <div className="page-shell" style={{ paddingTop: 28 }}>
        <div className="sk-hero sk-shimmer" />
        <div className="sk-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="sk-row">
              <div className="sk-rank sk-shimmer" />
              <div className="sk-art sk-shimmer" />
              <div className="sk-lines">
                <div className="sk-line-lg sk-shimmer" />
                <div className="sk-line-sm sk-shimmer" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
