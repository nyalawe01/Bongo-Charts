"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Flip } from "gsap/Flip";
import { useGSAP } from "@gsap/react";

let registered = false;

export function ensureGsapRegistered() {
  if (registered) return;
  if (typeof window !== "undefined") {
    gsap.registerPlugin(ScrollTrigger, Flip, useGSAP);
    ScrollTrigger.config({
      ignoreMobileResize: true,
    });
    registered = true;
  }
}

ensureGsapRegistered();

export const MOTION_EASE = {
  editorial: "power3.out",
  mask: "expo.out",
  morph: "power2.inOut",
  crisp: "power2.out",
} as const;

export const MOTION_DURATION = {
  micro: 0.24,
  state: 0.36,
  entrance: 0.56,
  hero: 0.78,
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

let refreshTimer: number | null = null;

export function scheduleScrollTriggerRefresh(delayMs = 120) {
  if (typeof window === "undefined") return;
  ensureGsapRegistered();
  if (refreshTimer != null) {
    window.clearTimeout(refreshTimer);
  }
  refreshTimer = window.setTimeout(() => {
    refreshTimer = null;
    ScrollTrigger.refresh();
  }, delayMs);
}

export { gsap, ScrollTrigger, Flip, useGSAP };
