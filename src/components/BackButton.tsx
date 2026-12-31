"use client";

import React from "react";
import Link from "next/link";

interface BackButtonProps {
  fallbackHref?: string;
  label?: string;
}

export function BackButton({
  fallbackHref = "/charts",
  label = "Back",
}: BackButtonProps) {
  return (
    <div className="tt-back-row">
      <Link
        href={fallbackHref}
        className="tt-back-btn"
        aria-label="Back to Official Charts"
        style={{ textDecoration: "none" }}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M19 12H5" />
          <path d="m12 19-7-7 7-7" />
        </svg>
        <span>{label}</span>
      </Link>
    </div>
  );
}
