"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  motion,
  useAnimationFrame,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
} from "framer-motion";

export interface VeloMarqueeItem {
  label: string;
  href: string;
}

interface VeloMarqueeProps {
  items: VeloMarqueeItem[];
  baseVelocity?: number;
  ariaLabel?: string;
}

function wrapPercent(min: number, max: number, v: number): number {
  const range = max - min;
  return ((((v - min) % range) + range) % range) + min;
}

export function VeloMarquee({
  items,
  baseVelocity = -3.2,
  ariaLabel = "Bongo Charts quick links",
}: VeloMarqueeProps) {
  const baseX = useMotionValue(0);
  const { scrollY } = useScroll();
  const scrollVelocity = useVelocity(scrollY);
  const smoothVelocity = useSpring(scrollVelocity, {
    damping: 50,
    stiffness: 380,
  });

  const velocityFactor = useTransform(smoothVelocity, [0, 1200], [0, 4.5], {
    clamp: false,
  });

  const skewX = useTransform(smoothVelocity, [-1800, 0, 1800], [-6, 0, 6]);
  const x = useTransform(baseX, (v) => `${wrapPercent(-50, 0, v)}%`);

  const directionFactor = useRef<number>(1);
  const [paused, setPaused] = useState(false);

  useAnimationFrame((_, delta) => {
    if (paused) return;
    const clampedDelta = Math.min(delta, 50);
    let moveBy = directionFactor.current * baseVelocity * (clampedDelta / 1000);

    const vf = velocityFactor.get();
    if (vf < 0) {
      directionFactor.current = -1;
    } else if (vf > 0) {
      directionFactor.current = 1;
    }

    moveBy += directionFactor.current * moveBy * Math.min(Math.abs(vf), 4.5);
    baseX.set(baseX.get() + moveBy);
  });

  return (
    <div
      className="velo-marquee"
      aria-label={ariaLabel}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <motion.div className="velo-marquee-track" style={{ x, skewX }}>
        {[0, 1, 2, 3].map((copy) => (
          <div key={copy} className="velo-marquee-group" aria-hidden={copy > 0 ? true : undefined}>
            {items.map((item) => (
              <React.Fragment key={`${copy}-${item.href}-${item.label}`}>
                <Link
                  href={item.href}
                  className="velo-marquee-link"
                  tabIndex={copy > 0 ? -1 : undefined}
                >
                  {item.label}
                </Link>
                <span className="velo-marquee-sep" aria-hidden="true">
                  ★
                </span>
              </React.Fragment>
            ))}
          </div>
        ))}
      </motion.div>
    </div>
  );
}
