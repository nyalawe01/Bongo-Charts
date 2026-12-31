import type { Metadata } from "next";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { ContactForm } from "@/components/ContactForm";
import { EditorialReveal } from "@/components/motion/EditorialReveal";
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

      <main
        className="page-shell"
        style={{ flex: 1, maxWidth: 760, margin: "0 auto", paddingTop: 36, paddingBottom: 64 }}
      >
        <EditorialReveal>
          <h1 data-editorial-item className="tt-charts-heading" style={{ marginBottom: 8 }}>
            Contact Us
          </h1>
          <p data-editorial-item style={{ margin: "0 0 20px", color: "#b3b3b3", fontSize: "0.95rem", lineHeight: 1.6 }}>
            Have a question about our charts, artist verification, press inquiries, or partnerships?
            Send us a message below.
          </p>

          <p
            data-editorial-item
            style={{
              margin: "0 0 28px",
              padding: "12px 16px",
              background: "#111111",
              border: "1px solid rgba(255, 255, 255, 0.12)",
              borderRadius: 10,
              color: "#d4d4d4",
              fontSize: "0.88rem",
              lineHeight: 1.55,
            }}
          >
            New artist not yet tracked on Bongo Charts?{" "}
            <a href="/submit" style={{ color: "#f1920c", fontWeight: 700, textDecoration: "underline" }}>
              Submit your profile here
            </a>{" "}
            with your official social media and streaming links.
          </p>

          <div data-editorial-item>
            <ContactForm />
          </div>

          {/* Simple, plain, uncolored email details below the form */}
          <section
            data-editorial-item
            style={{
              marginTop: 36,
              paddingTop: 24,
              borderTop: "1px solid rgba(255, 255, 255, 0.12)",
              color: "#b3b3b3",
              fontSize: "0.92rem",
              lineHeight: 1.8,
            }}
          >
            <p style={{ margin: "0 0 8px", color: "#ffffff", fontWeight: 700 }}>
              Direct Email
            </p>
            <p style={{ margin: 0 }}>
              General Inquiries:{" "}
              <a
                href="mailto:info@bongo-chart.com"
                style={{ color: "#ffffff", textDecoration: "underline" }}
              >
                info@bongo-chart.com
              </a>
            </p>
            <p style={{ margin: 0 }}>
              Charts &amp; Artist Verification:{" "}
              <a
                href="mailto:charts@bongo-chart.com"
                style={{ color: "#ffffff", textDecoration: "underline" }}
              >
                charts@bongo-chart.com
              </a>
            </p>
            <p style={{ margin: 0 }}>
              Founder (Nyalawe Mgunga):{" "}
              <a
                href="mailto:nyalawe.mgunga@bongo-chart.com"
                style={{ color: "#ffffff", textDecoration: "underline" }}
              >
                nyalawe.mgunga@bongo-chart.com
              </a>
            </p>
            <p style={{ margin: "8px 0 0", fontSize: "0.84rem", color: "#8a8a8a" }}>
              Dar es Salaam, Tanzania ·{" "}
              <a href="tel:+255628271110" style={{ color: "#8a8a8a", textDecoration: "none" }}>
                +255 628 271 110
              </a>{" "}
              · We typically respond within 24–48 hours.
            </p>
          </section>
        </EditorialReveal>
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
