import type { Metadata } from "next";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { getNavigationShellData } from "@/lib/queries";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "Bongo Charts Privacy Policy explaining how we handle cookies, analytics, newsletter subscriptions, and third-party advertising including Google AdSense.",
};

export default function PrivacyPolicyPage() {
  const nav = getNavigationShellData();

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav enabledDsps={nav.enabledDsps} />

      <main className="page-shell" style={{ flex: 1, maxWidth: 880, margin: "0 auto", paddingTop: 32, paddingBottom: 64 }}>
        <h1 className="oc-chart-intro-title" style={{ marginBottom: 12 }}>
          Privacy Policy
        </h1>
        <p className="oc-chart-intro-date" style={{ marginBottom: 24 }}>
          Last updated: December 22, 2026
        </p>

        <section style={{ display: "flex", flexDirection: "column", gap: 18, lineHeight: 1.7, color: "var(--ink-soft)" }}>
          <p>
            At <strong>Bongo Charts</strong> (<code>https://www.bongo-charts.com</code>), your
            privacy is important to us. This Privacy Policy explains what information we collect,
            how we use it, and your choices regarding cookies and advertising.
          </p>

          <h2 style={{ color: "var(--ink)", fontSize: "1.2rem", fontWeight: 700, marginTop: 6 }}>
            1. Information We Collect
          </h2>
          <p>
            We collect minimal information necessary to operate and improve our music charts:
          </p>
          <ul style={{ paddingLeft: 20, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
            <li>
              <strong>Newsletter Subscriptions:</strong> If you voluntarily subscribe to our mailing
              list, we store your email address solely to send weekly chart updates and announcements.
              You can unsubscribe at any time.
            </li>
            <li>
              <strong>Analytics &amp; Performance Data:</strong> We use privacy-friendly analytics
              (Vercel Web Analytics &amp; Speed Insights) to measure page views, traffic trends, and
              site loading performance without selling personal data.
            </li>
          </ul>

          <h2 style={{ color: "var(--ink)", fontSize: "1.2rem", fontWeight: 700, marginTop: 6 }}>
            2. Cookies &amp; Google AdSense
          </h2>
          <p>
            Bongo Charts uses cookies to remember your cookie preferences and to serve relevant
            advertisements through third-party vendors, including <strong>Google AdSense</strong>.
          </p>
          <p>
            Third-party vendors, including Google, use cookies to serve ads based on a user&apos;s
            prior visits to this website or other websites. Google&apos;s use of advertising cookies
            enables it and its partners to serve ads to users based on their visit to Bongo Charts
            and/or other sites on the Internet.
          </p>
          <p>
            You may opt out of personalized advertising at any time by visiting{" "}
            <a
              href="https://www.google.com/settings/ads"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--cobalt)", fontWeight: 600 }}
            >
              Google Ads Settings
            </a>{" "}
            or by adjusting your browser cookie settings.
          </p>

          <h2 style={{ color: "var(--ink)", fontSize: "1.2rem", fontWeight: 700, marginTop: 6 }}>
            3. Third-Party Links &amp; Music Platforms
          </h2>
          <p>
            Our charts may link to external music platforms such as YouTube, Apple Music, Spotify,
            and Audiomack. We are not responsible for the privacy practices of those third-party
            services.
          </p>

          <h2 style={{ color: "var(--ink)", fontSize: "1.2rem", fontWeight: 700, marginTop: 6 }}>
            4. Contact Us
          </h2>
          <p>
            If you have any questions about this Privacy Policy or wish to request removal of your
            newsletter email, please contact us at{" "}
            <a href="mailto:info@bongo-charts.com" style={{ color: "var(--cobalt)", fontWeight: 600 }}>
              info@bongo-charts.com
            </a>.
          </p>
        </section>
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
