import React from "react";

export default function ChartsLoading() {
  return (
    <div className="sk-page">
      <div className="sk-header-bar sk-shimmer" />
      <div className="page-shell" style={{ paddingTop: 20 }}>
        <div className="sk-grid">
          {Array.from({ length: 10 }).map((_, i) => (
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
