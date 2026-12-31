"use client";

import React, { useRef } from "react";
import {
  ensureGsapRegistered,
  gsap,
  MOTION_EASE,
  prefersReducedMotion,
  useGSAP,
} from "@/lib/motion/gsap-client";

export function EditorialReveal({
  children,
  className,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      ensureGsapRegistered();
      const root = rootRef.current;
      if (!root) return;

      const targets = root.querySelectorAll("[data-editorial-item]");
      const items = targets.length > 0 ? targets : root.children;
      if (!items || items.length === 0) return;

      if (prefersReducedMotion()) {
        gsap.set(items, { clearProps: "all" });
        return;
      }

      gsap.fromTo(
        items,
        { y: 16, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.52,
          stagger: 0.06,
          ease: MOTION_EASE.editorial,
          clearProps: "transform,opacity",
        }
      );
    },
    { scope: rootRef }
  );

  return (
    <div ref={rootRef} className={className} style={style}>
      {children}
    </div>
  );
}
