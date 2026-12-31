"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  ensureGsapRegistered,
  gsap,
  MOTION_EASE,
  prefersReducedMotion,
  useGSAP,
} from "@/lib/motion/gsap-client";

export interface ChartTopper {
  title: string;
  subtitle: string;
  imageUrl: string | null;
}

export interface ChartDirectoryCard {
  title: string;
  description: string;
  href: string;
  topper: ChartTopper | null;
  variant: "dark" | "elevated" | "amber";
}

export interface ChartDirectoryTab {
  id: string;
  label: string;
  cards: ChartDirectoryCard[];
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

export function ChartsDirectoryClient({ tabs }: { tabs: ChartDirectoryTab[] }) {
  const [activeTabId, setActiveTabId] = useState<string>(tabs[0]?.id ?? "official-bongo-charts");
  const containerRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const hasMountedPill = useRef(false);
  const [pillReady, setPillReady] = useState(false);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("tab")?.trim().toLowerCase();
    if (!requested) return;
    const aliases: Record<string, string> = {
      flagship: "official-bongo-charts",
      "official-bongo-charts": "official-bongo-charts",
      "all-dsp": "official-bongo-charts",
      youtube: "youtube",
      "apple-music": "apple-music",
      apple_music: "apple-music",
      spotify: "spotify",
      audiomack: "audiomack",
      shazam: "shazam",
      boomplay: "boomplay",
      "all-time": "all-time",
      all_time: "all-time",
    };
    const resolved = aliases[requested] || requested;
    if (tabs.some((t) => t.id === resolved)) {
      const raf = window.requestAnimationFrame(() => {
        setActiveTabId(resolved);
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [tabs]);

  const handleSelectTab = (id: string) => {
    setActiveTabId(id);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", id);
      window.history.replaceState({}, "", url.toString());
    }
  };

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  // Heading initial entrance
  useGSAP(
    () => {
      ensureGsapRegistered();
      const root = containerRef.current;
      if (!root || prefersReducedMotion()) return;
      const heading = root.querySelector(".tt-charts-heading");
      if (heading) {
        gsap.fromTo(
          heading,
          { y: 18, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.52,
            ease: MOTION_EASE.editorial,
            clearProps: "transform,opacity",
          }
        );
      }
    },
    { scope: containerRef }
  );

  // B1. Sliding active tab pill + staggered card deck reveal on tab switch
  useGSAP(
    () => {
      ensureGsapRegistered();
      const tabsEl = tabsRef.current;
      const pillEl = pillRef.current;
      const deckEl = deckRef.current;

      const syncPill = (animate: boolean) => {
        if (!tabsEl || !pillEl) return;
        const activeBtn = tabsEl.querySelector<HTMLElement>(".chart_tab.active");
        if (!activeBtn) return;

        const targetX = activeBtn.offsetLeft;
        const targetY = activeBtn.offsetTop;
        const targetW = activeBtn.offsetWidth;
        const targetH = activeBtn.offsetHeight;

        setPillReady(true);

        if (!animate || !hasMountedPill.current || prefersReducedMotion()) {
          gsap.set(pillEl, {
            x: targetX,
            y: targetY,
            width: targetW,
            height: targetH,
            opacity: 1,
          });
          hasMountedPill.current = true;
        } else {
          gsap.to(pillEl, {
            x: targetX,
            y: targetY,
            width: targetW,
            height: targetH,
            opacity: 1,
            duration: 0.34,
            ease: MOTION_EASE.editorial,
            overwrite: "auto",
          });
        }
      };

      syncPill(true);

      if (deckEl && !prefersReducedMotion()) {
        const cards = deckEl.querySelectorAll(".tt-chart-card");
        const topperImgs = deckEl.querySelectorAll(".tt-chart-topper-img img");

        if (cards.length > 0) {
          gsap.fromTo(
            cards,
            { y: 18, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.44,
              stagger: 0.05,
              ease: MOTION_EASE.editorial,
              overwrite: "auto",
              clearProps: "transform,opacity",
            }
          );
        }

        if (topperImgs.length > 0) {
          gsap.fromTo(
            topperImgs,
            { scale: 1.06 },
            {
              scale: 1,
              duration: 0.56,
              stagger: 0.05,
              ease: MOTION_EASE.editorial,
              overwrite: "auto",
              clearProps: "transform",
            }
          );
        }
      }

      if (!tabsEl) return;
      const ro = new ResizeObserver(() => syncPill(false));
      ro.observe(tabsEl);
      return () => ro.disconnect();
    },
    { scope: containerRef, dependencies: [activeTab?.id] }
  );

  return (
    <div ref={containerRef} className="tt-charts-container">
      <h1 className="tt-charts-heading">Official Charts</h1>

      <div
        ref={tabsRef}
        className={`chart_tabs${pillReady ? " has-gsap-pill" : ""}`}
        role="tablist"
        aria-label="Chart categories"
      >
        <span ref={pillRef} className="bc-tab-pill" aria-hidden="true" />
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab?.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`chart_tab ${isActive ? "active" : ""}`}
              onClick={() => handleSelectTab(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div ref={deckRef} className="tt-chart-categories" role="tabpanel">
        {(activeTab?.cards ?? []).map((card) => (
          <div
            key={card.href}
            className={`tt-chart-card tt-chart-card--${card.variant}`}
          >
            <Link href={card.href} className="tt-chart-card-link">
              <div className="tt-chart-topper">
                <div className="tt-chart-topper-img">
                  {card.topper?.imageUrl ? (
                    <img
                      src={card.topper.imageUrl}
                      alt={card.topper.title}
                      loading="lazy"
                    />
                  ) : (
                    <div className="tt-chart-topper-fallback">#1</div>
                  )}
                </div>
                <div className="tt-chart-topper-details">
                  <p className="tt-topper-title">
                    {card.topper?.title || "Current #1"}
                  </p>
                  <p className="tt-topper-sub">
                    {card.topper?.subtitle || "Bongo Charts"}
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
    </div>
  );
}
