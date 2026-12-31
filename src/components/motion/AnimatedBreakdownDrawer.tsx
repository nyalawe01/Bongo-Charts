"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ensureGsapRegistered,
  gsap,
  MOTION_EASE,
  prefersReducedMotion,
  scheduleScrollTriggerRefresh,
} from "@/lib/motion/gsap-client";

export function AnimatedBreakdownDrawer({
  isOpen,
  children,
}: {
  isOpen: boolean;
  children: React.ReactNode;
}) {
  const [prevOpen, setPrevOpen] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen);
    setIsClosing(!isOpen);
  }

  const rendered = isOpen || isClosing;

  useEffect(() => {
    if (!rendered) return;
    ensureGsapRegistered();
    const wrap = wrapRef.current;
    const inner = innerRef.current;

    if (!wrap || !inner) {
      if (!isOpen) {
        const raf = window.requestAnimationFrame(() => setIsClosing(false));
        return () => window.cancelAnimationFrame(raf);
      }
      return;
    }

    if (prefersReducedMotion()) {
      gsap.set(wrap, { clearProps: "all" });
      scheduleScrollTriggerRefresh(40);
      if (!isOpen) {
        const raf = window.requestAnimationFrame(() => setIsClosing(false));
        return () => window.cancelAnimationFrame(raf);
      }
      return;
    }

    gsap.killTweensOf(wrap);
    const chips = inner.querySelectorAll(".breakdown-chip");
    gsap.killTweensOf(chips);

    if (isOpen) {
      gsap.fromTo(
        wrap,
        { height: 0, opacity: 0, overflow: "hidden" },
        {
          height: "auto",
          opacity: 1,
          duration: 0.32,
          ease: MOTION_EASE.editorial,
          clearProps: "height,overflow",
          onComplete: () => scheduleScrollTriggerRefresh(40),
        }
      );

      if (chips.length > 0) {
        gsap.fromTo(
          chips,
          { y: 6, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.28,
            stagger: 0.03,
            delay: 0.05,
            ease: MOTION_EASE.crisp,
            clearProps: "transform,opacity",
          }
        );
      }
    } else {
      gsap.to(wrap, {
        height: 0,
        opacity: 0,
        overflow: "hidden",
        duration: 0.22,
        ease: "power2.inOut",
        onComplete: () => {
          setIsClosing(false);
          scheduleScrollTriggerRefresh(40);
        },
      });
    }
  }, [isOpen, rendered]);

  if (!rendered) return null;

  return (
    <div ref={wrapRef} className="oc-item-info-drawer">
      <div ref={innerRef} className="oc-item-info">
        {children}
      </div>
    </div>
  );
}
