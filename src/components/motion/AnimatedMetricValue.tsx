"use client";

import React, { useRef } from "react";
import {
  ensureGsapRegistered,
  gsap,
  MOTION_EASE,
  prefersReducedMotion,
  useGSAP,
} from "@/lib/motion/gsap-client";

export function AnimatedMetricValue({
  value,
  format,
  fallback = "—",
  className,
  title,
}: {
  value: number | null | undefined;
  format: (n: number) => string;
  fallback?: string;
  className?: string;
  title?: string;
}) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const isValid = value != null && Number.isFinite(value) && value > 0;
  const finalText = isValid ? format(value) : fallback;

  useGSAP(
    () => {
      ensureGsapRegistered();
      const el = spanRef.current;
      if (!el || !isValid || value == null) return;
      if (prefersReducedMotion()) {
        el.textContent = finalText;
        return;
      }

      const startValue = value >= 1000 ? value * 0.35 : 0;
      const proxy = { current: startValue };

      gsap.to(proxy, {
        current: value,
        duration: 0.92,
        ease: MOTION_EASE.editorial,
        scrollTrigger: {
          trigger: el,
          start: "top 90%",
          once: true,
        },
        onUpdate: () => {
          if (spanRef.current) {
            spanRef.current.textContent = format(
              value < 100 ? Math.round(proxy.current) : proxy.current
            );
          }
        },
        onComplete: () => {
          if (spanRef.current) {
            spanRef.current.textContent = finalText;
          }
        },
      });
    },
    { dependencies: [value, finalText] }
  );

  return (
    <span
      ref={spanRef}
      className={className}
      title={title}
      style={{ fontVariantNumeric: "tabular-nums" }}
    >
      {finalText}
    </span>
  );
}
