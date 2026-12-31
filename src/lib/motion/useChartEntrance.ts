"use client";

import type { RefObject } from "react";
import {
  ensureGsapRegistered,
  gsap,
  MOTION_EASE,
  prefersReducedMotion,
  ScrollTrigger,
  useGSAP,
} from "./gsap-client";

/**
 * Shared GSAP entrance & viewport-batched row choreography for all single-chart views
 * (ChartTablePage & OfficialChartList).
 */
export function useChartEntrance(
  containerRef: RefObject<HTMLElement | null>,
  editionKey: string
) {
  useGSAP(
    () => {
      ensureGsapRegistered();
      const root = containerRef.current;
      if (!root) return;

      if (prefersReducedMotion()) {
        gsap.set(
          root.querySelectorAll(
            ".tt-heading-white, .tt-heading-accent, .tt-date-wrapper, .tt-page-subtitle, .bc-spotify-view-switcher, .oc-chart-item, .oc-move-badge, .tt-new-star, .oc-artwork-small, .oc-artwork-large"
          ),
          { clearProps: "all" }
        );
        return;
      }

      // 1. Editorial Masthead Sequence
      const headerTl = gsap.timeline({
        defaults: { ease: MOTION_EASE.editorial },
      });

      const titleLines = root.querySelectorAll(
        ".tt-page-header .tt-heading-white, .tt-page-header .tt-heading-accent"
      );
      if (titleLines.length > 0) {
        headerTl.fromTo(
          titleLines,
          { y: 20, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.52,
            stagger: 0.07,
            clearProps: "transform,opacity",
          }
        );
      }

      const headerMeta = root.querySelectorAll(
        ".tt-page-header .tt-date-wrapper, .tt-page-header .tt-page-subtitle, .tt-page-header .bc-spotify-view-switcher"
      );
      if (headerMeta.length > 0) {
        headerTl.fromTo(
          headerMeta,
          { y: 12, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.44,
            stagger: 0.05,
            clearProps: "transform,opacity",
          },
          "-=0.34"
        );
      }

      // 2. #1 Crown Row Artwork Settle
      const no1Arts = root.querySelectorAll(
        ".oc-chart-item-no1 .oc-artwork-small, .oc-chart-item-no1 .oc-artwork-large"
      );
      if (no1Arts.length > 0) {
        gsap.fromTo(
          no1Arts,
          { scale: 1.07 },
          {
            scale: 1,
            duration: 0.65,
            ease: MOTION_EASE.editorial,
            clearProps: "transform",
          }
        );
      }

      // 3. Viewport-Batched Chart Rows + Directional Movement Micro-Motion
      const rows = Array.from(root.querySelectorAll<HTMLElement>(".oc-chart-item"));
      if (rows.length === 0) return;

      gsap.set(rows, { opacity: 0, y: 14 });

      const animateBatch = (batch: Element[]) => {
        gsap.to(batch, {
          opacity: 1,
          y: 0,
          duration: 0.36,
          stagger: 0.025,
          ease: MOTION_EASE.crisp,
          overwrite: "auto",
          clearProps: "transform,opacity",
        });

        const upBadges: Element[] = [];
        const downBadges: Element[] = [];
        const debutBadges: Element[] = [];

        batch.forEach((row) => {
          row.querySelectorAll(".oc-move-up").forEach((el) => upBadges.push(el));
          row.querySelectorAll(".oc-move-down").forEach((el) => downBadges.push(el));
          row
            .querySelectorAll(".oc-move-new, .oc-move-re, .tt-new-star")
            .forEach((el) => debutBadges.push(el));
        });

        if (upBadges.length > 0) {
          gsap.fromTo(
            upBadges,
            { y: 5, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.32,
              stagger: 0.02,
              ease: MOTION_EASE.crisp,
              clearProps: "transform,opacity",
            }
          );
        }

        if (downBadges.length > 0) {
          gsap.fromTo(
            downBadges,
            { y: -5, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.32,
              stagger: 0.02,
              ease: MOTION_EASE.crisp,
              clearProps: "transform,opacity",
            }
          );
        }

        if (debutBadges.length > 0) {
          gsap.fromTo(
            debutBadges,
            { scale: 0.85, opacity: 0 },
            {
              scale: 1,
              opacity: 1,
              duration: 0.34,
              stagger: 0.02,
              ease: "back.out(1.4)",
              clearProps: "transform,opacity",
            }
          );
        }
      };

      const triggers = ScrollTrigger.batch(rows, {
        start: "top 94%",
        interval: 0.06,
        batchMax: 8,
        once: true,
        onEnter: (batch) => animateBatch(batch),
      });

      return () => {
        triggers.forEach((t) => t.kill());
      };
    },
    { scope: containerRef, dependencies: [editionKey] }
  );
}
