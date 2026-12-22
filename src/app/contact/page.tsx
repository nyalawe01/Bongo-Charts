import type { Metadata } from "next";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { getNavigationShellData } from "@/lib/queries";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Contact Bongo Charts",
  description:
    "Contact the Bongo Charts editorial and data team for artist catalog verification, press inquiries, partnerships, and advertising.",
};

export default function ContactPage() {
  const nav = getNavigationShellData();

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav enabledDsps={nav.enabledDsps} />

      <main className="page-shell" style={{ flex: 1, maxWidth: 880, margin: "0 auto", paddingTop: 32, paddingBottom: 64 }}>
        <h1 className="oc-chart-intro-title" style={{ marginBottom: 12 }}>
          Contact Bongo Charts
        </h1>
        <p className="oc-chart-intro-date" style={{ marginBottom: 24 }}>
          Dar es Salaam, Tanzania · Editorial, Data &amp; Partnerships
        </p>

        <section style={{ display: "flex", flexDirection: "column", gap: 20, lineHeight: 1.7, color: "var(--ink-soft)" }}>
          <p>
            Have a question about chart methodology, want to submit or verify an official Tanzanian
            artist profile (YouTube, Spotify, Audiomack, or Apple Music), or interested in
            advertising on Bongo Charts? Reach out to our team directly.
          </p>

          <div
            style={{
              background: "var(--cobalt)",
              color: "#ffffff",
              padding: "24px 24px",
              borderTop: "6px solid #E3EF4F",
            }}
          >
            <h2 style={{ margin: "0 0 8px", fontSize: "1.2rem", fontWeight: 800, textTransform: "uppercase" }}>
              General, Press &amp; Artist Verification
            </h2>
            <p style={{ margin: "0 0 12px", color: "rgba(255,255,255,0.9)" }}>
              Email our team anytime — we typically respond within 24–48 hours.
            </p>
            <a
              href="mailto:info@bongo-charts.com"
              style={{
                display: "inline-block",
                background: "#E3EF4F",
                color: "#1F06AC",
                fontWeight: 800,
                padding: "10px 20px",
                textDecoration: "none",
                borderRadius: 999,
              }}
            >
              info@bongo-charts.com
            </a>
          </div>

          <div>
            <h2 style={{ color: "var(--ink)", fontSize: "1.2rem", fontWeight: 700, marginBottom: 8 }}>
              What to Include for Artist Verification
            </h2>
            <ul style={{ paddingLeft: 20, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
              <li>Official artist stage name</li>
              <li>Official YouTube channel URL</li>
              <li>Official Spotify, Apple Music, and Audiomack artist profile links</li>
            </ul>
          </div>
        </section>
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
