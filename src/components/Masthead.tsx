"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface MastheadProps {
  pendingMatches?: number;
  isSyncing?: boolean;
  onSyncClick?: () => void;
}

export function Masthead({
  pendingMatches = 0,
  isSyncing = false,
  onSyncClick,
}: MastheadProps) {
  const pathname = usePathname();

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <div className="brand-lockup">
          <Link href="/" className="brand-mark" id="brand-home-link">
            Bongo Charts
          </Link>
          <span className="brand-sub">Official Tanzania Multi-DSP Record · Fri–Thu Tracking</span>
        </div>

        <nav className="masthead-nav" aria-label="Primary navigation">
          <Link
            href="/"
            id="nav-official-charts"
            className={`nav-link ${pathname === "/" ? "active" : ""}`}
          >
            Official Charts
          </Link>
          <Link
            href="/admin"
            id="nav-curator-studio"
            className={`nav-link ${pathname?.startsWith("/admin") ? "active" : ""}`}
          >
            Curator &amp; Match Queue
            {pendingMatches > 0 && (
              <span className="queue-count" title="Matches awaiting manual approval">
                {pendingMatches}
              </span>
            )}
          </Link>
          {onSyncClick && (
            <button
              type="button"
              id="btn-trigger-dsp-sync"
              className="btn btn-gold"
              disabled={isSyncing}
              onClick={onSyncClick}
            >
              {isSyncing ? "Syncing TZ DSPs..." : "Sync Live DSPs"}
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
