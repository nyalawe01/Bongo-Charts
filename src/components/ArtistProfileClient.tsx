"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Disc3,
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

function DspBrandIcon({ id }: { id: string }) {
  if (id === "spotify") {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.586 14.424a.622.622 0 0 1-.857.207c-2.348-1.435-5.304-1.76-8.785-.964a.623.623 0 0 1-.277-1.215c3.809-.87 7.076-.496 9.712 1.115a.623.623 0 0 1 .207.857zm1.224-2.723a.78.78 0 0 1-1.072.257c-2.687-1.652-6.785-2.131-9.965-1.166a.78.78 0 0 1-.973-.519.781.781 0 0 1 .519-.972c3.632-1.102 8.147-.568 11.234 1.328a.78.78 0 0 1 .257 1.072zm.105-2.835C14.692 8.95 9.375 8.775 6.297 9.71a.937.937 0 1 1-.543-1.794c3.532-1.072 9.404-.865 13.115 1.338a.937.937 0 0 1-.954 1.612z" />
      </svg>
    );
  }
  if (id === "youtube") {
    return (
      <svg width="24" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
      </svg>
    );
  }
  if (id === "apple") {
    return (
      <svg width="20" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.78-.96 2.84 1.04.08 2.09-.52 2.72-1.3z" />
      </svg>
    );
  }
  // Audiomack waveform mark
  return (
    <svg width="26" height="22" viewBox="0 0 32 24" fill="currentColor" aria-hidden="true">
      <rect x="2" y="11" width="2.4" height="5" rx="1.2" />
      <rect x="6.5" y="8" width="2.4" height="11" rx="1.2" />
      <rect x="11" y="4" width="2.4" height="16" rx="1.2" />
      <rect x="15.5" y="2" width="2.4" height="20" rx="1.2" />
      <rect x="20" y="6" width="2.4" height="14" rx="1.2" />
      <rect x="24.5" y="9" width="2.4" height="9" rx="1.2" />
      <rect x="29" y="12" width="2.4" height="4" rx="1.2" />
    </svg>
  );
}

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

      const chartingCarousel = root.querySelector(".ap-charting-carousel");
      const chartingCards = root.querySelectorAll(".ap-charting-card");
      if (chartingCarousel && chartingCards.length > 0) {
        gsap.fromTo(
          chartingCards,
          { y: 14, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.42,
            stagger: 0.04,
            ease: MOTION_EASE.editorial,
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: chartingCarousel,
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
            <h1 className="ap-hero-name">{profile.name}</h1>
            {profile.bio && <p className="ap-hero-bio">{profile.bio}</p>}
            {externalButtons.length > 0 && (
              <div className="ap-ext-links" aria-label="Streaming platform profiles">
                {externalButtons.map((btn) => (
                  <a
                    key={btn.key}
                    href={btn.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ap-ext-icon-link"
                    aria-label={btn.label}
                    title={btn.label}
                  >
                    <DspBrandIcon id={btn.key} />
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

      {/* Currently Charting This Week — Horizontal Scrollable Card Carousel */}
      {profile.chartingNow.length > 0 && (
        <section className="ap-section">
          <div className="ap-section-head">
            <h2>Currently Charting This Week</h2>
            <span className="ap-section-sub">
              {profile.chartingNow.length} active release{profile.chartingNow.length === 1 ? "" : "s"} across Tanzania charts
            </span>
          </div>

          <div
            className="ap-charting-carousel"
            role="region"
            aria-label="Currently charting releases"
          >
            {profile.chartingNow.map((item) => (
              <article
                key={`${item.entityType}-${item.canonicalId}`}
                className="ap-charting-card"
              >
                <div className="ap-cc-art-wrap">
                  {item.artworkUrl ? (
                    <img
                      src={item.artworkUrl}
                      alt={item.title}
                      className="ap-cc-art"
                      loading="lazy"
                    />
                  ) : (
                    <div className="ap-cc-art ap-cc-art-fb">
                      {getInitials(item.title)}
                    </div>
                  )}
                </div>

                <div className="ap-cc-body">
                  <h3 className="ap-cc-title">{item.title}</h3>
                  <div className="ap-cc-positions">
                    {item.flagshipRank != null && (
                      <Link
                        href={
                          item.entityType === "album"
                            ? "/charts/all-dsp/albums?period=weekly"
                            : "/charts/all-dsp/songs?period=weekly"
                        }
                        className="ap-cc-pos ap-cc-pos-flagship"
                      >
                        <span>Bongo Charts</span>
                        <strong>#{item.flagshipRank}</strong>
                      </Link>
                    )}
                    {item.dspRanks.map((d) => (
                      <Link key={d.dsp} href={d.href} className="ap-cc-pos">
                        <span>{d.label}</span>
                        <strong>#{d.rank}</strong>
                      </Link>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Career Milestones */}
      <section className="ap-section">
        <div className="ap-section-head">
          <h2>Career Milestones</h2>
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
      </section>
    </div>
  );
}
