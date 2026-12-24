import React from "react";

const PNG_LOGOS: Record<string, { src: string; alt: string }> = {
  apple_music: { src: "/images/dsp/apple-music.png", alt: "Apple Music" },
  youtube: { src: "/images/dsp/youtube.png", alt: "YouTube" },
  shazam: { src: "/images/dsp/shazam.png", alt: "Shazam" },
  spotify: { src: "/images/dsp/spotify.png", alt: "Spotify" },
};

export function DspLogo({
  slug,
  size = 18,
  onDark = false,
}: {
  slug: string;
  size?: number;
  onDark?: boolean;
}) {
  const s = slug.toLowerCase().replace(/-/g, "_");
  const normalized = s.startsWith("youtube_") ? "youtube" : s;

  if (PNG_LOGOS[normalized]) {
    const { src, alt } = PNG_LOGOS[normalized];
    const resolvedSrc =
      onDark && normalized === "youtube" ? "/images/dsp/youtube-white.png" : src;
    return (
      <img
        src={resolvedSrc}
        alt={alt}
        width={size}
        height={size}
        style={{
          width: size,
          height: size,
          objectFit: "contain",
          display: "inline-block",
          flexShrink: 0,
        }}
      />
    );
  }

  if (s === "all_dsp" || s === "all") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="2" y="12" width="4" height="9" fill="currentColor" />
        <rect x="8" y="7" width="4" height="14" fill="currentColor" />
        <rect x="14" y="3" width="4" height="18" fill="currentColor" />
        <rect x="20" y="9" width="2" height="12" fill="currentColor" />
      </svg>
    );
  }

  if (s === "boomplay") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill={onDark ? "#00D1B2" : "#00B89C"} />
        <path d="M9.5 7.5V16.5L16.5 12L9.5 7.5Z" fill="#000000" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
      <path d="M9.5 9L15.5 12L9.5 15V9Z" fill="currentColor" />
    </svg>
  );
}
