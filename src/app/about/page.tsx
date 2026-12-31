import type { Metadata } from "next";
import Link from "next/link";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { EditorialReveal } from "@/components/motion/EditorialReveal";
import { getNavigationShellData } from "@/lib/queries";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "About Bongo Charts",
  description:
    "Learn about Bongo Charts — Tanzania's official independent music chart platform tracking songs, albums, and artists across Apple Music, YouTube, Spotify, and Audiomack.",
};

export default function AboutPage() {
  const nav = getNavigationShellData();

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav enabledDsps={nav.enabledDsps} />

      <main className="page-shell" style={{ flex: 1, maxWidth: 880, margin: "0 auto", paddingTop: 32, paddingBottom: 64 }}>
        <EditorialReveal>
          <h1 data-editorial-item className="oc-chart-intro-title" style={{ marginBottom: 12 }}>
            About Bongo Charts
          </h1>
          <p data-editorial-item className="oc-chart-intro-date" style={{ marginBottom: 24 }}>
            Tanzania&apos;s Independent Music Chart &amp; Streaming Intelligence Platform
          </p>

          <section style={{ display: "flex", flexDirection: "column", gap: 18, lineHeight: 1.7, color: "var(--ink-soft)" }}>
            <p data-editorial-item>
              <strong>Bongo Charts</strong> is Tanzania&apos;s dedicated music chart publication, built to
              measure, archive, and celebrate the songs, albums, EPs, and artists shaping Bongo Flava,
              Singeli, Gospel, Hip-Hop, and East African contemporary music.
            </p>

            <h2 data-editorial-item style={{ color: "var(--ink)", fontSize: "1.3rem", fontWeight: 700, marginTop: 8 }}>
              How Our Charts Work
            </h2>
            <p data-editorial-item>
              We compile independent daily, weekly, and all-time rankings using verified platform data
              across major digital streaming services including <strong>Apple Music</strong>,{" "}
              <strong>YouTube</strong>, <strong>Spotify</strong>, and <strong>Audiomack</strong>.
              Weekly charts follow the international Friday-to-Thursday tracking week and publish
              every Friday at 00:00 East Africa Time (EAT).
            </p>
            <p data-editorial-item>
              Our flagship <strong>Bongo Top 50 Songs</strong>, <strong>Bongo Top 50 Albums / EPs</strong>,
              and <strong>Bongo Top 25 Artists</strong> focus specifically on Tanzanian recording
              artists, combining normalized multi-platform performance with transparent historical
              tracking (Last Week, Peak Position, and Weeks on Chart).
            </p>

            <h2 data-editorial-item style={{ color: "var(--ink)", fontSize: "1.3rem", fontWeight: 700, marginTop: 8 }}>
              All-Time Most Streamed Archives
            </h2>
            <p data-editorial-item>
              Beyond weekly hits, Bongo Charts maintains a permanent Hall of Fame tracking the most
              streamed and most viewed Tanzanian songs and artists of all time — ensuring classic
              records remain recognized alongside today&apos;s new releases.
            </p>

            <h2 data-editorial-item style={{ color: "var(--ink)", fontSize: "1.3rem", fontWeight: 700, marginTop: 8 }}>
              Get in Touch
            </h2>
            <p data-editorial-item>
              For general inquiries, press, or partnerships, visit our{" "}
              <Link href="/contact" style={{ color: "var(--cobalt)", fontWeight: 600 }}>Contact page</Link>{" "}
              or email{" "}
              <a href="mailto:info@bongo-chart.com" style={{ color: "var(--cobalt)", fontWeight: 600 }}>
                info@bongo-chart.com
              </a>. For chart inquiries and artist catalog verification, email{" "}
              <a href="mailto:charts@bongo-chart.com" style={{ color: "var(--cobalt)", fontWeight: 600 }}>
                charts@bongo-chart.com
              </a>. To reach our founder directly, email{" "}
              <a href="mailto:nyalawe.mgunga@bongo-chart.com" style={{ color: "var(--cobalt)", fontWeight: 600 }}>
                nyalawe.mgunga@bongo-chart.com
              </a>.
            </p>
          </section>
        </EditorialReveal>
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
