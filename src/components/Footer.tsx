import React from "react";
import Link from "next/link";
import type { DspIntegrationRecord } from "@/lib/dsp-registry";

export function Footer({ enabledDsps }: { enabledDsps: DspIntegrationRecord[] }) {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div>
          <div className="brand-identity" style={{ marginBottom: 12 }}>
            <span className="brand-emblem">BC</span>
            <span>
              <span className="brand-wordmark" style={{ fontSize: "1.55rem" }}>
                Bongo Charts
              </span>
              <span className="brand-tag">Tanzania Music Publication</span>
            </span>
          </div>
          <p style={{ fontSize: "0.86rem", lineHeight: 1.55, color: "#9EB4D4", maxWidth: 340 }}>
            Independent music-industry chart publication documenting the songs, albums, EPs, and
            recording artists shaping Tanzania&apos;s streaming and discovery landscape.
          </p>
        </div>

        <div>
          <p className="footer-col-title">All-DSP Flagship Charts</p>
          <ul className="footer-links">
            <li>
              <Link href="/charts/all-dsp/songs">All-DSP Top 100 Songs</Link>
            </li>
            <li>
              <Link href="/charts/all-dsp/albums">All-DSP Top 50 Albums / EPs</Link>
            </li>
            <li>
              <Link href="/charts/all-dsp/artists">All-DSP Top 50 Artists</Link>
            </li>
          </ul>
        </div>

        <div>
          <p className="footer-col-title">Verified Individual DSPs</p>
          <ul className="footer-links">
            {enabledDsps.map((dsp) => (
              <li key={dsp.route_slug}>
                <Link href={`/charts/dsp/${dsp.route_slug}/${dsp.supported_categories[0] || "songs"}`}>
                  {dsp.name} Tanzania Charts
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="footer-col-title">Editorial &amp; Governance</p>
          <ul className="footer-links">
            <li>
              <Link href="/artists">Artist Profiles Directory</Link>
            </li>
            <li>
              <Link href="/albums">Album &amp; EP Directory</Link>
            </li>
            <li>
              <Link href="/methodology">Aggregate Chart Methodology</Link>
            </li>
            <li>
              <Link href="/about">About Bongo Charts</Link>
            </li>
            <li>
              <Link href="/admin">Curator &amp; DSP Registry Studio</Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="footer-bottom">
        <span>© {new Date().getUTCFullYear()} BONGO CHARTS TANZANIA · ALL PLATFORMS &amp; VERIFIED DSP RANKINGS</span>
        <span>NO FABRICATED METRICS · VERIFIED TANZANIA DATA SOURCES ONLY</span>
      </div>
    </footer>
  );
}
