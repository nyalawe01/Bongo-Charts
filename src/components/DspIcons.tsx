import React from "react";

export function DspLogo({
  slug,
  size = 18,
}: {
  slug: string;
  size?: number;
}) {
  const s = slug.toLowerCase().replace(/-/g, "_");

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

  if (s === "apple_music") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M9 17.5V6.6L19 4.5V15.5"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="square"
        />
        <circle cx="6.5" cy="17.5" r="2.6" fill="currentColor" />
        <circle cx="16.5" cy="15.5" r="2.6" fill="currentColor" />
      </svg>
    );
  }

  if (s === "youtube" || s.startsWith("youtube_")) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect
          x="2"
          y="5"
          width="20"
          height="14"
          rx="3"
          stroke="currentColor"
          strokeWidth="2"
        />
        <polygon points="10,8.5 16,12 10,15.5" fill="currentColor" />
      </svg>
    );
  }

  if (s === "shazam") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M9.5 14.5L7.8 12.8C6.3 11.3 6.3 8.9 7.8 7.4C9.3 5.9 11.7 5.9 13.2 7.4L15 9.2"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M14.5 9.5L16.2 11.2C17.7 12.7 17.7 15.1 16.2 16.6C14.7 18.1 12.3 18.1 10.8 16.6L9 14.8"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (s === "spotify") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.9" />
        <path
          d="M7.2 9.5C10.5 8.5 14.2 8.8 17 10.3"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M7.9 12.6C10.6 11.8 13.6 12.1 16 13.3"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M8.6 15.6C10.8 15 13.1 15.2 15 16.1"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="12" cy="12" r="3" fill="currentColor" />
    </svg>
  );
}
