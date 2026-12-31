"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Disc3,
  ExternalLink,
  Music2,
  TrendingDown,
  TrendingUp,
  Minus,
  Trophy,
} from "lucide-react";
import type {
  ArtistPlatformCatalog,
  ArtistPlatformItem,
  ArtistPlatformTabId,
  ArtistProfileData,
} from "@/lib/artist-profiles";
import { AnimatedMetricValue } from "./motion/AnimatedMetricValue";
import {
  ensureGsapRegistered,
  gsap,
  MOTION_EASE,
  prefersReducedMotion,
  ScrollTrigger,
  useGSAP,
} from "@/lib/motion/gsap-client";

const PLATFORM_TABS: Array<{ id: ArtistPlatformTabId; label: string }> = [
  { id: "all_dsp", label: "All DSPs" },
  { id: "spotify", label: "Spotify" },
  { id: "youtube", label: "YouTube" },
  { id: "audiomack", label: "Audiomack" },
  { id: "apple_music", label: "Apple Music" },
  { id: "shazam", label: "Shazam" },
];

function formatCompact(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n) || n <= 0) return "—";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.round(n).toLocaleString("en-US");
}

function formatInteger(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

function formatExact(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n) || n <= 0) return "—";
  return Math.round(n).toLocaleString("en-US");
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function MovementPill({
  type,
  delta,
}: {
  type: string | null;
  delta: number | null;
}) {
  if (!type || type === "inaugural") {
    return <span className="ap-move ap-move-new">NEW</span>;
  }
  if (type === "new") return <span className="ap-move ap-move-new">NEW</span>;
  if (type === "re-entry") return <span className="ap-move ap-move-new">RE</span>;
  if (type === "up") {
    return (
      <span className="ap-move ap-move-up">
        <TrendingUp size={12} aria-hidden="true" /> +{delta ?? ""}
      </span>
    );
  }
  if (type === "down") {
    return (
      <span className="ap-move ap-move-down">
        <TrendingDown size={12} aria-hidden="true" /> {delta != null ? Math.abs(delta) : ""}
      </span>
    );
  }
  return (
    <span className="ap-move ap-move-same">
      <Minus size={12} aria-hidden="true" />
    </span>
  );
}

function CatalogList({
  items,
  metricKind,
  emptyLabel,
}: {
  items: ArtistPlatformItem[];
  metricKind: ArtistPlatformCatalog["metricKind"];
  emptyLabel: string;
}) {
  if (items.length === 0) {
    return <div className="ap-cat-empty">{emptyLabel}</div>;
  }

  const unitLabel =
    metricKind === "views"
      ? "views"
      : metricKind === "plays"
      ? "plays"
      : metricKind === "streams"
      ? "streams"
      : "";

  return (
    <ol className="ap-cat-list">
      {items.map((item, idx) => (
        <li key={item.id} className="ap-cat-row">
          <span className="ap-cat-rank">{idx + 1}</span>
          <div className="ap-cat-art">
            {item.artworkUrl ? (
              <img src={item.artworkUrl} alt={item.title} loading="lazy" />
            ) : (
              <div className="ap-cat-art-fb">{getInitials(item.title)}</div>
            )}
          </div>
          <div className="ap-cat-info">
            <div className="ap-cat-title-line">
              {item.sourceUrl ? (
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ap-cat-title"
                >
                  {item.title}
                </a>
              ) : (
                <span className="ap-cat-title">{item.title}</span>
              )}
              <span className={`ap-role-tag ${item.role === "Featured" ? "feat" : "lead"}`}>
                {item.role}
              </span>
            </div>
            <div className="ap-cat-artist">{item.artistCredit}</div>
          </div>
          <div className="ap-cat-metric">
            {metricKind !== "rank" && item.metricValue != null && item.metricValue > 0 ? (
              <>
                <span className="ap-cat-val" title={formatExact(item.metricValue)}>
                  {formatCompact(item.metricValue)}
                </span>
                <span className="ap-cat-unit">{unitLabel}</span>
              </>
            ) : (
              <>
                <span className="ap-cat-val">
                  {item.currentRank != null
                    ? `#${item.currentRank}`
                    : item.peakRank != null
                    ? `Pk #${item.peakRank}`
                    : "—"}
                </span>
                <span className="ap-cat-unit">
                  {item.currentRank != null
                    ? "current rank"
                    : item.peakRank != null
                    ? "peak rank"
                    : "tracked"}
                </span>
              </>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

function RankTrajectorySvg({
  points,
}: {
  points: ArtistProfileData["rankHistory"];
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<SVGPolylineElement>(null);

  const width = 620;
  const height = 160;
  const padX = 36;
  const padY = 22;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const maxRank = points.length >= 2 ? Math.max(10, ...points.map((p) => p.rank)) : 10;

  const coords = points.map((p, i) => {
    const x = padX + (i / Math.max(1, points.length - 1)) * innerW;
    const y = padY + ((p.rank - 1) / Math.max(1, maxRank - 1)) * innerH;
    return { x, y, ...p };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");

  let computedLength = 0;
  for (let i = 1; i < coords.length; i++) {
    computedLength += Math.hypot(
      coords[i].x - coords[i - 1].x,
      coords[i].y - coords[i - 1].y
    );
  }

  // C5. Self-Drawing SVG Weekly Rank Trajectory Graph
  useGSAP(
    () => {
      if (points.length < 2) return;
      ensureGsapRegistered();
      const wrap = wrapRef.current;
      const line = lineRef.current;
      if (!wrap || !line || prefersReducedMotion()) return;

      const totalLength =
        typeof line.getTotalLength === "function" && line.getTotalLength() > 0
          ? line.getTotalLength()
          : Math.max(1, Math.ceil(computedLength));

      const dots = wrap.querySelectorAll(".ap-traj-dot");
      const dates = wrap.querySelectorAll(".ap-svg-date");
      const grids = wrap.querySelectorAll(".ap-traj-grid");

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: wrap,
          start: "top 86%",
          once: true,
        },
      });

      if (grids.length > 0) {
        tl.fromTo(
          grids,
          { opacity: 0 },
          { opacity: 1, duration: 0.4, stagger: 0.06, ease: "power2.out" }
        );
      }

      tl.fromTo(
        line,
        { strokeDasharray: totalLength, strokeDashoffset: totalLength },
        {
          strokeDashoffset: 0,
          duration: 1.05,
          ease: "power2.inOut",
          clearProps: "strokeDasharray,strokeDashoffset",
        },
        "-=0.2"
      );

      if (dots.length > 0) {
        tl.fromTo(
          dots,
          { scale: 0, opacity: 0, transformOrigin: "50% 50%" },
          {
            scale: 1,
            opacity: 1,
            duration: 0.34,
            stagger: 0.9 / Math.max(1, dots.length),
            ease: "back.out(1.6)",
            clearProps: "transform,opacity",
          },
          "<0.05"
        );
      }

      if (dates.length > 0) {
        tl.fromTo(
          dates,
          { opacity: 0, y: 4 },
          {
            opacity: 1,
            y: 0,
            duration: 0.3,
            stagger: 0.85 / Math.max(1, dates.length),
            ease: "power2.out",
            clearProps: "transform,opacity",
          },
          "<"
        );
      }
    },
    { scope: wrapRef, dependencies: [polyline, points.length] }
  );

  if (points.length < 2) return null;

  return (
    <div ref={wrapRef} className="ap-chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="ap-rank-svg"
        role="img"
        aria-label="Weekly Bongo Top 25 Artists rank trajectory"
      >
        {[1, Math.round(maxRank / 2), maxRank].map((r) => {
          const y = padY + ((r - 1) / Math.max(1, maxRank - 1)) * innerH;
          return (
            <g key={r} className="ap-traj-grid">
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="rgba(255,255,255,0.1)"
                strokeDasharray="3 3"
              />
              <text x={padX - 8} y={y + 4} textAnchor="end" className="ap-svg-label">
                #{r}
              </text>
            </g>
          );
        })}
        <polyline
          ref={lineRef}
          fill="none"
          stroke="#f1920c"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={polyline}
        />
        {coords.map((c) => (
          <g key={c.week}>
            <circle
              cx={c.x}
              cy={c.y}
              r="4"
              fill="#f1920c"
              stroke="#000000"
              strokeWidth="1.5"
              className="ap-traj-dot"
            />
            <text x={c.x} y={height - 4} textAnchor="middle" className="ap-svg-date">
              {c.week.slice(5)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function ArtistProfileClient({
  profile,
}: {
  profile: ArtistProfileData;
}) {
  const [activeTab, setActiveTab] = useState<ArtistPlatformTabId>("all_dsp");
  const pageRef = useRef<HTMLDivElement>(null);
  const platformTabsRef = useRef<HTMLDivElement>(null);
  const platformPillRef = useRef<HTMLSpanElement>(null);
  const catalogGridRef = useRef<HTMLDivElement>(null);
  const hasMountedPlatformPill = useRef(false);
  const [platformPillReady, setPlatformPillReady] = useState(false);

  const catalog = profile.catalogs[activeTab];

  const externalButtons = [
    { key: "spotify", label: "Spotify", url: profile.externalLinks.spotify },
    { key: "youtube", label: "YouTube", url: profile.externalLinks.youtube },
    { key: "apple", label: "Apple Music", url: profile.externalLinks.appleMusic },
    { key: "audiomack", label: "Audiomack", url: profile.externalLinks.audiomack },
  ].filter((b): b is { key: string; label: string; url: string } => Boolean(b.url));

  const m = profile.metrics;

  // C2 & C3. Profile Hero Entrance + Scroll-Triggered KPI, Standings, Table & Milestones
  useGSAP(
    () => {
      ensureGsapRegistered();
      const root = pageRef.current;
      if (!root || prefersReducedMotion()) return;

      const heroTl = gsap.timeline({ defaults: { ease: MOTION_EASE.editorial } });
      const avatar = root.querySelector(".ap-hero-avatar");
      const copyItems = root.querySelectorAll(
        ".ap-hero-eyebrow, .ap-hero-name, .ap-genre-row, .ap-hero-bio, .ap-ext-links"
      );
      const standingCard = root.querySelector(".ap-hero-standing");

      if (avatar) {
        heroTl.fromTo(
          avatar,
          { scale: 1.07, opacity: 0 },
          { scale: 1, opacity: 1, duration: 0.62, clearProps: "transform,opacity" }
        );
      }
      if (copyItems.length > 0) {
        heroTl.fromTo(
          copyItems,
          { y: 16, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.5,
            stagger: 0.055,
            clearProps: "transform,opacity",
          },
          "-=0.46"
        );
      }
      if (standingCard) {
        heroTl.fromTo(
          standingCard,
          { y: 18, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.54, clearProps: "transform,opacity" },
          "-=0.42"
        );
      }

      const kpiStrip = root.querySelector(".ap-kpi-strip");
      const kpiCards = root.querySelectorAll(".ap-kpi-card");
      if (kpiStrip && kpiCards.length > 0) {
        gsap.fromTo(
          kpiCards,
          { y: 16, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.48,
            stagger: 0.05,
            ease: MOTION_EASE.editorial,
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: kpiStrip,
              start: "top 90%",
              once: true,
            },
          }
        );
      }

      const standingCards = Array.from(
        root.querySelectorAll<HTMLElement>(".ap-standing-card")
      );
      let standingTriggers: ScrollTrigger[] = [];
      if (standingCards.length > 0) {
        gsap.set(standingCards, { opacity: 0, y: 16 });
        standingTriggers = ScrollTrigger.batch(standingCards, {
          start: "top 90%",
          interval: 0.06,
          batchMax: 6,
          once: true,
          onEnter: (batch) => {
            gsap.to(batch, {
              opacity: 1,
              y: 0,
              duration: 0.45,
              stagger: 0.04,
              ease: MOTION_EASE.editorial,
              clearProps: "transform,opacity",
            });
          },
        });
      }

      const chartingTable = root.querySelector(".ap-table-wrap");
      const chartingRows = root.querySelectorAll(".ap-table tbody tr");
      if (chartingTable && chartingRows.length > 0) {
        gsap.fromTo(
          chartingRows,
          { y: 12, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.38,
            stagger: 0.03,
            ease: MOTION_EASE.crisp,
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: chartingTable,
              start: "top 88%",
              once: true,
            },
          }
        );
      }

      const msGrid = root.querySelector(".ap-milestones-grid");
      const msCards = root.querySelectorAll(".ap-ms-card");
      if (msGrid && msCards.length > 0) {
        gsap.fromTo(
          msCards,
          { y: 16, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.46,
            stagger: 0.05,
            ease: MOTION_EASE.editorial,
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: msGrid,
              start: "top 90%",
              once: true,
            },
          }
        );
      }

      return () => {
        standingTriggers.forEach((t) => t.kill());
      };
    },
    { scope: pageRef }
  );

  // C4. Sliding Platform Catalog Tab Pill & Top 5 Songs/Albums Row Stagger
  useGSAP(
    () => {
      ensureGsapRegistered();
      const tabsEl = platformTabsRef.current;
      const pillEl = platformPillRef.current;
      const gridEl = catalogGridRef.current;

      const syncPill = (animate: boolean) => {
        if (!tabsEl || !pillEl) return;
        const activeBtn = tabsEl.querySelector<HTMLElement>(".ap-platform-tab.active");
        if (!activeBtn) return;

        const targetX = activeBtn.offsetLeft;
        const targetY = activeBtn.offsetTop;
        const targetW = activeBtn.offsetWidth;
        const targetH = activeBtn.offsetHeight;

        setPlatformPillReady(true);

        if (!animate || !hasMountedPlatformPill.current || prefersReducedMotion()) {
          gsap.set(pillEl, {
            x: targetX,
            y: targetY,
            width: targetW,
            height: targetH,
            opacity: 1,
          });
          hasMountedPlatformPill.current = true;
        } else {
          gsap.to(pillEl, {
            x: targetX,
            y: targetY,
            width: targetW,
            height: targetH,
            opacity: 1,
            duration: 0.3,
            ease: MOTION_EASE.editorial,
            overwrite: "auto",
          });
        }
      };

      syncPill(true);

      if (gridEl && !prefersReducedMotion()) {
        const rows = gridEl.querySelectorAll(".ap-cat-row, .ap-cat-empty");
        if (rows.length > 0) {
          gsap.fromTo(
            rows,
            { y: 10, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.34,
              stagger: 0.035,
              ease: MOTION_EASE.crisp,
              overwrite: "auto",
              clearProps: "transform,opacity",
            }
          );
        }
      }

      if (!tabsEl) return;
      const ro = new ResizeObserver(() => syncPill(false));
      ro.observe(tabsEl);
      return () => ro.disconnect();
    },
    { scope: pageRef, dependencies: [activeTab] }
  );

  return (
    <div ref={pageRef} className="ap-page">
      <div className="ap-back-row">
        <Link href="/artists" className="ap-back-link">
          <ArrowLeft size={15} aria-hidden="true" /> All Tanzanian Artists
        </Link>
        {profile.latestWeeklyEdition && (
          <span className="ap-edition-tag">Week ending {profile.latestWeeklyEdition}</span>
        )}
      </div>

      {/* Hero Header */}
      <section className="ap-hero">
        <div className="ap-hero-left">
          <div className="ap-hero-avatar">
            {profile.artworkUrl ? (
              <img src={profile.artworkUrl} alt={profile.name} />
            ) : (
              <div className="ap-hero-avatar-fb">{getInitials(profile.name)}</div>
            )}
          </div>
          <div className="ap-hero-copy">
            <div className="ap-hero-eyebrow">
              <span className="ap-country-pill">TZ · TANZANIA</span>
              {profile.verifiedByAdmin && (
                <span className="ap-verified-pill">
                  <CheckCircle2 size={13} aria-hidden="true" /> Verified Artist
                </span>
              )}
            </div>
            <h1 className="ap-hero-name">{profile.name}</h1>
            <div className="ap-genre-row">
              {(profile.genres.length > 0 ? profile.genres : [profile.primaryGenre]).map((g) => (
                <span key={g} className="ap-genre-chip">
                  {g}
                </span>
              ))}
            </div>
            {profile.bio && <p className="ap-hero-bio">{profile.bio}</p>}
            {externalButtons.length > 0 && (
              <div className="ap-ext-links">
                {externalButtons.map((btn) => (
                  <a
                    key={btn.key}
                    href={btn.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary ap-ext-btn"
                  >
                    {btn.label} <ExternalLink size={12} aria-hidden="true" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="ap-hero-standing">
          <span className="ap-hs-eyebrow">Flagship Trending Position</span>
          {profile.flagshipStanding?.rank != null ? (
            <>
              <div className="ap-hs-rank-row">
                <span className="ap-hs-rank">#{profile.flagshipStanding.rank}</span>
                <MovementPill
                  type={profile.flagshipStanding.movementType}
                  delta={profile.flagshipStanding.movementDelta}
                />
              </div>
              <Link href="/charts/all-dsp/artists?period=weekly" className="ap-hs-chart-link">
                Bongo Top 25 Artists <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <div className="ap-hs-meta">
                <div>
                  <span className="ap-hs-mlbl">Peak</span>
                  <span className="ap-hs-mval">#{profile.flagshipStanding.peakRank}</span>
                </div>
                <div>
                  <span className="ap-hs-mlbl">Weeks</span>
                  <span className="ap-hs-mval">{profile.flagshipStanding.weeksOnChart}</span>
                </div>
                <div>
                  <span className="ap-hs-mlbl">Active</span>
                  <span className="ap-hs-mval">{m.activeChartingCount} Songs</span>
                </div>
              </div>
            </>
          ) : (
            <div className="ap-hs-unranked">
              <span className="ap-hs-unranked-val">Unranked</span>
              <p>Not currently inside the Bongo Top 25 Artists weekly edition.</p>
              <Link href="/charts/all-dsp/artists?period=weekly" className="ap-hs-chart-link">
                View Bongo Top 25 Artists <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Cross-DSP KPI Strip */}
      <section className="ap-kpi-strip" aria-label="Cross-DSP metrics">
        <div className="ap-kpi-card ap-kpi-featured">
          <span className="ap-kpi-lbl">Combined Tracked Reach</span>
          <AnimatedMetricValue
            value={m.combinedTrackedReach}
            format={formatCompact}
            className="ap-kpi-val"
            title={formatExact(m.combinedTrackedReach)}
          />
          <span className="ap-kpi-sub">YouTube + Spotify + Audiomack</span>
        </div>

        <div className="ap-kpi-card">
          <span className="ap-kpi-lbl">YouTube Channel Views</span>
          <AnimatedMetricValue
            value={m.youtubeTotalViews}
            format={formatCompact}
            className="ap-kpi-val"
            title={formatExact(m.youtubeTotalViews)}
          />
          <span className="ap-kpi-sub">
            {m.youtubeDailyViews != null ? `+${formatCompact(m.youtubeDailyViews)} daily` : ""}
            {m.youtubeDailyViews != null && m.youtubeSubscribers != null ? " · " : ""}
            {m.youtubeSubscribers != null ? `${formatCompact(m.youtubeSubscribers)} subs` : m.youtubeDailyViews == null ? "Lifetime views" : ""}
          </span>
        </div>

        <div className="ap-kpi-card">
          <span className="ap-kpi-lbl">Spotify Monthly Listeners</span>
          <AnimatedMetricValue
            value={m.spotifyMonthlyListeners}
            format={formatCompact}
            className="ap-kpi-val"
            title={formatExact(m.spotifyMonthlyListeners)}
          />
          <span className="ap-kpi-sub">
            {m.spotifyLifetimeStreams != null
              ? `${formatCompact(m.spotifyLifetimeStreams)} lifetime streams`
              : m.spotifyTzRank != null
              ? `#${m.spotifyTzRank} Popular in TZ`
              : "Direct Spotify profile"}
          </span>
        </div>

        <div className="ap-kpi-card">
          <span className="ap-kpi-lbl">Audiomack Plays</span>
          <AnimatedMetricValue
            value={m.audiomackOverallPlays}
            format={formatCompact}
            className="ap-kpi-val"
            title={formatExact(m.audiomackOverallPlays)}
          />
          <span className="ap-kpi-sub">
            {m.audiomackAlbumPlays != null && m.audiomackAlbumPlays > 0
              ? `${formatCompact(m.audiomackAlbumPlays)} album plays`
              : m.audiomackTzRank != null
              ? `#${m.audiomackTzRank} on Audiomack TZ`
              : "Solo + lead + featured"}
          </span>
        </div>

        <div className="ap-kpi-card">
          <span className="ap-kpi-lbl">Tracked Catalog</span>
          <span className="ap-kpi-val" style={{ fontVariantNumeric: "tabular-nums" }}>
            {m.trackedSongsCount} / {m.trackedAlbumsCount}
          </span>
          <span className="ap-kpi-sub">
            <Music2 size={11} aria-hidden="true" /> Songs · <Disc3 size={11} aria-hidden="true" /> Albums
          </span>
        </div>
      </section>

      {/* Platform Chart Standings Matrix */}
      <section className="ap-section">
        <div className="ap-section-head">
          <h2>Platform Chart Standings</h2>
          <span className="ap-section-sub">Current weekly rankings across all monitored DSPs</span>
        </div>
        <div className="ap-standings-grid">
          {profile.standings.map((s) => (
            <Link key={s.chartSlug} href={s.href} className="ap-standing-card">
              <div className="ap-sc-top">
                <span className="ap-sc-label">{s.label}</span>
                <span className="ap-sc-period">{s.periodLabel}</span>
              </div>
              <div className="ap-sc-main">
                <span className={`ap-sc-rank ${s.rank != null ? "active" : ""}`}>
                  {s.rank != null ? `#${s.rank}` : "—"}
                </span>
                {s.rank != null && <MovementPill type={s.movementType} delta={s.movementDelta} />}
              </div>
              <div className="ap-sc-foot">
                {s.rank != null ? (
                  <>
                    <span>Pk #{s.peakRank}</span>
                    <span>·</span>
                    <span>{s.weeksOnChart} wks</span>
                  </>
                ) : s.metricValue != null && s.metricValue > 0 ? (
                  <span>
                    {formatCompact(s.metricValue)} {s.metricLabel?.toLowerCase()}
                  </span>
                ) : (
                  <span>Not in current edition</span>
                )}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Interactive Platform Catalog Explorer: Top 5 Songs & Top 5 Albums */}
      <section className="ap-section">
        <div className="ap-section-head">
          <h2>Top Songs &amp; Albums by Platform</h2>
          <span className="ap-section-sub">
            Top 5 most streamed / highest-ranked releases on each DSP
          </span>
        </div>

        <div
          ref={platformTabsRef}
          className={`ap-platform-tabs${platformPillReady ? " has-gsap-pill" : ""}`}
          role="tablist"
          aria-label="Select DSP platform"
        >
          <span ref={platformPillRef} className="bc-tab-pill" aria-hidden="true" />
          {PLATFORM_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`ap-platform-tab ${activeTab === tab.id ? "active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {catalog.note && <p className="ap-platform-note">{catalog.note}</p>}

        <div
          ref={catalogGridRef}
          className={`ap-catalog-grid ${catalog.supportsAlbums ? "" : "single"}`}
        >
          <div className="ap-catalog-panel">
            <div className="ap-cat-panel-head">
              <h3>Top 5 Songs · {catalog.label}</h3>
              <span className="ap-cat-badge">{catalog.songs.length}</span>
            </div>
            <CatalogList
              items={catalog.songs}
              metricKind={catalog.metricKind}
              emptyLabel={`No verified ${catalog.label} song data recorded for ${profile.name} yet.`}
            />
          </div>

          {catalog.supportsAlbums && (
            <div className="ap-catalog-panel">
              <div className="ap-cat-panel-head">
                <h3>Top 5 Albums / EPs · {catalog.label}</h3>
                <span className="ap-cat-badge">{catalog.albums.length}</span>
              </div>
              <CatalogList
                items={catalog.albums}
                metricKind={catalog.metricKind}
                emptyLabel={`No verified ${catalog.label} album data recorded for ${profile.name} yet.`}
              />
            </div>
          )}
        </div>
      </section>

      {/* Currently Charting This Week */}
      {profile.chartingNow.length > 0 && (
        <section className="ap-section">
          <div className="ap-section-head">
            <h2>Currently Charting This Week</h2>
            <span className="ap-section-sub">
              {profile.chartingNow.length} active release{profile.chartingNow.length === 1 ? "" : "s"} across Tanzania charts
            </span>
          </div>

          <div className="ap-table-wrap">
            <table className="ap-table">
              <thead>
                <tr>
                  <th>Flagship</th>
                  <th>Release</th>
                  <th>Role</th>
                  <th>DSP Positions</th>
                  <th>Peak</th>
                  <th>WoC</th>
                </tr>
              </thead>
              <tbody>
                {profile.chartingNow.map((item) => (
                  <tr key={`${item.entityType}-${item.canonicalId}`}>
                    <td className="ap-td-rank">
                      {item.flagshipRank != null ? (
                        <div className="ap-td-rank-box">
                          <span className="ap-td-rnum">#{item.flagshipRank}</span>
                          <MovementPill type={item.movementType} delta={item.movementDelta} />
                        </div>
                      ) : (
                        <span className="ap-muted">—</span>
                      )}
                    </td>
                    <td>
                      <div className="ap-td-entry">
                        {item.artworkUrl ? (
                          <img src={item.artworkUrl} alt={item.title} className="ap-td-art" loading="lazy" />
                        ) : (
                          <div className="ap-td-art ap-td-art-fb">{getInitials(item.title)}</div>
                        )}
                        <div>
                          <div className="ap-td-title">
                            {item.title}
                            <span className="ap-type-tag">{item.entityType}</span>
                          </div>
                          <div className="ap-td-artist">{item.artistCredit}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`ap-role-tag ${item.role === "Featured" ? "feat" : "lead"}`}>
                        {item.role}
                      </span>
                    </td>
                    <td>
                      <div className="ap-dsp-chips">
                        {item.dspRanks.map((d) => (
                          <Link key={d.dsp} href={d.href} className="ap-dsp-chip">
                            {d.label} <strong>#{d.rank}</strong>
                          </Link>
                        ))}
                      </div>
                    </td>
                    <td className="ap-td-num">#{item.peakRank}</td>
                    <td className="ap-td-num">{item.weeksOnChart}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Career Milestones & Weekly Trajectory */}
      <section className="ap-section">
        <div className="ap-section-head">
          <h2>Career Milestones &amp; Chart Trajectory</h2>
          <span className="ap-section-sub">Historical performance on Bongo Charts flagship editions</span>
        </div>

        <div className="ap-milestones-grid">
          <div className="ap-ms-card">
            <Trophy size={16} className="ap-ms-icon" aria-hidden="true" />
            <AnimatedMetricValue
              value={profile.milestones.careerNo1Count}
              format={formatInteger}
              fallback="0"
              className="ap-ms-val"
            />
            <span className="ap-ms-lbl">Flagship #1s</span>
          </div>
          <div className="ap-ms-card">
            <AnimatedMetricValue
              value={profile.milestones.careerTop10Count}
              format={formatInteger}
              fallback="0"
              className="ap-ms-val"
            />
            <span className="ap-ms-lbl">Top 10 Entries</span>
          </div>
          <div className="ap-ms-card">
            <AnimatedMetricValue
              value={profile.milestones.careerChartedSongsCount}
              format={formatInteger}
              fallback="0"
              className="ap-ms-val"
            />
            <span className="ap-ms-lbl">Charted Songs</span>
          </div>
          <div className="ap-ms-card">
            <AnimatedMetricValue
              value={profile.milestones.careerChartedAlbumsCount}
              format={formatInteger}
              fallback="0"
              className="ap-ms-val"
            />
            <span className="ap-ms-lbl">Charted Albums</span>
          </div>
          <div className="ap-ms-card">
            <span className="ap-ms-val" style={{ fontVariantNumeric: "tabular-nums" }}>
              {profile.milestones.bestFlagshipArtistPeak != null
                ? `#${profile.milestones.bestFlagshipArtistPeak}`
                : "—"}
            </span>
            <span className="ap-ms-lbl">Best Artist Peak</span>
          </div>
        </div>

        {profile.rankHistory.length >= 2 && (
          <div className="ap-trajectory-card">
            <h3>Weekly Bongo Top 25 Artists Rank History</h3>
            <RankTrajectorySvg points={profile.rankHistory} />
          </div>
        )}
      </section>
    </div>
  );
}
