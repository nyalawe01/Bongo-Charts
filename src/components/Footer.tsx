import React from "react";
import Link from "next/link";
import type { DspIntegrationRecord } from "@/lib/dsp-registry";

export function Footer({ enabledDsps }: { enabledDsps: DspIntegrationRecord[] }) {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div>
          <div className="brand-identity" style={{ marginBottom: 10 }}>
            <span className="brand-wordmark" style={{ color: "#FFFFFF", fontSize: "1.6rem" }}>
              bongo charts
            </span>
          </div>
          <p style={{ fontSize: "0.86rem", lineHeight: 1.6, color: "#9EB4D4", maxWidth: 340 }}>
            Independent music-industry chart publication documenting the songs, albums, EPs, and
            artists shaping Tanzania&apos;s music landscape.
          </p>
        </div>

        <div>
          <div className="footer-heading">Bongo Charts (Overall)</div>
          <ul className="footer-list">
            <li>
              <Link href="/charts/all-dsp/songs">Bongo Top 100 Songs</Link>
            </li>
            <li>
              <Link href="/charts/all-dsp/albums">Bongo Top 50 Albums / EPs</Link>
            </li>
            <li>
              <Link href="/charts/all-dsp/artists">Bongo Top 50 Artists</Link>
            </li>
          </ul>
        </div>

        <div>
          <div className="footer-heading">Verified DSP Charts</div>
          <ul className="footer-list">
            {enabledDsps.map((dsp) => (
              <li key={dsp.dsp_slug}>
                <Link href={`/charts/dsp/${dsp.route_slug}/${dsp.supported_categories[0] || "songs"}`}>
                  {dsp.name} Tanzania
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <div className="footer-heading">Publication</div>
          <ul className="footer-list">
            <li>
              <Link href="/methodology">Methodology</Link>
            </li>
            <li>
              <Link href="/about">About Bongo Charts</Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Bongo Charts Tanzania. All rights reserved.</span>
        <span>All-DSP &amp; Individual Platform Rankings</span>
      </div>
    </footer>
  );
}
