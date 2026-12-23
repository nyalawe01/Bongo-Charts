"use client";

import React, { useState } from "react";
import type { SharePayload } from "@/lib/sharing/achievement-engine";
import { ShareModal } from "./ShareModal";

interface ShareButtonProps {
  payload: SharePayload;
  variant?: "icon" | "toolbar" | "pill";
  label?: string;
}

export function ShareButton({
  payload,
  variant = "icon",
  label = "Share",
}: ShareButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className={`bc-share-trigger bc-share-trigger-${variant}`}
        aria-label={variant === "icon" ? `Share ${payload.title}` : label}
        title={`Share ${payload.title}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
          <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
        </svg>
        {variant !== "icon" && <span>{label}</span>}
      </button>

      {open && <ShareModal payload={payload} onClose={() => setOpen(false)} />}
    </>
  );
}
