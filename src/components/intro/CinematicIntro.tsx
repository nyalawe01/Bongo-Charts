"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import type { IntroChartEntry } from "./IntroScene";
import { useFeaturedMusic } from "../music/FeaturedMusicProvider";

const IntroScene = dynamic(() => import("./IntroScene"), {
  ssr: false,
  loading: () => (
    <div className="ci-loading-screen">
      <img src="/images/bongo-charts-logo-white.png" alt="Bongo Charts" className="ci-logo" />
      <span className="ci-scene-label">LOADING STUDIO…</span>
    </div>
  ),
});

const SESSION_KEY = "bc_cinematic_intro_seen_v1";

export function CinematicIntro({
  chartTitle,
  entries,
}: {
  chartTitle: string;
  entries: IntroChartEntry[];
}) {
  const [visible, setVisible] = useState(false);
  const music = useFeaturedMusic();

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const alreadySeen = sessionStorage.getItem(SESSION_KEY) === "1";
    if (!prefersReduced && !alreadySeen && entries.length > 0) {
      setVisible(true);
    }

    const handleReplay = () => {
      sessionStorage.removeItem(SESSION_KEY);
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      setVisible(true);
    };
    window.addEventListener("bongo:replay-intro", handleReplay);
    return () => window.removeEventListener("bongo:replay-intro", handleReplay);
  }, [entries.length]);

  const finishIntro = useCallback(() => {
    sessionStorage.setItem(SESSION_KEY, "1");
    setVisible(false);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  if (!visible) return null;

  return (
    <IntroScene
      chartTitle={chartTitle}
      entries={entries}
      onComplete={finishIntro}
      onSkip={finishIntro}
      onEnableSound={() => void music?.enableAndPlay()}
      soundEnabled={Boolean(music?.soundEnabled && music?.audio.isPlaying)}
      hasPreview={Boolean(music?.track?.previewUrl)}
    />
  );
}
