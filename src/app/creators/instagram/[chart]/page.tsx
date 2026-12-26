import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUp, ArrowDown, Minus, Star, ExternalLink } from "lucide-react";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { getNavigationShellData } from "@/lib/queries";
import {
  getCreatorChartMeta,
  getInstagramCreatorChartPublic,
  INSTAGRAM_CREATOR_CHARTS,
  type CreatorChartSlug,
} from "@/lib/creators-queries";

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ chart: string }>;
}): Promise<Metadata> {
  const { chart } = await params;
  const meta = getCreatorChartMeta(chart);
  if (!meta) return { title: "Creator Chart Not Found — Bongo Charts" };
  return {
    title: `${meta.title} | Bongo Charts`,
    description: meta.longDescription,
  };
}

export default async function InstagramCreatorChartPage({
  params,
  searchParams,
}: {
  params: Promise<{ chart: string }>;
  searchParams: Promise<{ category?: string }>;
}) {
  const { chart } = await params;
  const meta = getCreatorChartMeta(chart);
  if (!meta) notFound();

  const sp = await searchParams;
  const activeCategory = sp.category || "All";
  const nav = getNavigationShellData();
  const data = getInstagramCreatorChartPublic(
    meta.slug as CreatorChartSlug,
    activeCategory
  );

  const formattedDate = data.snapshotDate
    ? new Date(`${data.snapshotDate}T00:00:00Z`).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : null;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav enabledDsps={nav.enabledDsps} />

      <main className="page-shell" style={{ flex: 1, maxWidth: 1120, margin: "0 auto", width: "100%" }}>
        <div style={{ marginBottom: 20 }}>
          <Link
            href="/creators"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: "rgba(255,255,255,0.72)",
              fontSize: 13.5,
              textDecoration: "none",
            }}
          >
            <ArrowLeft size={15} />
            Back to Creator Charts
          </Link>
        </div>

        <header style={{ marginBottom: 24 }}>
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "#F1920C",
              marginBottom: 8,
            }}
          >
            Instagram Tanzania · {meta.cadence}
          </div>
          <h1
            style={{
              fontSize: "clamp(1.75rem, 3.5vw, 2.5rem)",
              fontWeight: 800,
              color: "#FFFFFF",
              margin: 0,
              letterSpacing: "-0.02em",
            }}
          >
            {meta.title}
          </h1>
          <p
            style={{
              fontSize: 14.5,
              color: "rgba(255,255,255,0.68)",
              maxWidth: 680,
              margin: "10px 0 0",
              lineHeight: 1.55,
            }}
          >
            {meta.longDescription}
          </p>
          {formattedDate && (
            <p
              style={{
                fontSize: 12.5,
                color: "rgba(255,255,255,0.45)",
                margin: "8px 0 0",
              }}
            >
              Updated {formattedDate}
            </p>
          )}
        </header>

        {/* Chart Switcher Tabs */}
        <div className="chart_tabs" style={{ marginBottom: 18 }}>
          {INSTAGRAM_CREATOR_CHARTS.map((c) => {
            const active = c.slug === meta.slug;
            return (
              <Link
                key={c.slug}
                href={`/creators/instagram/${c.slug}`}
                className={`chart_tab ${active ? "active" : ""}`}
                style={{ textDecoration: "none" }}
              >
                {c.shortTitle}
              </Link>
            );
          })}
        </div>

        {/* Category Filter Pills */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 24 }}>
          {["All", ...data.categories].map((cat) => {
            const isActive = activeCategory === cat;
            const href =
              cat === "All"
                ? `/creators/instagram/${meta.slug}`
                : `/creators/instagram/${meta.slug}?category=${encodeURIComponent(cat)}`;
            return (
              <Link
                key={cat}
                href={href}
                style={{
                  padding: "6px 14px",
                  borderRadius: 999,
                  border: isActive
                    ? "1px solid #F1920C"
                    : "1px solid rgba(255,255,255,0.18)",
                  background: isActive ? "#F1920C" : "transparent",
                  color: isActive ? "#000000" : "#FFFFFF",
                  fontSize: 12.5,
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                {cat}
              </Link>
            );
          })}
        </div>

        {/* Chart Rankings Table (Public — NO raw follower/view counts) */}
        {data.entries.length === 0 ? (
          <div
            style={{
              border: "1px solid rgba(255,255,255,0.14)",
              borderRadius: 14,
              padding: "42px 24px",
              textAlign: "center",
              background: "#0B0B0B",
            }}
          >
            <h2 style={{ color: "#FFFFFF", fontSize: 18, margin: "0 0 8px" }}>
              Awaiting First Automated Update
            </h2>
            <p
              style={{
                color: "rgba(255,255,255,0.65)",
                fontSize: 14,
                maxWidth: 520,
                margin: "0 auto",
                lineHeight: 1.55,
              }}
            >
              {data.trackedCreatorCount} Tanzanian Instagram creators are queued for tracking.
              Once the first verified scheduled sync completes, rankings will appear here automatically.
            </p>
          </div>
        ) : (
          <div
            style={{
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: 14,
              background: "#000000",
            }}
          >
            <div
              className="bc-sticky-chart-head"
              style={{
                display: "grid",
                gridTemplateColumns: "64px 1fr 140px 72px 44px",
                gap: 12,
                padding: "12px 18px",
                borderBottom: "1px solid rgba(255,255,255,0.12)",
                borderTopLeftRadius: 13,
                borderTopRightRadius: 13,
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "rgba(255,255,255,0.7)",
              }}
            >
              <span>Rank</span>
              <span>Creator</span>
              <span>Category</span>
              <span style={{ textAlign: "center" }}>Prev</span>
              <span />
            </div>

            {data.entries.map((row) => (
              <div
                key={row.creatorId}
                style={{
                  display: "grid",
                  gridTemplateColumns: "64px 1fr 140px 72px 44px",
                  gap: 12,
                  alignItems: "center",
                  padding: "14px 18px",
                  borderBottom: "1px solid rgba(255,255,255,0.07)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    style={{
                      fontSize: 20,
                      fontWeight: 800,
                      color: row.rank === 1 ? "#F1920C" : "#FFFFFF",
                      minWidth: 26,
                    }}
                  >
                    {row.rank}
                  </span>
                  {row.movementType === "up" && (
                    <ArrowUp size={13} color="#22C55E" aria-label="Moved up" />
                  )}
                  {row.movementType === "down" && (
                    <ArrowDown size={13} color="#EF4444" aria-label="Moved down" />
                  )}
                  {row.movementType === "same" && (
                    <Minus size={13} color="rgba(255,255,255,0.45)" aria-label="Unchanged" />
                  )}
                  {row.movementType === "new" && (
                    <Star size={12} color="rgba(255,255,255,0.55)" aria-label="New entry" />
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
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
                    {row.avatarUrl ? (
                      <img
                        src={row.avatarUrl}
                        alt={row.name}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        loading="lazy"
                      />
                    ) : (
                      row.name.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        color: "#FFFFFF",
                        fontWeight: 700,
                        fontSize: 15,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {row.name}
                    </div>
                    <div
                      style={{
                        color: "rgba(255,255,255,0.55)",
                        fontSize: 12.5,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      @{row.handle}
                    </div>
                  </div>
                </div>

                <span
                  style={{
                    fontSize: 12.5,
                    color: "rgba(255,255,255,0.7)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {row.category}
                </span>

                <span
                  style={{
                    textAlign: "center",
                    fontSize: 13,
                    color: "rgba(255,255,255,0.65)",
                  }}
                >
                  {row.previousRank !== null ? (
                    row.previousRank
                  ) : (
                    <Star
                      size={12}
                      color="rgba(255,255,255,0.55)"
                      style={{ display: "inline" }}
                      aria-label="New entry"
                    />
                  )}
                </span>

                <a
                  href={row.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open @${row.handle} on Instagram`}
                  style={{
                    color: "rgba(255,255,255,0.55)",
                    display: "inline-flex",
                    justifyContent: "flex-end",
                  }}
                >
                  <ExternalLink size={15} />
                </a>
              </div>
            ))}
          </div>
        )}
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
