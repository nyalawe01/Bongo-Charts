"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ensureGsapRegistered,
  gsap,
  MOTION_EASE,
  prefersReducedMotion,
  useGSAP,
} from "@/lib/motion/gsap-client";

export type AnimatedBannerProps = {
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  href?: string;
  imageSrc?: string;
  videoSrc?: string;
  posterSrc?: string;
  /** Countdown target. Renders a DD:HH:MM:SS timer that ticks down to it. */
  deadline?: Date | number | string;
  /** Solid color faded from the text side of the banner. */
  overlayColor?: string;
  className?: string;
};

type TimeParts = { days: number; hours: number; minutes: number; seconds: number };

function getTimeParts(target: number): TimeParts {
  const diff = Math.max(0, target - Date.now());
  const totalSeconds = Math.floor(diff / 1000);
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

function pad(value: number) {
  return value.toString().padStart(2, "0");
}

function getNextFridayEatTimestamp(): number {
  const now = new Date();
  const eatOffsetMs = 3 * 60 * 60 * 1000;
  const eatNow = new Date(now.getTime() + eatOffsetMs);
  const day = eatNow.getUTCDay(); // 0=Sun..5=Fri..6=Sat
  let daysUntilFriday = (5 - day + 7) % 7;
  if (daysUntilFriday === 0) daysUntilFriday = 7;
  const nextFriEat = new Date(
    Date.UTC(
      eatNow.getUTCFullYear(),
      eatNow.getUTCMonth(),
      eatNow.getUTCDate() + daysUntilFriday,
      0,
      0,
      0
    ) - eatOffsetMs
  );
  return nextFriEat.getTime();
}

const emptySubscribe = () => () => {};

function Countdown({ target }: { target: number }) {
  const [parts, setParts] = useState<TimeParts>(() => getTimeParts(target));
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setParts(getTimeParts(target));
    });
    const timer = window.setInterval(() => {
      setParts(getTimeParts(target));
    }, 1000);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(timer);
    };
  }, [target]);

  const segments = mounted
    ? [parts.days, parts.hours, parts.minutes, parts.seconds]
    : [0, 0, 0, 0];

  return (
    <div aria-hidden="true" className="ab-countdown">
      {segments.map((segment, index) => {
        const formatted = pad(segment);
        return (
          <span className="ab-countdown-seg" key={index}>
            <span
              key={mounted ? `${index}-${formatted}` : index}
              className={`ab-countdown-box${mounted ? " is-ticking" : ""}`}
            >
              {formatted}
            </span>
            {index < segments.length - 1 ? (
              <span className="ab-countdown-sep">:</span>
            ) : null}
          </span>
        );
      })}
    </div>
  );
}

export function AnimatedBanner({
  title,
  subtitle,
  ctaLabel = "Explore",
  href = "#",
  imageSrc,
  videoSrc,
  posterSrc,
  deadline,
  overlayColor = "#000000",
  className = "",
}: AnimatedBannerProps) {
  const bannerRef = useRef<HTMLAnchorElement>(null);
  const fgArtRef = useRef<HTMLImageElement>(null);

  const target =
    deadline === undefined
      ? getNextFridayEatTimestamp()
      : new Date(deadline).getTime();

  useGSAP(
    () => {
      ensureGsapRegistered();
      const banner = bannerRef.current;
      if (!banner || prefersReducedMotion()) return;

      gsap.fromTo(
        banner,
        { y: 20, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.6,
          ease: MOTION_EASE.editorial,
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: banner,
            start: "top 88%",
            once: true,
          },
        }
      );

      const mm = gsap.matchMedia();
      mm.add("(min-width: 768px) and (prefers-reduced-motion: no-preference)", () => {
        if (!fgArtRef.current) return;
        gsap.fromTo(
          fgArtRef.current,
          { yPercent: -6, scale: 1.06 },
          {
            yPercent: 6,
            scale: 1.06,
            ease: "none",
            scrollTrigger: {
              trigger: banner,
              start: "top bottom",
              end: "bottom top",
              scrub: 0.5,
            },
          }
        );
      });

      return () => mm.revert();
    },
    { scope: bannerRef }
  );

  return (
    <a
      ref={bannerRef}
      className={`ab-banner ${className}`.trim()}
      href={href}
      style={{ ["--banner-overlay" as string]: overlayColor }}
    >
      {imageSrc ? (
        <>
          <img
            src={imageSrc}
            alt=""
            aria-hidden="true"
            className="ab-video"
            style={{
              filter: "blur(24px) brightness(0.45)",
              transform: "scale(1.12)",
            }}
          />
          <img
            ref={fgArtRef}
            src={imageSrc}
            alt=""
            aria-hidden="true"
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              height: "100%",
              width: "auto",
              maxWidth: "55%",
              objectFit: "contain",
              objectPosition: "right center",
              pointerEvents: "none",
            }}
          />
        </>
      ) : videoSrc ? (
        <video
          aria-hidden="true"
          autoPlay
          className="ab-video"
          loop
          muted
          playsInline
          poster={posterSrc}
          src={videoSrc}
        />
      ) : null}

      {/* gradient overlay: solid on the text side, transparent over the video */}
      <div aria-hidden="true" className="ab-overlay" />

      {/* interaction depth: strengthen the text side on hover/focus */}
      <div aria-hidden="true" className="ab-overlay-hover" />

      {/* content layer */}
      <div className="ab-content">
        <div className="ab-text">
          <h3 className="ab-title">{title}</h3>
          {subtitle ? <p className="ab-subtitle">{subtitle}</p> : null}
          <span className="ab-cta">
            {ctaLabel}
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              viewBox="0 0 24 24"
            >
              <path
                d="M5 12h14M13 6l6 6-6 6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </div>
        <Countdown target={target} />
      </div>
    </a>
  );
}

export default AnimatedBanner;
