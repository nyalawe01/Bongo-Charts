"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, Check } from "lucide-react";

type PeriodGranularity = "daily" | "weekly" | "monthly" | "lifetime";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function parseIsoDate(s: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]) - 1, day: Number(m[3]) };
}

function parseIsoMonth(s: string): { year: number; month: number } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(s);
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]) - 1 };
}

function formatTriggerLabel(
  value: string,
  period: PeriodGranularity,
  availableDates: string[],
  allowLatestOption: boolean
): string {
  if (allowLatestOption && (!value || value === "latest")) {
    return "Latest available";
  }
  const active = value || availableDates[0] || "";
  if (!active) return "No snapshots";

  if (period === "monthly") {
    const pm = parseIsoMonth(active);
    if (pm) return `${MONTH_SHORT[pm.month]} ${pm.year}`;
    return active;
  }

  const pd = parseIsoDate(active);
  if (!pd) return active;
  const formatted = `${MONTH_SHORT[pd.month]} ${pd.day}, ${pd.year}`;
  if (period === "weekly") return `Wk ${formatted}`;
  return formatted;
}

function toIsoDay(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function PeriodCalendarPicker({
  period,
  availableDates,
  value,
  onChange,
  allowLatestOption = false,
  latestLabel = "Latest available",
  align = "left",
}: {
  period: PeriodGranularity;
  availableDates: string[];
  value: string;
  onChange: (nextValue: string) => void;
  allowLatestOption?: boolean;
  latestLabel?: string;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const availableSet = useMemo(() => new Set(availableDates), [availableDates]);
  const effectiveValue =
    allowLatestOption && (!value || value === "latest")
      ? ""
      : value || availableDates[0] || "";

  const anchorDate = useMemo(() => {
    const refStr = effectiveValue || availableDates[0] || "";
    if (period === "monthly") {
      const pm = parseIsoMonth(refStr);
      if (pm) return { year: pm.year, month: pm.month };
    } else {
      const pd = parseIsoDate(refStr);
      if (pd) return { year: pd.year, month: pd.month };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [effectiveValue, availableDates, period]);

  const [viewYear, setViewYear] = useState(anchorDate.year);
  const [viewMonth, setViewMonth] = useState(anchorDate.month);

  useEffect(() => {
    if (open) {
      setViewYear(anchorDate.year);
      setViewMonth(anchorDate.month);
    }
  }, [open, anchorDate.year, anchorDate.month]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const label = formatTriggerLabel(value, period, availableDates, allowLatestOption);

  // Calendar grid (Monday-start)
  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstOfMonth.getDay() + 6) % 7; // 0 = Mon
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < startOffset; i++) cells.push({ day: null, iso: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, iso: toIsoDay(viewYear, viewMonth, d) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const select = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <div className="adm-cal-wrap" ref={rootRef}>
      <button
        type="button"
        className={`adm-cal-trigger ${open ? "is-open" : ""}`}
        onClick={() => setOpen((prev) => !prev)}
        disabled={availableDates.length === 0}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Calendar size={13} strokeWidth={1.75} aria-hidden="true" />
        <span>{label}</span>
      </button>

      {open ? (
        <div
          className={`adm-cal-popover ${align === "right" ? "align-right" : ""}`}
          role="dialog"
          aria-label="Select period"
        >
          {allowLatestOption ? (
            <button
              type="button"
              className={`adm-cal-quick-item ${!effectiveValue ? "active" : ""}`}
              onClick={() => select("")}
            >
              <span>{latestLabel}</span>
              {!effectiveValue ? <Check size={13} /> : null}
            </button>
          ) : null}

          {period === "monthly" ? (
            <>
              <div className="adm-cal-head">
                <button
                  type="button"
                  className="adm-cal-nav"
                  onClick={() => setViewYear((y) => y - 1)}
                  aria-label="Previous year"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="adm-cal-title">{viewYear}</span>
                <button
                  type="button"
                  className="adm-cal-nav"
                  onClick={() => setViewYear((y) => y + 1)}
                  aria-label="Next year"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
              <div className="adm-cal-months">
                {MONTH_SHORT.map((m, idx) => {
                  const iso = `${viewYear}-${String(idx + 1).padStart(2, "0")}`;
                  const available = availableSet.has(iso);
                  const active = effectiveValue === iso;
                  return (
                    <button
                      key={iso}
                      type="button"
                      disabled={!available}
                      className={`adm-cal-month-btn ${available ? "available" : ""} ${active ? "active" : ""}`}
                      onClick={() => select(iso)}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className="adm-cal-head">
                <button
                  type="button"
                  className="adm-cal-nav"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Previous month"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="adm-cal-title">
                  {MONTH_NAMES[viewMonth]} {viewYear}
                </span>
                <button
                  type="button"
                  className="adm-cal-nav"
                  onClick={() => shiftMonth(1)}
                  aria-label="Next month"
                >
                  <ChevronRight size={14} />
                </button>
              </div>

              <div className="adm-cal-weekdays">
                {WEEKDAYS.map((w) => (
                  <span key={w}>{w}</span>
                ))}
              </div>

              <div className="adm-cal-grid">
                {calendarCells.map((cell, i) => {
                  if (!cell.iso || cell.day === null) {
                    return <span key={`empty-${i}`} className="adm-cal-empty" />;
                  }
                  const available = availableSet.has(cell.iso);
                  const active = effectiveValue === cell.iso;
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      disabled={!available}
                      className={`adm-cal-day ${available ? "available" : ""} ${active ? "active" : ""}`}
                      onClick={() => select(cell.iso!)}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {availableDates.length > 0 ? (
            <div className="adm-cal-footer">
              <div className="adm-cal-footer-label">
                {period === "weekly"
                  ? "Available weeks"
                  : period === "monthly"
                  ? "Available months"
                  : "Available snapshots"}
              </div>
              <div className="adm-cal-chips">
                {availableDates.slice(0, 8).map((d, idx) => {
                  const active = effectiveValue === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      className={`adm-cal-chip ${active ? "active" : ""}`}
                      onClick={() => select(d)}
                    >
                      {d}
                      {idx === 0 && !allowLatestOption ? " · Latest" : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
