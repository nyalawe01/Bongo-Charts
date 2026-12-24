"use client";

import React, { useState } from "react";
import Link from "next/link";

export interface CreatorChartCard {
  slug: string;
  title: string;
  description: string;
  cadence: string;
  href: string;
  variant: "dark" | "elevated" | "amber";
  topper: {
    name: string;
    subtitle: string;
    avatarUrl: string | null;
  } | null;
}

export interface TrackedCreatorPreview {
  id: string;
  name: string;
  handle: string;
  category: string;
  avatarUrl: string | null;
}

function ChartArrowIcon() {
  return (
    <div className="tt-card-arrow" aria-hidden="true">
      <svg
        width="1em"
        height="1em"
        viewBox="0 0 110 110"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="tt-arrow-svg"
      >
        <rect
          x="1.25"
          y="1.25"
          width="107.5"
          height="107.5"
          rx="25.75"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M43.573 42.474a2.72 2.72 0 0 1 .802-1.85 2.719 2.719 0 0 1 1.849-.802l21.974-.526a2.469 2.469 0 0 1 1.813.715 2.47 2.47 0 0 1 .714 1.812L70.2 63.797a2.723 2.723 0 0 1-.817 1.821 2.718 2.718 0 0 1-1.833.786 2.47 2.47 0 0 1-1.798-.699 2.466 2.466 0 0 1-.73-1.783l.376-15.723-21.724 21.724a2.72 2.72 0 0 1-1.85.802 2.469 2.469 0 0 1-1.812-.714 2.47 2.47 0 0 1-.715-1.813 2.719 2.719 0 0 1 .802-1.85l21.724-21.724-15.722.377a2.469 2.469 0 0 1-1.813-.715 2.469 2.469 0 0 1-.714-1.812Z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
}

export function CreatorsDirectoryClient({
  cards,
  trackedCreators,
  categories,
  hasLiveData,
}: {
  cards: CreatorChartCard[];
  trackedCreators: TrackedCreatorPreview[];
  categories: string[];
  hasLiveData: boolean;
}) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const filteredCreators =
    selectedCategory === "All"
      ? trackedCreators
      : trackedCreators.filter((c) => c.category === selectedCategory);

  return (
    <div className="tt-charts-container">
      <div style={{ marginBottom: 24 }}>
        <h1 className="tt-charts-heading">Creator Charts</h1>
        <p
          style={{
            color: "rgba(255,255,255,0.65)",
            fontSize: 15,
            maxWidth: 640,
            margin: "8px 0 0",
            lineHeight: 1.5,
          }}
        >
          Tanzania&apos;s digital creator rankings — starting with verified public
          Instagram creator, comedy, media, lifestyle, and sports accounts.
        </p>
      </div>

      {/* Platform tab bar — Instagram active for now */}
      <div className="chart_tabs" role="tablist" aria-label="Creator platforms">
        <button
          type="button"
          role="tab"
          aria-selected={true}
          className="chart_tab active"
        >
          Instagram
        </button>
      </div>

      {!hasLiveData && (
        <div
          style={{
            border: "1px solid rgba(255,255,255,0.14)",
            borderRadius: 12,
            padding: "14px 18px",
            marginBottom: 24,
            background: "rgba(255,255,255,0.03)",
            color: "rgba(255,255,255,0.75)",
            fontSize: 13.5,
            lineHeight: 1.5,
          }}
        >
          Instagram creator rankings are awaiting their first automated update.
          Once verified data is collected, daily and weekly positions will appear
          automatically across all charts below.
        </div>
      )}

      {/* Charts grid matching /charts layout (first card full row, then 2-column grid) */}
      <div className="tt-chart-categories" role="tabpanel">
        {cards.map((card) => (
          <div
            key={card.slug}
            className={`tt-chart-card tt-chart-card--${card.variant}`}
          >
            <Link href={card.href} className="tt-chart-card-link">
              <div className="tt-chart-topper">
                <div className="tt-chart-topper-img">
                  {card.topper?.avatarUrl ? (
                    <img
                      src={card.topper.avatarUrl}
                      alt={card.topper.name}
                      loading="lazy"
                    />
                  ) : (
                    <div className="tt-chart-topper-fallback">IG</div>
                  )}
                </div>
                <div className="tt-chart-topper-details">
                  <p className="tt-topper-title">
                    {card.topper?.name || card.cadence}
                  </p>
                  <p className="tt-topper-sub">
                    {card.topper?.subtitle || "Instagram Tanzania"}
                  </p>
                </div>
              </div>

              <div className="tt-chart-meta">
                <div className="tt-chart-meta-text">
                  <h2 className="tt-card-title">{card.title}</h2>
                  <p className="tt-card-desc">{card.description}</p>
                </div>
                <ChartArrowIcon />
              </div>
            </Link>
          </div>
        ))}
      </div>

      {/* Tracked Tanzanian Instagram Creators Roster */}
      <section style={{ marginTop: 56 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            flexWrap: "wrap",
            gap: 16,
            marginBottom: 18,
          }}
        >
          <div>
            <h2
              style={{
                fontSize: 22,
                fontWeight: 700,
                color: "#FFFFFF",
                margin: 0,
              }}
            >
              Tracked Tanzanian Creators
            </h2>
            <p
              style={{
                fontSize: 13.5,
                color: "rgba(255,255,255,0.6)",
                margin: "4px 0 0",
              }}
            >
              {trackedCreators.length} verified creator accounts monitored on Instagram
            </p>
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            {["All", ...categories].map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: 999,
                    border: active
                      ? "1px solid #F1920C"
                      : "1px solid rgba(255,255,255,0.18)",
                    background: active ? "#F1920C" : "transparent",
                    color: active ? "#000000" : "#FFFFFF",
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
            gap: 12,
          }}
        >
          {filteredCreators.map((creator) => (
            <a
              key={creator.id}
              href={`https://www.instagram.com/${encodeURIComponent(creator.handle)}/`}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "12px 14px",
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.12)",
                background: "#0B0B0B",
                color: "#FFFFFF",
                textDecoration: "none",
              }}
            >
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: "50%",
                  overflow: "hidden",
                  background: "#1A1A1A",
                  color: "#F1920C",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 13,
                  fontWeight: 700,
                  flexShrink: 0,
                }}
              >
                {creator.avatarUrl ? (
                  <img
                    src={creator.avatarUrl}
                    alt={creator.name}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    loading="lazy"
                  />
                ) : (
                  creator.name.slice(0, 2).toUpperCase()
                )}
              </div>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {creator.name}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: "rgba(255,255,255,0.55)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  @{creator.handle} · {creator.category}
                </div>
              </div>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
