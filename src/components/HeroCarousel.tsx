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

export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = slides.length;

  useEffect(() => {
    if (count <= 1 || paused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, 6000);
    return () => clearInterval(timer);
  }, [count, paused]);

  if (count === 0) return null;

  const slide = slides[activeIndex % count];

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + count) % count);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % count);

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
            style={{ background: "#FFFFFF", color: "#0756C9" }}
          >
            {slide.ctaLabel}
          </Link>
        </div>
      </div>

      <div className="hero-carousel-art-wrap">
        {slide.artworkUrl ? (
          <img
            src={slide.artworkUrl}
            alt={slide.itemTitle}
            className="hero-carousel-art"
          />
        ) : (
          <img
            src="/images/tanzania-music-hero.jpg"
            alt={slide.itemTitle}
            className="hero-carousel-art"
          />
        )}
      </div>

      {count > 1 && (
        <div className="hero-carousel-controls">
          <div className="hero-carousel-dots" role="tablist" aria-label="Choose slide">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={idx === activeIndex}
                aria-label={`Slide ${idx + 1}: ${s.bannerTitle}`}
                className={`hero-carousel-dot ${idx === activeIndex ? "active" : ""}`}
                onClick={() => setActiveIndex(idx)}
              />
            ))}
          </div>

          <div className="hero-carousel-arrows">
            <button
              type="button"
              className="hero-carousel-arrow"
              aria-label="Previous highlight"
              onClick={goPrev}
            >
              ‹
            </button>
            <span className="hero-carousel-counter">
              {activeIndex + 1} / {count}
            </span>
            <button
              type="button"
              className="hero-carousel-arrow"
              aria-label="Next highlight"
              onClick={goNext}
            >
              ›
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
