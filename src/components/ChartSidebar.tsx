"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AdSlot } from "./AdSlot";
import {
  ensureGsapRegistered,
  gsap,
  MOTION_EASE,
  prefersReducedMotion,
  useGSAP,
} from "@/lib/motion/gsap-client";

export type ChartUpdateCadence = "daily" | "weekly" | "all-time";

const ARCHIVE_CHART_OPTIONS = [
  { label: "Bongo Top 50 Songs (Weekly)", href: "/charts/all-dsp/songs?period=weekly&scope=tanzanian" },
  { label: "Bongo Top 50 Albums (Weekly)", href: "/charts/all-dsp/albums?period=weekly&scope=tanzanian" },
  { label: "Bongo Top 25 Artists (Weekly)", href: "/charts/all-dsp/artists?period=weekly&scope=tanzanian" },
  { label: "Apple Music Top 50 Songs", href: "/charts/dsp/apple-music/songs?period=weekly&scope=tanzanian" },
  { label: "YouTube Top Songs", href: "/charts/youtube/songs" },
  { label: "YouTube Top Music Videos", href: "/charts/youtube/videos-weekly" },
  { label: "Spotify Top 50 Songs", href: "/charts/dsp/spotify/songs?period=weekly&scope=tanzanian" },
  { label: "Audiomack Top Songs", href: "/charts/dsp/audiomack/songs?period=daily&scope=tanzanian" },
  { label: "Audiomack Top Albums", href: "/charts/dsp/audiomack/albums?period=daily&scope=tanzanian" },
  { label: "All-Time Most Streamed Songs", href: "/charts/all-time/all-dsp/songs" },
];

function getNextUpdateTimestamp(cadence: ChartUpdateCadence, nowMs: number): number {
  // East Africa Time (Tanzania) is UTC+3 (no DST)
  const EAT_OFFSET_MS = 3 * 60 * 60 * 1000;
  const eatNow = new Date(nowMs + EAT_OFFSET_MS);

  if (cadence === "weekly") {
    // Next Friday 00:00 EAT
    const day = eatNow.getUTCDay(); // 0=Sun ... 5=Fri, 6=Sat
    let daysUntilFriday = (5 - day + 7) % 7;
    if (daysUntilFriday === 0) daysUntilFriday = 7;
    const nextFriEat = Date.UTC(
      eatNow.getUTCFullYear(),
      eatNow.getUTCMonth(),
      eatNow.getUTCDate() + daysUntilFriday,
      0,
      0,
      0
    );
    return nextFriEat - EAT_OFFSET_MS;
  }

  // Daily & All-Time: Next 00:00 EAT
  const nextDayEat = Date.UTC(
    eatNow.getUTCFullYear(),
    eatNow.getUTCMonth(),
    eatNow.getUTCDate() + 1,
    0,
    0,
    0
  );
  return nextDayEat - EAT_OFFSET_MS;
}

function splitCountdown(diffMs: number) {
  const totalSec = Math.max(0, Math.floor(diffMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds };
}

export function ChartSidebar({
  defaultDate,
  cadence = "weekly",
}: {
  defaultDate?: string;
  cadence?: ChartUpdateCadence;
}) {
  const router = useRouter();
  const sidebarRef = useRef<HTMLElement>(null);
  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(defaultDate || todayIso);
  const [selectedChart, setSelectedChart] = useState(ARCHIVE_CHART_OPTIONS[0].href);
  const [remaining, setRemaining] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
  } | null>(null);

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const target = getNextUpdateTimestamp(cadence, now);
      setRemaining(splitCountdown(target - now));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [cadence]);

  useGSAP(
    () => {
      ensureGsapRegistered();
      const root = sidebarRef.current;
      if (!root || prefersReducedMotion()) return;
      const panels = root.querySelectorAll(
        ".oc-sidebar-archive, .oc-sidebar-timer, .oc-sidebar-follow"
      );
      if (panels.length > 0) {
        gsap.fromTo(
          panels,
          { y: 16, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.48,
            stagger: 0.08,
            delay: 0.14,
            ease: MOTION_EASE.editorial,
            clearProps: "transform,opacity",
          }
        );
      }
    },
    { scope: sidebarRef }
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(selectedChart);
  };

  const pad = (n: number) => String(n).padStart(2, "0");
  const cadenceLabel =
    cadence === "weekly"
      ? "Weekly Chart · Updates Every Friday"
      : cadence === "daily"
      ? "Daily Chart · Updates Every 24 Hours"
      : "All-Time Chart · Updates Daily";

  return (
    <aside ref={sidebarRef} className="oc-sidebar-col" aria-label="Chart tools and links">
      {/* 1. Access the Archive */}
      <div className="oc-sidebar-archive">
        <h3 className="oc-sidebar-heading">Access the archive</h3>
        <form className="oc-archive-form" onSubmit={handleSubmit}>
          <input
            aria-label="Chart date"
            type="date"
            className="oc-archive-input"
            value={selectedDate}
            max={todayIso}
            onChange={(e) => setSelectedDate(e.target.value)}
            required
          />
          <select
            aria-label="Select chart"
            className="oc-archive-select"
            value={selectedChart}
            onChange={(e) => setSelectedChart(e.target.value)}
          >
            {ARCHIVE_CHART_OPTIONS.map((opt) => (
              <option key={opt.href} value={opt.href}>
                {opt.label}
              </option>
            ))}
          </select>
          <button type="submit" className="oc-archive-btn">
            View chart
          </button>
        </form>
      </div>

      {/* 2. Sidebar Ad Slot 1 */}
      <div className="oc-sidebar-ad" aria-label="Advertisement">
        <AdSlot slotId="3307600166" format="rectangle" />
      </div>

      {/* 3. Next Chart Update Countdown Timer (above Follow us) */}
      <div className="oc-sidebar-timer" aria-live="polite">
        <h3 className="oc-sidebar-heading">Next Update</h3>
        <p className="oc-timer-subtitle">{cadenceLabel}</p>
        <div className="oc-timer-grid">
          {cadence === "weekly" && (
            <div className="oc-timer-box">
              <span className="oc-timer-val">{remaining ? pad(remaining.days) : "--"}</span>
              <span className="oc-timer-lbl">Days</span>
            </div>
          )}
          <div className="oc-timer-box">
            <span className="oc-timer-val">{remaining ? pad(remaining.hours) : "--"}</span>
            <span className="oc-timer-lbl">Hrs</span>
          </div>
          <div className="oc-timer-box">
            <span className="oc-timer-val">{remaining ? pad(remaining.minutes) : "--"}</span>
            <span className="oc-timer-lbl">Min</span>
          </div>
          <div className="oc-timer-box">
            <span className="oc-timer-val">{remaining ? pad(remaining.seconds) : "--"}</span>
            <span className="oc-timer-lbl">Sec</span>
          </div>
        </div>
      </div>

      {/* 4. Follow Us */}
      <div className="oc-sidebar-follow">
        <h3 className="oc-sidebar-heading">Follow us</h3>
        <ol className="oc-follow-icons">
          <li>
            <a href="https://www.tiktok.com" target="_blank" rel="noopener noreferrer" aria-label="TikTok">
              <svg width="22" height="24" viewBox="0 0 25 27" fill="currentColor" aria-hidden="true">
                <path d="M24.452 11.0725C22.0928 11.078 19.7915 10.3538 17.8732 9.00211V18.4292C17.8725 20.1752 17.3303 21.8794 16.3192 23.3139C15.308 24.7484 13.876 25.8448 12.2147 26.4566C10.5534 27.0684 8.74188 27.1663 7.02248 26.7374C5.30307 26.3084 3.75769 25.3729 2.59297 24.0561C1.42826 22.7392 0.699729 21.1037 0.504795 19.3683C0.309861 17.6329 0.657816 15.8803 1.50213 14.3447C2.34645 12.8092 3.64689 11.564 5.22955 10.7757C6.81222 9.98732 8.60168 9.69336 10.3587 9.93311V14.6746C9.55466 14.4257 8.69131 14.4332 7.89191 14.696C7.0925 14.9589 6.39791 15.4637 5.90734 16.1383C5.41676 16.8129 5.15529 17.6228 5.16025 18.4525C5.16522 19.2821 5.43637 20.0889 5.93498 20.7578C6.4336 21.4267 7.13417 21.9234 7.93667 22.177C8.73917 22.4305 9.60254 22.428 10.4035 22.1698C11.2045 21.9115 11.902 21.4108 12.3966 20.739C12.8912 20.0672 13.1575 19.2588 13.1575 18.4292V0.000183105H17.8732C17.8699 0.392173 17.9032 0.783628 17.9728 1.1696C18.1367 2.03122 18.4774 2.85089 18.9741 3.57845C19.4708 4.30601 20.1131 4.92618 20.8617 5.40102C21.9267 6.09418 23.1753 6.46363 24.452 6.46336V11.0725Z" />
              </svg>
            </a>
          </li>
          <li>
            <a href="https://www.instagram.com" target="_blank" rel="noopener noreferrer" aria-label="Instagram">
              <svg width="24" height="24" viewBox="0 0 28 27" fill="currentColor" aria-hidden="true">
                <path d="M14.1871 6.57772C10.3554 6.57772 7.26466 9.66843 7.26466 13.5002C7.26466 17.3319 10.3554 20.4226 14.1871 20.4226C18.0189 20.4226 21.1096 17.3319 21.1096 13.5002C21.1096 9.66843 18.0189 6.57772 14.1871 6.57772ZM14.1871 18.0007C11.7109 18.0007 9.68661 15.9824 9.68661 13.5002C9.68661 11.018 11.7049 8.99968 14.1871 8.99968C16.6693 8.99968 18.6876 11.018 18.6876 13.5002C18.6876 15.9824 16.6633 18.0007 14.1871 18.0007ZM23.0074 6.29456C23.0074 7.19225 22.2844 7.9092 21.3927 7.9092C20.4951 7.9092 19.7781 7.18623 19.7781 6.29456C19.7781 5.40289 20.5011 4.67992 21.3927 4.67992C22.2844 4.67992 23.0074 5.40289 23.0074 6.29456ZM27.5922 7.9333C27.4898 5.77041 26.9958 3.85453 25.4113 2.27604C23.8328 0.69755 21.9169 0.203519 19.754 0.0950732C17.5248 -0.0314469 10.8434 -0.0314469 8.61421 0.0950732C6.45734 0.197494 4.54146 0.691525 2.95695 2.27001C1.37243 3.8485 0.884427 5.76438 0.775981 7.92727C0.649461 10.1564 0.649461 16.8379 0.775981 19.0671C0.878402 21.23 1.37243 23.1458 2.95695 24.7243C4.54146 26.3028 6.45131 26.7968 8.61421 26.9053C10.8434 27.0318 17.5248 27.0318 19.754 26.9053C21.9169 26.8029 23.8328 26.3088 25.4113 24.7243C26.9897 23.1458 27.4838 21.23 27.5922 19.0671C27.7187 16.8379 27.7187 10.1625 27.5922 7.9333ZM24.7124 21.4589C24.2425 22.6398 23.3327 23.5495 22.1458 24.0255C20.3685 24.7304 16.1512 24.5677 14.1871 24.5677C12.223 24.5677 7.99968 24.7243 6.2284 24.0255C5.04754 23.5555 4.1378 22.6458 3.66185 21.4589C2.95695 19.6816 3.11962 15.4643 3.11962 13.5002C3.11962 11.5361 2.96297 7.31275 3.66185 5.54146C4.13178 4.36061 5.04152 3.45087 6.2284 2.97491C8.0057 2.27001 12.223 2.43268 14.1871 2.43268C16.1512 2.43268 20.3746 2.27604 22.1458 2.97491C23.3267 3.44484 24.2364 4.35458 24.7124 5.54146C25.4173 7.31877 25.2546 11.5361 25.2546 13.5002C25.2546 15.4643 25.4173 19.6876 24.7124 21.4589Z" />
              </svg>
            </a>
          </li>
          <li>
            <a href="https://x.com" target="_blank" rel="noopener noreferrer" aria-label="X">
              <svg width="26" height="22" viewBox="0 0 34 27" fill="currentColor" aria-hidden="true">
                <path d="M30.264 6.72906C30.2851 7.02436 30.2851 7.31973 30.2851 7.61502C30.2851 16.622 23.4297 27.0002 10.8999 27.0002C7.03977 27.0002 3.45386 25.8822 0.437439 23.9416C0.985897 24.0049 1.51319 24.026 2.08275 24.026C5.26785 24.026 8.19993 22.9502 10.5413 21.1151C7.54603 21.0518 5.03586 19.09 4.171 16.39C4.59291 16.4533 5.01476 16.4955 5.45777 16.4955C6.06947 16.4955 6.68123 16.4111 7.25073 16.2635C4.12886 15.6306 1.78738 12.8885 1.78738 9.57673V9.49239C2.69438 9.99864 3.74916 10.315 4.86704 10.3572C3.03188 9.13372 1.82959 7.04546 1.82959 4.68295C1.82959 3.41735 2.16703 2.25719 2.75769 1.24468C6.11161 5.37906 11.153 8.07901 16.8061 8.37437C16.7007 7.86812 16.6374 7.34083 16.6374 6.81347C16.6374 3.05874 19.6749 0.000183105 23.4506 0.000183105C25.4124 0.000183105 27.1842 0.822837 28.4288 2.15174C29.9686 1.85645 31.4451 1.28689 32.753 0.506437C32.2467 2.0885 31.1709 3.41741 29.7577 4.2611C31.1288 4.11352 32.4577 3.73375 33.6811 3.20646C32.7531 4.5564 31.5929 5.7587 30.264 6.72906Z" />
              </svg>
            </a>
          </li>
          <li>
            <a href="https://www.facebook.com" target="_blank" rel="noopener noreferrer" aria-label="Facebook">
              <svg width="14" height="24" viewBox="0 0 16 27" fill="currentColor" aria-hidden="true">
                <path d="M14.2003 15.1877L14.9502 10.3013H10.2616V7.1304C10.2616 5.79358 10.9165 4.49052 13.0164 4.49052H15.148V0.3303C15.148 0.3303 13.2137 0.000183105 11.3643 0.000183105C7.50305 0.000183105 4.97918 2.34053 4.97918 6.57721V10.3013H0.687134V15.1877H4.97918V27.0002H10.2616V15.1877H14.2003Z" />
              </svg>
            </a>
          </li>
          <li>
            <a href="https://www.youtube.com" target="_blank" rel="noopener noreferrer" aria-label="YouTube">
              <svg width="30" height="22" viewBox="0 0 39 27" fill="currentColor" aria-hidden="true">
                <path d="M37.7456 4.22477C37.304 2.56188 36.0028 1.25224 34.3506 0.807792C31.356 0.000183105 19.348 0.000183105 19.348 0.000183105C19.348 0.000183105 7.34 0.000183105 4.34532 0.807792C2.69319 1.25231 1.39199 2.56188 0.950355 4.22477C0.147949 7.23885 0.147949 13.5275 0.147949 13.5275C0.147949 13.5275 0.147949 19.8161 0.950355 22.8302C1.39199 24.493 2.69319 25.7481 4.34532 26.1926C7.34 27.0002 19.348 27.0002 19.348 27.0002C19.348 27.0002 31.3559 27.0002 34.3506 26.1926C36.0028 25.7481 37.304 24.493 37.7456 22.8302C38.548 19.8161 38.548 13.5275 38.548 13.5275C38.548 13.5275 38.548 7.23885 37.7456 4.22477ZM15.4207 19.2371V7.81788L25.457 13.5276L15.4207 19.2371Z" />
              </svg>
            </a>
          </li>
        </ol>
      </div>

      {/* 5. Sidebar Ad Slot 2 */}
      <div className="oc-sidebar-ad" aria-label="Advertisement">
        <AdSlot slotId="3307600166" format="rectangle" />
      </div>

      {/* 6. Sidebar Ad Slot 3 */}
      <div className="oc-sidebar-ad" aria-label="Advertisement">
        <AdSlot slotId="3307600166" format="rectangle" />
      </div>
    </aside>
  );
}
