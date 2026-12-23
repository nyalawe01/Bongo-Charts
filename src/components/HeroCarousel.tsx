"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { DspLogo } from "./DspIcons";

export interface HeroSlide {
  id: string;
  bannerTitle: string;
  itemTitle: string;
  itemSubtitle: string;
  statLine: string;
  artworkUrl: string | null;
  href: string;
  ctaLabel: string;
  dspSlug?: string;
}

const FALLBACK_ART = "/images/tanzania-music-hero.jpg";

export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = slides.length;

  useEffect(() => {
    if (count <= 1 || paused) return;
    const timer = setInterval(() => {
      setStep((prev) => prev + 1);
    }, 5000);
    return () => clearInterval(timer);
  }, [count, paused]);

  if (count === 0) return null;

  const activeIndex = ((step % count) + count) % count;
  const slide = slides[activeIndex];

  // Map slides onto the 4 faces of the 3D cube so the active face and its neighbors always show the right artwork
  const activeFace = ((step % 4) + 4) % 4;
  const faceSlides: HeroSlide[] = [0, 1, 2, 3].map((faceIdx) => {
    let delta = faceIdx - activeFace;
    if (delta > 2) delta -= 4;
    if (delta < -1) delta += 4;
    const slideIdx = (((activeIndex + delta) % count) + count) % count;
    return slides[slideIdx];
  });

  return (
    <section
      className="hero-banner hero-carousel"
      aria-roledescription="carousel"
      aria-label="Tanzania Music Charts Highlights"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="hero-carousel-content">
        <div className="hero-carousel-kicker">
          {slide.dspSlug && <DspLogo slug={slide.dspSlug} size={18} onDark />}
          <span>{slide.bannerTitle}</span>
        </div>

        <h1 className="hero-carousel-title">{slide.itemTitle}</h1>

        {slide.itemSubtitle && (
          <p className="hero-carousel-subtitle">{slide.itemSubtitle}</p>
        )}

        <p className="hero-carousel-stat">{slide.statLine}</p>

        <div className="hero-actions">
          <Link
            href={slide.href}
            className="btn-primary"
            style={{ background: "#f1920c", color: "#000000" }}
          >
            {slide.ctaLabel}
          </Link>
        </div>
      </div>

      {/* 3D Turning Cube Artwork */}
      <div className="hero-cube-scene">
        <div
          className="hero-cube"
          style={{ transform: `rotateY(${-step * 90}deg)` }}
        >
          {faceSlides.map((faceSlide, idx) => (
            <div key={idx} className={`hero-cube-face hero-cube-face-${idx}`}>
              <img
                src={faceSlide.artworkUrl || FALLBACK_ART}
                alt={faceSlide.itemTitle}
                className="hero-carousel-art"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
